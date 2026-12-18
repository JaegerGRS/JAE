"""Mint a JAE license key for a customer.

Run on the owner machine (requires the private key from generate-keys.py):
    .venv\\Scripts\\python.exe scripts\\license-tools\\mint-license.py --owner "Jane Doe" --tier PRO --note "Ko-fi order #1234"

Writes the license to secrets/licenses/<license_id>.jaegrs and prints the key
string to send to the customer. The customer pastes it into the JAE License page.
"""

from __future__ import annotations

import argparse
import base64
import json
import secrets
from datetime import datetime, timezone
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from backend.licensing.service import FREE_FEATURES, PRO_FEATURES

ROOT = Path(__file__).resolve().parents[2]
PRIVATE_KEY_PATH = ROOT / "secrets" / "jae-license-private-key.pem"
LICENSES_DIR = ROOT / "secrets" / "licenses"


def load_private_key() -> Ed25519PrivateKey:
    if not PRIVATE_KEY_PATH.exists():
        raise SystemExit(f"Private key not found: {PRIVATE_KEY_PATH}\nRun scripts/license-tools/generate-keys.py first.")
    key = serialization.load_pem_private_key(PRIVATE_KEY_PATH.read_bytes(), password=None)
    if not isinstance(key, Ed25519PrivateKey):
        raise SystemExit("The key file is not an Ed25519 private key.")
    return key


def main() -> None:
    parser = argparse.ArgumentParser(description="Mint a signed JAE license key.")
    parser.add_argument("--owner", required=True, help="Customer or company name shown in the app.")
    parser.add_argument("--tier", choices=["PRO", "FREE"], default="PRO", help="License tier to mint.")
    parser.add_argument("--note", default="", help="Internal note stored in the license ledger.")
    args = parser.parse_args()

    key = load_private_key()
    license_id = f"JAE-{datetime.now(timezone.utc).strftime('%Y%m')}-{secrets.token_hex(4).upper()}"

    features = sorted(FREE_FEATURES | PRO_FEATURES) if args.tier == "PRO" else sorted(FREE_FEATURES)
    payload = {
        "license_id": license_id,
        "tier": args.tier,
        "owner": args.owner,
        "features": features,
        "issued_at": datetime.now(timezone.utc).date().isoformat(),
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    signature = key.sign(canonical)

    document = {"payload": payload, "signature": signature.hex()}
    key_text = base64.b64encode(json.dumps(document).encode("utf-8")).decode("ascii")

    LICENSES_DIR.mkdir(parents=True, exist_ok=True)
    license_path = LICENSES_DIR / f"{license_id}.jaegrs"
    license_path.write_text(key_text, encoding="ascii")

    ledger_path = LICENSES_DIR / "ledger.csv"
    ledger_existed = ledger_path.exists()
    with ledger_path.open("a", encoding="utf-8") as fh:
        if not ledger_existed:
            fh.write("license_id,tier,owner,note,issued_at\n")
        fh.write(f"{license_id},{args.tier},\"{args.owner}\",\"{args.note}\",{payload['issued_at']}\n")

    print(f"License minted: {license_id}")
    print(f"Saved copy: {license_path}")
    print(f"Ledger: {ledger_path}")
    print()
    print("Send this key to the customer:")
    print()
    print(key_text)


if __name__ == "__main__":
    main()
