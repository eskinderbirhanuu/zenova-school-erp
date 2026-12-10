"""Regression tests for Control Center login hardening (SEC-01).

Covers:
- Successful login still issues a working admin token.
- Bcrypt hash support via SUPER_ADMIN_PASSWORD_HASH takes priority.
- Per-IP rate limiting after repeated failures (429).
- Malformed stored hash never authenticates.
"""
import pytest
from fastapi.testclient import TestClient

from app.config import settings


@pytest.fixture(autouse=True)
def reset_login_rate_limit():
    """Clear in-memory rate-limit state between tests (shared per-IP budget)."""
    from app.api.v1.endpoints import auth as auth_module
    auth_module._login_failures.clear()
    yield
    auth_module._login_failures.clear()


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(settings, "super_admin_password_hash", "")
    from app.main import app
    return TestClient(app)


def test_login_success_issues_working_token(client):
    r = client.post(
        "/api/v1/auth/login",
        json={"email": settings.super_admin_email, "password": settings.super_admin_password},
    )
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    v = client.post("/api/v1/auth/verify", headers={"Authorization": f"Bearer {token}"})
    assert v.status_code == 200
    assert v.json()["valid"] is True


def test_login_wrong_password_rejected(client):
    r = client.post(
        "/api/v1/auth/login",
        json={"email": settings.super_admin_email, "password": "definitely-wrong-password"},
    )
    assert r.status_code == 401


def test_login_rate_limit_after_repeated_failures(client):
    # Exhaust the per-IP failure budget (threshold is 10 per 5 minutes).
    for _ in range(12):
        client.post(
            "/api/v1/auth/login",
            json={"email": settings.super_admin_email, "password": "wrong-password-again"},
        )
    # Even the CORRECT password must now be blocked from this IP.
    r = client.post(
        "/api/v1/auth/login",
        json={"email": settings.super_admin_email, "password": settings.super_admin_password},
    )
    assert r.status_code == 429, f"expected 429, got {r.status_code}"


def test_login_with_bcrypt_hash(monkeypatch, client):
    from passlib.context import CryptContext

    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
    real_password = "a-very-secure-hashed-password-123"
    hashed = pwd_context.hash(real_password)
    monkeypatch.setattr(settings, "super_admin_password_hash", hashed)

    ok = client.post(
        "/api/v1/auth/login",
        json={"email": settings.super_admin_email, "password": real_password},
    )
    assert ok.status_code == 200, ok.text

    # Plaintext config password must NOT work when a hash is configured.
    stale = client.post(
        "/api/v1/auth/login",
        json={"email": settings.super_admin_email, "password": settings.super_admin_password},
    )
    assert stale.status_code == 401


def test_login_malformed_hash_never_authenticates(monkeypatch, client):
    monkeypatch.setattr(settings, "super_admin_password_hash", "not-a-valid-bcrypt-hash")
    r = client.post(
        "/api/v1/auth/login",
        json={"email": settings.super_admin_email, "password": settings.super_admin_password},
    )
    assert r.status_code == 401
