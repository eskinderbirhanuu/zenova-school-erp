"""Machine-to-machine authentication for school licence verification.

A school server verifies its licence unattended (at startup and on the hourly
heartbeat), so it cannot hold an interactive school login token. It signs the
request with the same shared secret it uses for heartbeats; this suite pins
that contract so the canonical verify path stays reachable for a paired school
server — the property an earlier deployment lost by pointing the school at the
Control Center instead of a license authority.
"""
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.database import Base, engine
from app.main import app

client = TestClient(app)

SECRET = "test-heartbeat-secret"
SERVER_ID = "SRV-TESTMACHINE01"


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


@pytest.fixture
def issued_license():
    headers = _admin_headers()
    r = client.post(
        "/api/v1/license/generate",
        json={
            "school_id": "school-hmac-1",
            "license_type": "main",
            "school_code": "hmacsch",
            "max_users": 250,
        },
        headers=headers,
    )
    assert r.status_code == 200, r.text
    return r.json()["key"]


def _sign(timestamp: str, payload: dict, secret: str = SECRET) -> str:
    body_json = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    message = f"{timestamp}|{SERVER_ID}|{body_json}".encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def _payload(key, school_code="hmacsch"):
    return {
        "key": key,
        "machine_fingerprint": None,
        "tpm_sealed": None,
        "environment": None,
        "school_code": school_code,
    }


def _hmac_headers(timestamp, payload, secret=SECRET):
    return {
        "X-Server-ID": SERVER_ID,
        "X-Timestamp": timestamp,
        "X-HMAC-Signature": _sign(timestamp, payload, secret),
    }


def _now():
    return datetime.now(timezone.utc).isoformat()


class TestSchoolVerifyHmac:
    def test_paired_server_can_verify_without_a_school_token(self, issued_license):
        payload = _payload(issued_license)
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers=_hmac_headers(_now(), payload),
        )
        assert r.status_code == 200, r.text
        assert r.json()["valid"] is True
        assert r.json()["license_type"] == "main"

    def test_missing_signature_is_rejected(self, issued_license):
        r = client.post("/api/v1/license/school-verify", json=_payload(issued_license))
        assert r.status_code == 401

    def test_wrong_secret_is_rejected(self, issued_license):
        payload = _payload(issued_license)
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers=_hmac_headers(_now(), payload, secret="not-the-shared-secret"),
        )
        assert r.status_code == 401

    def test_tampered_body_is_rejected(self, issued_license):
        """Signature must cover the body, not just the headers."""
        payload = _payload(issued_license)
        headers = _hmac_headers(_now(), payload)
        tampered = dict(payload, school_code="anotherschool")
        r = client.post("/api/v1/license/school-verify", json=tampered, headers=headers)
        assert r.status_code == 401

    def test_stale_timestamp_is_rejected(self, issued_license):
        payload = _payload(issued_license)
        old = (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat()
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers=_hmac_headers(old, payload),
        )
        assert r.status_code == 401

    def test_far_future_timestamp_is_rejected(self, issued_license):
        """ZEN-038: a future timestamp must not bypass the replay window."""
        payload = _payload(issued_license)
        future = (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat()
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers=_hmac_headers(future, payload),
        )
        assert r.status_code == 401

    def test_timestamp_inside_replay_window_is_accepted(self, issued_license):
        """A slightly old request still passes while inside the 10-minute window."""
        payload = _payload(issued_license)
        recent = (datetime.now(timezone.utc) - timedelta(minutes=2)).isoformat()
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers=_hmac_headers(recent, payload),
        )
        assert r.status_code == 200, r.text
        assert r.json()["valid"] is True

    def test_school_token_path_still_works(self, issued_license):
        """Existing school-token clients must not be broken by the HMAC path."""
        email = "hmacschool@test.et"
        r = client.post(
            "/api/v1/schools/register",
            json={"name": "HMAC School", "email": email, "password": "schoolpass123"},
        )
        if r.status_code not in (200, 400):  # 400 when a previous run registered it
            raise AssertionError(r.text)
        r = client.post(
            "/api/v1/auth/school/login",
            json={"email": email, "password": "schoolpass123"},
        )
        assert r.status_code == 200
        school_id = r.json()["access_token"]
        # A school token that is not the licence owner's school id must be refused.
        payload = _payload(issued_license, school_code="hmacsch")
        r = client.post(
            "/api/v1/license/school-verify",
            json=payload,
            headers={"Authorization": f"Bearer {school_id}"},
        )
        assert r.status_code == 403

    def test_hmac_uses_the_shared_heartbeat_secret(self):
        """The secret is operational config; a default would be a known key."""
        assert settings.heartbeat_secret == SECRET
