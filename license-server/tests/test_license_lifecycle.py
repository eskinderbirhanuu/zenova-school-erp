"""License lifecycle regression tests for the ZENOVA license server.

Covers the full state machine: issue -> activate -> suspend -> renew ->
expire -> revoke, plus audit-history recording and unauthorized access.
"""
from datetime import datetime, timedelta, timezone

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


def _admin_headers():
    r = client.post(
        "/api/v1/auth/login",
        json={"email": "super@zenova.app", "password": "dev-admin-pass-change-me"},
    )
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _school_token(seq=0):
    email = f"lifecycle{seq}@test.et"
    r = client.post(
        "/api/v1/schools/register",
        json={"name": "Lifecycle School", "email": email, "password": "schoolpass123"},
    )
    assert r.status_code == 200
    r = client.post("/api/v1/auth/school/login", json={"email": email, "password": "schoolpass123"})
    assert r.status_code == 200
    return r.json()["access_token"]


def _generate(headers, license_type="main", valid_until=None, school_code=None):
    payload = {"school_id": "school-1", "license_type": license_type}
    if valid_until:
        payload["valid_until"] = valid_until
    if school_code:
        payload["school_code"] = school_code
    r = client.post("/api/v1/license/generate", headers=headers, json=payload)
    assert r.status_code == 200, r.text
    return r.json()


def _verify(headers, key):
    return client.post("/api/v1/license/verify", headers=headers, json={"key": key})


def _audit_actions(headers, key):
    r = client.get(f"/api/v1/admin/audit?key={key}", headers=headers)
    assert r.status_code == 200, r.text
    return [e["action"] for e in r.json()["events"]]


def test_valid_license_verifies():
    h = _admin_headers()
    gen = _generate(h)
    r = _verify(h, gen["key"])
    assert r.status_code == 200
    body = r.json()
    assert body["valid"] is True
    assert body["status"] == "active"


def test_malformed_and_unknown_license_rejected():
    h = _admin_headers()
    assert _verify(h, "not-a-license").json()["valid"] is False
    assert _verify(h, "ZNV-M-DEADBEEFDEADBEEF-00000000").json()["valid"] is False


def test_suspend_rejects_then_renew_revives():
    h = _admin_headers()
    gen = _generate(h)
    key = gen["key"]

    r = client.post("/api/v1/license/suspend", headers=h, json={"key": key, "reason": "non-payment"})
    assert r.status_code == 200 and r.json()["ok"] is True

    assert _verify(h, key).json()["message"] == "License has been suspended"

    # Renew extends expiry; a suspended license stays suspended after renew
    future = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/license/renew", headers=h, json={"key": key, "valid_until": future})
    assert r.status_code == 200 and r.json()["ok"] is True
    assert _verify(h, key).json()["message"] == "License has been suspended"

    actions = _audit_actions(h, key)
    assert "suspend" in actions
    assert "renew" in actions


def test_revoke_is_permanent():
    h = _admin_headers()
    gen = _generate(h)
    key = gen["key"]

    r = client.post("/api/v1/license/revoke", headers=h, json={"key": key, "reason": "contract breach"})
    assert r.status_code == 200 and r.json()["ok"] is True

    assert _verify(h, key).json()["message"] == "License has been revoked"

    # Revoked licenses cannot be suspended, renewed, or revived
    r = client.post("/api/v1/license/suspend", headers=h, json={"key": key})
    assert r.status_code == 200 and r.json()["ok"] is False
    future = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/license/renew", headers=h, json={"key": key, "valid_until": future})
    assert r.status_code == 200 and r.json()["ok"] is False
    assert _verify(h, key).json()["message"] == "License has been revoked"

    actions = _audit_actions(h, key)
    assert "revoke" in actions
    assert "suspend" not in actions


def test_expired_license_then_renew():
    h = _admin_headers()
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    gen = _generate(h, valid_until=past)
    key = gen["key"]

    body = _verify(h, key).json()
    assert body["valid"] is False
    assert "expired" in body["message"].lower()

    # Renew an expired license -> back to active
    future = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/license/renew", headers=h, json={"key": key, "valid_until": future})
    assert r.status_code == 200 and r.json()["ok"] is True
    assert r.json()["status"] == "active"
    assert _verify(h, key).json()["valid"] is True

    actions = _audit_actions(h, key)
    assert "expire" in actions
    assert "renew" in actions


def test_wrong_school_association_rejected():
    h = _admin_headers()
    gen = _generate(h, school_code="SCHOOL-A")
    r = client.post(
        "/api/v1/license/verify",
        headers=h,
        json={"key": gen["key"], "school_code": "SCHOOL-B"},
    )
    assert r.json()["valid"] is False
    assert "does not belong" in r.json()["message"]


def test_state_changes_require_admin():
    h = _admin_headers()
    gen = _generate(h)
    key = gen["key"]
    school = _school_token()

    school_headers = {"Authorization": f"Bearer {school}"}
    future = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    assert client.post("/api/v1/license/suspend", headers=school_headers, json={"key": key}).status_code == 401
    assert client.post("/api/v1/license/revoke", headers=school_headers, json={"key": key}).status_code == 401
    assert client.post("/api/v1/license/renew", headers=school_headers, json={"key": key, "valid_until": future}).status_code == 401
    assert client.get("/api/v1/admin/audit", headers=school_headers).status_code == 401

    # No token at all
    assert client.post("/api/v1/license/revoke", json={"key": key}).status_code in (401, 403)


def test_audit_history_newest_first_and_ordered():
    h = _admin_headers()
    gen = _generate(h)
    key = gen["key"]

    client.post("/api/v1/license/suspend", headers=h, json={"key": key})
    client.post("/api/v1/license/revoke", headers=h, json={"key": key})

    actions = _audit_actions(h, key)
    # newest first: revoke, suspend, issue
    assert actions == ["revoke", "suspend", "issue"]


def test_audit_endpoint_scopes_to_key():
    h = _admin_headers()
    gen1 = _generate(h)
    gen2 = _generate(h)
    client.post("/api/v1/license/suspend", headers=h, json={"key": gen1["key"]})

    actions_1 = _audit_actions(h, gen1["key"])
    actions_2 = _audit_actions(h, gen2["key"])
    assert "suspend" in actions_1
    assert "suspend" not in actions_2


def test_generate_rejects_unparseable_expiry():
    """A typo must not become a silent one-year licence."""
    h = _admin_headers()
    r = client.post(
        "/api/v1/license/generate",
        headers=h,
        json={"school_id": "school-1", "license_type": "main", "valid_until": "31/12/2026"},
    )
    assert r.status_code == 422, r.text
    assert "valid_until" in r.json()["detail"]


def test_backdated_license_is_never_active():
    """An ACTIVE licence always expires after its issue date."""
    h = _admin_headers()
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    body = _generate(h, valid_until=past)
    assert body["status"] == "expired"
    verified = _verify(h, body["key"]).json()
    assert verified["valid"] is False
    assert "expired" in verified["message"].lower()


def test_issued_key_matches_school_erp_format():
    """A key issued here must pass the school ERP's format validator.

    The ERP accepts ZNV-{M|B|O|T}-{base58 43/44}-{CRC32} (its
    `verify_license_key_format`). Keys in any other shape are rejected at the
    installer with "Invalid license key format", so the authority must emit
    exactly this one.
    """
    import re
    import zlib

    h = _admin_headers()
    key = _generate(h)["key"]
    m = re.match(r"^ZNV-([MBOT])-([1-9A-HJ-NP-Za-km-z]{43,44})-([A-F0-9]{8})$", key)
    assert m, f"key shape not accepted by the ERP: {key}"
    body, crc = m.group(2), m.group(3)
    assert f"{zlib.crc32(body.encode()) & 0xFFFFFFFF:08X}" == crc
    # Not the retired 16-hex shape.
    assert not re.match(r"^ZNV-[MBOT]-[A-F0-9]{16}-[A-F0-9]{8}$", key)


def test_renew_rejects_past_expiry():
    h = _admin_headers()
    gen = _generate(h)
    past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    r = client.post("/api/v1/license/renew", headers=h,
                    json={"key": gen["key"], "valid_until": past})
    assert r.status_code == 200 and r.json()["ok"] is False
    assert "future" in r.json()["message"]
    # The rejected renewal must leave the licence untouched and still valid.
    assert _verify(h, gen["key"]).json()["valid"] is True
