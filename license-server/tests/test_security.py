"""Security regression tests for the ZENOVA license server.

Covers:
- School login MUST NOT produce a super-admin token (privilege escalation fix).
- Heartbeat endpoint must verify the HMAC signature.
"""
import hmac
import hashlib

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.database import Base, engine

client = TestClient(app)


@pytest.fixture(scope="session", autouse=True)
def _db():
    Base.metadata.create_all(bind=engine)
    yield
    engine.dispose()


def _register_school(email="school@test.et", password="schoolpass123"):
    r = client.post(
        "/api/v1/schools/register",
        json={"name": "Test School", "email": email, "password": password},
    )
    return r


def _admin_login():
    r = client.post(
        "/api/v1/auth/login",
        json={"email": "super@zenova.app", "password": "dev-admin-pass-change-me"},
    )
    return r.json()["access_token"]


def _school_login(email="school@test.et", password="schoolpass123"):
    r = client.post(
        "/api/v1/auth/school/login",
        json={"email": email, "password": password},
    )
    return r.json()["access_token"]


def test_school_login_does_not_grant_admin():
    _register_school()
    token = _school_login()
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/v1/admin/dashboard", headers=headers).status_code == 401
    assert (
        client.post(
            "/api/v1/license/generate",
            headers=headers,
            json={"school_id": "x", "license_type": "yearly"},
        ).status_code
        == 401
    )


def test_admin_login_still_works():
    _register_school(email="school2@test.et")
    token = _admin_login()
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/v1/admin/dashboard", headers=headers).status_code == 200


def test_heartbeat_requires_valid_hmac():
    _register_school(email="school3@test.et")
    payload = {
        "school_code": "TEST001",
        "server_id": "srv-1",
        "version": "0",
        "license_key": "",
    }
    assert client.post("/api/v1/heartbeat", json=payload).status_code == 401

    bad = hmac.new(b"wrong-secret", b"TEST001", hashlib.sha256).hexdigest()
    assert (
        client.post("/api/v1/heartbeat", json=payload, headers={"X-HMAC-Signature": bad}).status_code
        == 401
    )

    good = hmac.new(b"test-heartbeat-secret", b"TEST001", hashlib.sha256).hexdigest()
    r = client.post("/api/v1/heartbeat", json=payload, headers={"X-HMAC-Signature": good})
    assert r.status_code == 200
    assert r.json()["status"] == "received"


def test_rate_limit_initial_capacity_and_refill(monkeypatch):
    import asyncio
    from fastapi import HTTPException
    from app.core.rate_limit import InMemoryRateLimiter

    now = [100.0]
    monkeypatch.setattr("app.core.rate_limit.time.monotonic", lambda: now[0])
    limiter = InMemoryRateLimiter()

    async def exercise():
        for _ in range(3):
            assert await limiter.check_limit("client", 3, 60)
        with pytest.raises(HTTPException) as exc:
            await limiter.check_limit("client", 3, 60)
        assert exc.value.status_code == 429
        assert await limiter.check_limit("other", 3, 60)
        now[0] += 20
        assert await limiter.check_limit("client", 3, 60)
        with pytest.raises(HTTPException):
            await limiter.check_limit("client", 3, 60)

    asyncio.run(exercise())
