"""TOTP second factor for Control Center admin login (RFC 6238)."""
import pytest

from app.config import settings
from app.services import totp

# RFC 6238 test vector: ASCII secret "12345678901234567890", SHA-1.
RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"


@pytest.fixture(autouse=True)
def _fresh_replay_cache():
    totp.reset_replay_cache()
    yield
    totp.reset_replay_cache()


def test_rfc6238_test_vector():
    assert totp.totp_code(RFC_SECRET, timestamp=59) == "287082"
    assert totp.totp_code(RFC_SECRET, timestamp=1111111109) == "081804"
    assert totp.verify_totp(RFC_SECRET, "287082", timestamp=59)


def test_verify_rejects_wrong_shape_and_wrong_code():
    assert not totp.verify_totp(RFC_SECRET, "", timestamp=59)
    assert not totp.verify_totp(RFC_SECRET, "12345", timestamp=59)
    assert not totp.verify_totp(RFC_SECRET, "abcdef", timestamp=59)
    assert not totp.verify_totp(RFC_SECRET, "000000", timestamp=59)


def test_verify_rejects_replay_of_same_step():
    code = totp.totp_code(RFC_SECRET, timestamp=1200)
    assert totp.verify_totp(RFC_SECRET, code, timestamp=1200)
    assert not totp.verify_totp(RFC_SECRET, code, timestamp=1200)


def test_login_requires_totp_code_when_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_totp_secret", RFC_SECRET)
    creds = {
        "email": settings.super_admin_email,
        "password": settings.super_admin_password,
    }

    r = client.post("/api/v1/auth/login", json=creds)
    assert r.status_code == 401
    assert "authenticator" in r.json()["detail"].lower()

    r = client.post("/api/v1/auth/login", json={**creds, "totp_code": "000000"})
    assert r.status_code == 401

    code = totp.totp_code(RFC_SECRET)
    r = client.post("/api/v1/auth/login", json={**creds, "totp_code": code})
    assert r.status_code == 200, r.text
    assert r.json()["access_token"]

    # A password-only login must never succeed while MFA is configured.
    r = client.post("/api/v1/auth/login", json=creds)
    assert r.status_code == 401


def test_password_still_required_with_valid_totp(client, monkeypatch):
    monkeypatch.setattr(settings, "super_admin_totp_secret", RFC_SECRET)
    code = totp.totp_code(RFC_SECRET)
    r = client.post(
        "/api/v1/auth/login",
        json={"email": settings.super_admin_email, "password": "wrong-password", "totp_code": code},
    )
    assert r.status_code == 401
