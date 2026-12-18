"""Generate the JAE license signing key pair.

Run once on the owner machine (NOT in CI, NOT in the shipped app):
    .venv\\Scripts\\python.exe scripts\\license-tools\\generate-keys.py

- Writes the private key to secrets/jae-license-private-key.pem (never commit it).
- Writes the base64 public key to secrets/license-public-key.b64.
- Prints the public key constant to paste into backend/licensing/public_key.py.
"""

from __future__ import annotations

from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

SECRETS_DIR = Path(__file__).resolve().parents[2] / "secrets"


def main() -> None:
    SECRETS_DIR.mkdir(parents=True, exist_ok=True)
    private_path = SECRETS_DIR / "jae-license-private-key.pem"
    public_path = SECRETS_DIR / "license-public-key.b64"

    if private_path.exists():
        raise SystemExit(f"Refusing to overwrite existing key: {private_path}\nBack it up and delete it first if you really want a new identity.")

    key = Ed25519PrivateKey.generate()
    private_pem = key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    public_b64 = base64_encode(key)

    private_path.write_bytes(private_pem)
    public_path.write_text(public_b64, encoding="utf-8")

    print(f"Private key written to: {private_path}")
    print(f"  Keep it secret and back it up. Licenses can only be minted with it.")
    print()
    print("Paste this into backend/licensing/public_key.py:")
    print()
    print(f'PUBLIC_KEY_B64 = "{public_b64}"')


def base64_encode(key: Ed25519PrivateKey) -> str:
    import base64

    public_der = key.public_key().public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    return base64.b64encode(public_der).decode("ascii")


if __name__ == "__main__":
    main()
