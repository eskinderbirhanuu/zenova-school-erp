"""v3 (A-12) heartbeat signature tests.

The school backend (backend/app/core/heartbeat_auth.py) signs:
    HMAC-SHA256(secret, "school_code.server_id.license_key.ts.nonce.sha256(raw_body)")
and sends X-Heartbeat-Timestamp / X-Heartbeat-Nonce / X-HMAC-Signature.
The licence server must accept that scheme (and still reject tampering,
stale timestamps, bad/missing signatures and replayed nonces).
"""
import hashlib
import hmac
import json
import secrets
import time

import pytest
from fastapi.testclient import TestClient

from app import main as main_mod
from app.database import Base, engine
from app.main import app

client = TestClient(app)
SECRET = "test-heartbeat-secret"


@pytest.fixture(scope="session", autouse=True)
def _db():
    Base.metadata.create_all(bind=engine)
    yield
    engine.dispose()


def _sign(body: bytes, school_code, server_id, license_key, ts, nonce, secret=SECRET):
    msg = f"{school_code}.{server_id}.{license_key}.{ts}.{nonce}." + hashlib.sha256(body).hexdigest()
    return hmac.new(secret.encode(), msg.encode(), hashlib.sha256).hexdigest()


def _body(school_code="FB-V3-TEST"):
    payload = {
        "school_code": school_code,
        "server_id": "SRV-V3-TEST",
        "license_key": "",
        "version": "0",
        "timestamp": "2026-12-28T00:00:00+00:00",
    }
    return json.dumps(payload, separators=(",", ":")).encode()


def _nonce():
    return secrets.token_urlsafe(12)


def _post(body, ts, nonce, sig, server_id="SRV-V3-TEST"):
    headers = {"Content-Type": "application/json", "X-Server-ID": server_id}
    if ts is not None:
        headers["X-Heartbeat-Timestamp"] = str(ts)
    if nonce is not None:
        headers["X-Heartbeat-Nonce"] = nonce
    if sig is not None:
        headers["X-HMAC-Signature"] = sig
    return client.post("/api/v1/heartbeat", content=body, headers=headers)


def test_v3_valid_signature_is_accepted():
    ts, nonce, body = int(time.time()), _nonce(), _body()
    sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce)
    r = _post(body, ts, nonce, sig)
    assert r.status_code == 200
    assert r.json()["status"] == "received"


def test_v3_tampered_body_is_rejected():
    ts, nonce = int(time.time()), _nonce()
    body = _body()
    sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce)
    tampered = body.replace(b"0\"", b"9\"")
    assert _post(tampered, ts, nonce, sig).status_code == 401


def test_v3_stale_timestamp_is_rejected():
    ts, nonce, body = int(time.time()) - 600, _nonce(), _body()
    sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce)
    assert _post(body, ts, nonce, sig).status_code == 401


def test_v3_bad_signature_is_rejected():
    ts, nonce, body = int(time.time()), _nonce(), _body()
    sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce, secret="wrong-secret")
    assert _post(body, ts, nonce, sig).status_code == 401


def test_v3_replayed_nonce_is_rejected():
    ts, nonce, body = int(time.time()), _nonce(), _body()
    sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce)
    assert _post(body, ts, nonce, sig).status_code == 200
    assert _post(body, ts, nonce, sig).status_code == 401


def test_v3_partial_headers_are_rejected():
    ts, nonce, body = int(time.time()), _nonce(), _body()
    sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce)
    assert _post(body, ts, None, sig).status_code == 401
    assert _post(body, None, nonce, sig).status_code == 401


def test_v3_rejected_requests_do_not_fill_nonce_table():
    main_mod._v3_nonces.clear()
    ts, body = int(time.time()), _body()
    for _ in range(3):
        nonce = _nonce()
        sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce, secret="wrong-secret")
        assert _post(body, ts, nonce, sig).status_code == 401
    assert main_mod._v3_nonces == {}


def test_v3_nonce_table_is_bounded(monkeypatch):
    main_mod._v3_nonces.clear()
    monkeypatch.setattr(main_mod, "_V3_NONCE_MAX_ENTRIES", 3)
    ts, body = int(time.time()), _body()
    for _ in range(5):
        nonce = _nonce()
        sig = _sign(body, "FB-V3-TEST", "SRV-V3-TEST", "", ts, nonce)
        assert _post(body, ts, nonce, sig).status_code == 200
        assert len(main_mod._v3_nonces) <= 3
