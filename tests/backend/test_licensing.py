from __future__ import annotations

import base64
import json

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi.testclient import TestClient

from backend.api import dependencies
from backend.licensing.service import FREE_FEATURES, PRO_FEATURES, LicenseError, LicenseService
from backend.main import app


def _make_key_pair() -> Ed25519PrivateKey:
    return Ed25519PrivateKey.generate()


def _make_key_text(private_key: Ed25519PrivateKey, payload: dict) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    signature = private_key.sign(canonical).hex()
    document = {"payload": payload, "signature": signature}
    return base64.b64encode(json.dumps(document).encode("utf-8")).decode("ascii")


def _pro_payload(owner: str = "Test Owner") -> dict:
    return {
        "license_id": "JAE-202609-TEST1234",
        "tier": "PRO",
        "owner": owner,
        "features": sorted(FREE_FEATURES | PRO_FEATURES),
        "issued_at": "2026-09-28",
    }


def test_free_edition_by_default(tmp_path) -> None:
    service = LicenseService(public_key=None, license_path=tmp_path / "license.jaegrs")
    assert service.status.state == "free"
    assert not service.status.is_pro
    assert service.has_feature("local_chat")
    assert not service.has_feature("internet_research")
    assert "internet_research" in service.status.locked_features


def test_activation_requires_configured_public_key(tmp_path) -> None:
    service = LicenseService(public_key=None, license_path=tmp_path / "license.jaegrs")
    with pytest.raises(LicenseError):
        service.activate("anything")


def test_activate_valid_pro_license(tmp_path) -> None:
    private_key = _make_key_pair()
    service = LicenseService(public_key=private_key.public_key(), license_path=tmp_path / "license.jaegrs")

    status = service.activate(_make_key_text(private_key, _pro_payload()))

    assert status.is_pro
    assert status.owner == "Test Owner"
    assert status.license_id == "JAE-202609-TEST1234"
    assert service.has_feature("internet_research")
    assert service.has_feature("portable_storage")
    assert service.has_feature("backup_export")
    assert not status.locked_features
    assert (tmp_path / "license.jaegrs").exists()


def test_license_restored_from_file_on_startup(tmp_path) -> None:
    private_key = _make_key_pair()
    license_path = tmp_path / "license.jaegrs"
    license_path.write_text(_make_key_text(private_key, _pro_payload("Restore Owner")), encoding="utf-8")

    service = LicenseService(public_key=private_key.public_key(), license_path=license_path)

    assert service.status.is_pro
    assert service.status.owner == "Restore Owner"
    assert "License restored" in service.status.message


def test_tampered_signature_is_rejected(tmp_path) -> None:
    private_key = _make_key_pair()
    other_key = _make_key_pair()
    service = LicenseService(public_key=private_key.public_key(), license_path=tmp_path / "license.jaegrs")

    forged = _make_key_text(other_key, _pro_payload())
    with pytest.raises(LicenseError):
        service.activate(forged)
    assert not service.status.is_pro


def test_payload_tampering_is_rejected(tmp_path) -> None:
    private_key = _make_key_pair()
    service = LicenseService(public_key=private_key.public_key(), license_path=tmp_path / "license.jaegrs")

    key_text = _make_key_text(private_key, _pro_payload())
    document = json.loads(base64.b64decode(key_text))
    document["payload"]["tier"] = "PRO"
    document["payload"]["owner"] = "Someone Else"
    tampered = base64.b64encode(json.dumps(document).encode("utf-8")).decode("ascii")

    with pytest.raises(LicenseError):
        service.activate(tampered)


def test_unknown_tier_is_rejected(tmp_path) -> None:
    private_key = _make_key_pair()
    service = LicenseService(public_key=private_key.public_key(), license_path=tmp_path / "license.jaegrs")

    payload = _pro_payload()
    payload["tier"] = "ENTERPRISE"
    with pytest.raises(LicenseError):
        service.activate(_make_key_text(private_key, payload))


def test_unknown_features_are_rejected(tmp_path) -> None:
    private_key = _make_key_pair()
    service = LicenseService(public_key=private_key.public_key(), license_path=tmp_path / "license.jaegrs")

    payload = _pro_payload()
    payload["features"] = sorted(FREE_FEATURES | PRO_FEATURES | {"cloud_sync"})
    with pytest.raises(LicenseError):
        service.activate(_make_key_text(private_key, payload))


def test_garbage_key_is_rejected(tmp_path) -> None:
    service = LicenseService(public_key=_make_key_pair().public_key(), license_path=tmp_path / "license.jaegrs")
    with pytest.raises(LicenseError):
        service.activate("not-a-license")


def test_deactivate_returns_to_free(tmp_path) -> None:
    private_key = _make_key_pair()
    license_path = tmp_path / "license.jaegrs"
    service = LicenseService(public_key=private_key.public_key(), license_path=license_path)
    service.activate(_make_key_text(private_key, _pro_payload()))
    assert service.status.is_pro

    status = service.deactivate()

    assert not status.is_pro
    assert not license_path.exists()
    assert not service.has_feature("internet_research")


def test_license_api_endpoints(tmp_path) -> None:
    private_key = _make_key_pair()
    service = LicenseService(public_key=private_key.public_key(), license_path=tmp_path / "license.jaegrs")
    app.dependency_overrides[dependencies.get_license_service] = lambda: service
    client = TestClient(app)

    try:
        response = client.get("/api/v1/license")
        assert response.status_code == 200
        body = response.json()
        assert body["ok"] is True
        assert body["data"]["state"] == "free"
        assert body["data"]["activation_available"] is True
        assert "internet_research" in body["data"]["locked_features"]

        activate = client.post("/api/v1/license/activate", json={"license_key": _make_key_text(private_key, _pro_payload("API Owner"))})
        assert activate.status_code == 200
        assert activate.json()["data"]["state"] == "pro"
        assert activate.json()["data"]["owner"] == "API Owner"

        status_after = client.get("/api/v1/license")
        assert status_after.json()["data"]["locked_features"] == []

        deactivate = client.post("/api/v1/license/deactivate")
        assert deactivate.status_code == 200
        assert deactivate.json()["data"]["state"] == "free"

        bad = client.post("/api/v1/license/activate", json={"license_key": "garbage"})
        assert bad.status_code == 400
    finally:
        app.dependency_overrides.clear()
