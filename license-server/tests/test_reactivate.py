"""A suspension must be reversible at the authority.

Found in the real licence journey: the Control Center could suspend a licence
here, but "activate" again only changed the Control Center's own row. The school
kept getting "License has been suspended" from this server while the operator saw
an active licence — an unrecoverable lock-out for a paying school.
"""
import hashlib
import hmac
import json
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app

client = TestClient(app)
SECRET = "test-heartbeat-secret"


def _verify_signed(key: str, school_code: str) -> dict:
    """Verify the way a real school server does: signed, with its school code."""
    payload = {
        "key": key,
        "machine_fingerprint": None,
        "tpm_sealed": None,
        "environment": None,
        "school_code": school_code,
    }
    timestamp = datetime.now(timezone.utc).isoformat()
    body_json = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    signature = hmac.new(SECRET.encode(), f"{timestamp}||{body_json}".encode(), hashlib.sha256).hexdigest()
    response = client.post(
        "/api/v1/license/school-verify",
        json=payload,
        headers={"X-Server-ID": "", "X-Timestamp": timestamp, "X-HMAC-Signature": signature},
    )
    assert response.status_code == 200, response.text
    return response.json()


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


def _generate(school_code):
    r = client.post(
        "/api/v1/license/generate",
        json={
            "school_id": f"school-{school_code}",
            "license_type": "main",
            "school_code": school_code,
            "school_name": f"{school_code} Academy",
            "max_users": 50,
            "valid_until": "2027-12-31T23:59:59",
        },
        headers=_admin_headers(),
    )
    assert r.status_code == 200, r.text
    return r.json()["key"]


def test_suspend_then_reactivate_makes_the_key_valid_again():
    key = _generate("REACT-1")
    headers = _admin_headers()

    assert client.post("/api/v1/license/suspend", json={"key": key}, headers=headers).status_code == 200
    assert _verify_signed(key, "REACT-1").get("valid") is False

    reactivated = client.post("/api/v1/license/reactivate", json={"key": key}, headers=headers)
    assert reactivated.status_code == 200
    assert reactivated.json().get("ok") is True

    assert _verify_signed(key, "REACT-1").get("valid") is True


def testReactivate_is_idempotent():
    key = _generate("REACT-2")
    headers = _admin_headers()
    first = client.post("/api/v1/license/reactivate", json={"key": key}, headers=headers)
    second = client.post("/api/v1/license/reactivate", json={"key": key}, headers=headers)
    assert first.json().get("ok") is True
    assert second.json().get("ok") is True


def test_a_revoked_licence_cannot_be_reactivated():
    key = _generate("REACT-3")
    headers = _admin_headers()
    assert client.post("/api/v1/license/revoke", json={"key": key}, headers=headers).status_code == 200
    result = client.post("/api/v1/license/reactivate", json={"key": key}, headers=headers)
    assert result.status_code == 200
    assert result.json().get("ok") is False
    assert "revoked" in result.json().get("message", "").lower()
    assert _verify_signed(key, "REACT-3").get("valid") is False


def test_an_unknown_key_is_refused():
    r = client.post("/api/v1/license/reactivate", json={"key": "ZNV-NOPE"}, headers=_admin_headers())
    assert r.json().get("ok") is False
