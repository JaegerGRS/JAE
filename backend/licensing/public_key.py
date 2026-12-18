"""Embedded Ed25519 public key for offline license verification.

Replace PUBLIC_KEY_B64 with the base64 raw public key printed by
scripts/license-tools/generate-keys.py before shipping a licensed build.
Until then, license activation reports that verification is not configured.
"""

PUBLIC_KEY_B64 = "REPLACE_WITH_BASE64_ED25519_PUBLIC_KEY"
