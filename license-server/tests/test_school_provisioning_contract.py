"""What a brand-new school server needs to install itself from a licence.

The Control Center creates the school and asks this server for the key, sending
the school code and name with it. A fresh school server has no server_id file
yet (the installer writes it), so it signs the verify call with an empty server
id — the signature still proves the shared secret. The verify answer must carry
the school code and name so the installer can create its own school record.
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


def _generate(school_code, school_name=None, license_type="main"):
    r = client.post(
        "/api/v1/license/generate",
        json={
            "school_id": f"school-{school_code}",
            "license_type": license_type,
            "school_code": school_code,
            "school_name": school_name,
            "max_users": 50,
            "valid_until": "2027-12-31T23:59:59",
        },
        headers=_admin_headers(),
    )
    assert r.status_code == 200, r.text
    return r.json()


def _payload(key, school_code):
    return {
        "key": key,
        "machine_fingerprint": None,
        "tpm_sealed": None,
        "environment": None,
        "school_code": school_code,
    }


def _sign(timestamp, payload, server_id=""):
    body_json = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    message = f"{timestamp}|{server_id}|{body_json}".encode()
    return hmac.new(SECRET.encode(), message, hashlib.sha256).hexdigest()


def _fresh_server_headers(payload):
    """A server that has not been installed: no server id, signature over ""."""
    timestamp = datetime.now(timezone.utc).isoformat()
    return {
        "X-Server-ID": "",
        "X-Timestamp": timestamp,
        "X-HMAC-Signature": _sign(timestamp, payload, server_id=""),
    }


class TestIssuedKeyCarriesTheSchool:
    def test_generate_returns_the_school_name_it_stored(self):
        issued = _generate("PROV1", "Provision Test School")
        assert issued["school_code"] == "PROV1"
        assert issued["school_name"] == "Provision Test School"

    def test_fresh_server_verifies_and_gets_the_school_back(self):
        issued = _generate("PROV2", "Provision Test School Two")
        payload = _payload(issued["key"], "PROV2")
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers=_fresh_server_headers(payload),
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["valid"] is True
        assert body["school_code"] == "PROV2"
        assert body["school_name"] == "Provision Test School Two"
        assert body["max_users"] == 50
        assert body["valid_until"].startswith("2027-12-31")

    def test_a_fresh_server_cannot_use_another_schools_key(self):
        issued = _generate("PROV3", "Provision Test School Three")
        payload = _payload(issued["key"], "SOMEONE-ELSE")
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers=_fresh_server_headers(payload),
        )
        assert r.status_code == 200, r.text
        assert r.json()["valid"] is False
        assert "does not belong" in r.json()["message"]

    def test_an_unsigned_fresh_server_call_is_still_rejected(self):
        issued = _generate("PROV4", "Provision Test School Four")
        payload = _payload(issued["key"], "PROV4")
        r = client.post("/api/v1/license/school-verify", json=payload)
        assert r.status_code == 401
