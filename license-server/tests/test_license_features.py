"""Feature entitlements on the licence authority (plan feature set).

A licence can be issued with a feature set (e.g. base + QR, without NFC and
without ID card). The authority stores it and returns it on verify/update so
the Control Center and the school can enforce it.
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app

client = TestClient(app)

BASE_QR = {"qr": True, "nfc": False, "id_card": False, "import": True}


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


def _issue(headers, school_code, features=None):
    payload = {
        "school_id": f"school-{school_code}",
        "license_type": "main",
        "school_code": school_code,
        "school_name": "Features Test School",
        "plan": "standard",
        "max_users": 50,
        "valid_until": (datetime.now(timezone.utc) + timedelta(days=365)).isoformat(),
    }
    if features is not None:
        payload["features"] = features
    r = client.post("/api/v1/license/generate", headers=headers, json=payload)
    assert r.status_code == 200, r.text
    return r.json()


def test_generate_stores_features_and_verify_returns_them():
    h = _admin_headers()
    code = "FEAT-" + uuid.uuid4().hex[:6].upper()
    issued = _issue(h, code, features=BASE_QR)
    assert issued["features"] == BASE_QR

    r = client.post("/api/v1/license/verify", headers=h, json={"key": issued["key"], "school_code": code})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["valid"] is True
    assert body["features"] == BASE_QR


def test_license_without_features_stays_legacy_none():
    h = _admin_headers()
    code = "FEAT-" + uuid.uuid4().hex[:6].upper()
    issued = _issue(h, code)
    assert issued["features"] is None

    verify = client.post("/api/v1/license/verify", headers=h, json={"key": issued["key"], "school_code": code})
    assert verify.status_code == 200
    assert verify.json()["features"] is None


def test_update_features_reaches_verify_and_is_audited():
    h = _admin_headers()
    code = "FEAT-" + uuid.uuid4().hex[:6].upper()
    issued = _issue(h, code, features=BASE_QR)
    key = issued["key"]
    enabled = {**BASE_QR, "nfc": True}

    r = client.post("/api/v1/license/update", headers=h, json={"key": key, "features": enabled})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["ok"] is True
    assert body["features"] == enabled
    assert "features" in body["changed"]

    v = client.post("/api/v1/license/verify", headers=h, json={"key": key, "school_code": code}).json()
    assert v["valid"] is True
    assert v["features"] == enabled

    audit = client.get(f"/api/v1/admin/audit?key={key}", headers=h).json()
    assert "update" in [e["action"] for e in audit["events"]]


def test_school_listing_carries_features():
    h = _admin_headers()
    code = "FEAT-" + uuid.uuid4().hex[:6].upper()
    issued = _issue(h, code, features=BASE_QR)
    r = client.get(f"/api/v1/license/school/school-{code}", headers=h)
    assert r.status_code == 200, r.text
    licences = r.json()["licenses"]
    assert licences and licences[0]["features"] == BASE_QR
