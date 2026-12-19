"""Seats/plan update propagation and verify fields on the licence authority."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app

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
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _issue(headers, school_code, plan="standard", max_users=100):
    r = client.post(
        "/api/v1/license/generate",
        headers=headers,
        json={
            "school_id": f"school-{school_code}",
            "license_type": "main",
            "school_code": school_code,
            "school_name": "Terms Test School",
            "plan": plan,
            "max_users": max_users,
            "valid_until": (datetime.now(timezone.utc) + timedelta(days=365)).isoformat(),
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def test_verify_returns_plan_and_school_fields():
    h = _admin_headers()
    code = "TERM-" + uuid.uuid4().hex[:6].upper()
    issued = _issue(h, code, plan="standard", max_users=100)
    assert issued["plan"] == "standard"
    r = client.post("/api/v1/license/verify", headers=h, json={"key": issued["key"], "school_code": code})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["school_code"] == code
    assert body["school_name"] == "Terms Test School"
    assert body["plan"] == "standard"
    assert body["max_users"] == 100


def test_update_terms_changes_seats_and_plan_and_is_audited():
    h = _admin_headers()
    code = "TERM-" + uuid.uuid4().hex[:6].upper()
    issued = _issue(h, code)
    key = issued["key"]

    r = client.post(
        "/api/v1/license/update",
        headers=h,
        json={"key": key, "max_users": 77, "plan": "premium"},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["ok"] is True
    assert body["max_users"] == 77
    assert body["plan"] == "premium"
    assert body["changed"] == {"max_users": 77, "plan": "premium"}

    v = client.post("/api/v1/license/verify", headers=h, json={"key": key, "school_code": code}).json()
    assert v["valid"] is True
    assert v["max_users"] == 77
    assert v["plan"] == "premium"

    audit = client.get(f"/api/v1/admin/audit?key={key}", headers=h)
    assert audit.status_code == 200
    assert "update" in [e["action"] for e in audit.json()["events"]]


def test_update_requires_admin_and_at_least_one_field():
    h = _admin_headers()
    code = "TERM-" + uuid.uuid4().hex[:6].upper()
    issued = _issue(h, code)
    key = issued["key"]

    assert client.post("/api/v1/license/update", json={"key": key, "max_users": 10}).status_code in (401, 403)
    assert client.post("/api/v1/license/update", headers=h, json={"key": key}).status_code == 422
    r = client.post("/api/v1/license/update", headers=h, json={"key": key, "max_users": 0})
    assert r.status_code == 200 and r.json()["ok"] is False
    # Unknown key is reported, never created.
    r = client.post("/api/v1/license/update", headers=h, json={"key": "ZNV-M-NOPE-00000000", "plan": "x"})
    assert r.json()["ok"] is False
