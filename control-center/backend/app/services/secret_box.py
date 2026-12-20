"""Small at-rest encryption helper for secrets stored in the Control Center DB.

TOTP secrets must be recoverable to verify codes, so they cannot be hashed like
passwords. They are encrypted with a Fernet key derived from ``SECRET_KEY``:
a database dump alone does not reveal the MFA seeds. Rotating ``SECRET_KEY``
invalidates stored seeds — the break-glass ``reset-mfa`` CLI command recovers.
"""
import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings


def _fernet() -> Fernet:
    digest = hashlib.sha256(("zenova-cc-secret-box:" + (settings.secret_key or "")).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plain: str) -> str:
    if not plain:
        return ""
    return _fernet().encrypt(plain.encode()).decode()


def decrypt_secret(token: str) -> str:
    if not token:
        return ""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except (InvalidToken, ValueError, TypeError):
        return ""
