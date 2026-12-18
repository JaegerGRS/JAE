from __future__ import annotations

import base64
import binascii
import json
from dataclasses import dataclass
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

FREE_FEATURES = frozenset(
    {
        "local_chat",
        "conversation_history",
        "model_downloads",
        "memory",
        "backup_create",
        "backup_restore",
    }
)

PRO_FEATURES = frozenset(
    {
        "internet_research",
        "model_choice",
        "portable_storage",
        "backup_export",
        "supporter_badge",
    }
)

VALID_TIERS = {"FREE", "PRO"}
LICENSE_FILE_NAME = "license.jaegrs"


class LicenseError(Exception):
    """Raised when a license key cannot be parsed, verified, or applied."""


@dataclass(frozen=True)
class LicenseStatus:
    state: str
    tier: str
    owner: str
    license_id: str
    features: list[str]
    locked_features: list[str]
    message: str

    @property
    def is_pro(self) -> bool:
        return self.state == "pro"


def _free_status(message: str = "Free edition") -> LicenseStatus:
    return LicenseStatus(
        state="free",
        tier="FREE",
        owner="",
        license_id="",
        features=sorted(FREE_FEATURES),
        locked_features=sorted(PRO_FEATURES),
        message=message,
    )


def load_public_key() -> Ed25519PublicKey | None:
    """Load the embedded verification key; returns None when not configured."""
    try:
        from backend.licensing.public_key import PUBLIC_KEY_B64
    except ImportError:
        return None
    if not PUBLIC_KEY_B64 or PUBLIC_KEY_B64.startswith("REPLACE_"):
        return None
    try:
        der = base64.b64decode(PUBLIC_KEY_B64, validate=True)
        key = serialization.load_der_public_key(der)
    except (binascii.Error, ValueError, TypeError):
        return None
    if not isinstance(key, Ed25519PublicKey):
        return None
    return key


class LicenseService:
    """Offline license verification using Ed25519-signed key files.

    There is no license server and no network call: a license key is a
    base64-encoded document containing a payload and a signature made with
    the owner's private key. The app verifies it against the embedded public
    key and stores the activated key in the local data directory.
    """

    def __init__(self, public_key: Ed25519PublicKey | None, license_path: Path) -> None:
        self._public_key = public_key
        self._license_path = license_path
        self._status = _free_status()
        if license_path.exists():
            try:
                key_data = license_path.read_text(encoding="utf-8").strip()
                if key_data:
                    self._status = self._evaluate(key_data, "License restored from this device.")
            except Exception:  # noqa: BLE001 - a broken license file must never block startup
                self._status = _free_status("Stored license was invalid; running in Free edition.")

    @property
    def status(self) -> LicenseStatus:
        return self._status

    @property
    def activation_available(self) -> bool:
        return self._public_key is not None

    def has_feature(self, feature: str) -> bool:
        return feature in self._status.features

    def activate(self, key_data: str) -> LicenseStatus:
        if not self.activation_available:
            raise LicenseError("License verification is not configured in this build.")
        if not key_data or not key_data.strip():
            raise LicenseError("Paste a license key to activate.")
        self._status = self._evaluate(key_data.strip(), "JAE Pro is active. Thank you for supporting JAE!")
        try:
            self._license_path.parent.mkdir(parents=True, exist_ok=True)
            self._license_path.write_text(key_data.strip(), encoding="utf-8")
        except OSError as exc:
            raise LicenseError(f"License verified but could not be saved: {exc}") from exc
        return self._status

    def deactivate(self) -> LicenseStatus:
        self._status = _free_status("License removed. Running in Free edition.")
        try:
            if self._license_path.exists():
                self._license_path.unlink()
        except OSError:
            pass
        return self._status

    def _evaluate(self, key_data: str, success_message: str) -> LicenseStatus:
        document = self._parse_key(key_data)
        payload = document["payload"]
        tier = str(payload.get("tier", "")).upper()
        if tier not in VALID_TIERS:
            raise LicenseError("License tier is not recognized.")
        features = payload.get("features")
        if not isinstance(features, list) or any(not isinstance(item, str) for item in features):
            raise LicenseError("License feature list is invalid.")
        expected = FREE_FEATURES | PRO_FEATURES if tier == "PRO" else FREE_FEATURES
        unknown = set(features) - expected
        if unknown:
            raise LicenseError(f"License grants unknown features: {', '.join(sorted(unknown))}")
        if tier == "PRO" and not set(PRO_FEATURES).issubset(set(features)):
            raise LicenseError("Pro license is missing required features; request a replacement key.")
        return LicenseStatus(
            state="pro" if tier == "PRO" else "free",
            tier=tier,
            owner=str(payload.get("owner", "")),
            license_id=str(payload.get("license_id", "")),
            features=sorted(set(features)),
            locked_features=sorted(PRO_FEATURES - set(features)) if tier == "PRO" else sorted(PRO_FEATURES),
            message=success_message,
        )

    def _parse_key(self, key_data: str) -> dict:
        try:
            decoded = base64.b64decode(key_data, validate=True)
            document = json.loads(decoded.decode("utf-8"))
        except (binascii.Error, UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
            raise LicenseError("License key format is not valid.") from exc
        if not isinstance(document, dict) or not isinstance(document.get("payload"), dict):
            raise LicenseError("License key payload is missing.")
        signature = document.get("signature")
        if not isinstance(signature, str):
            raise LicenseError("License signature is missing.")
        canonical = json.dumps(document["payload"], sort_keys=True, separators=(",", ":")).encode("utf-8")
        assert self._public_key is not None
        try:
            self._public_key.verify(bytes.fromhex(signature), canonical)
        except (InvalidSignature, ValueError) as exc:
            raise LicenseError("License signature verification failed.") from exc
        return document
