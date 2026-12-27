"""Security audit 2026-12-25 — A-12: heartbeat signature covers timestamp, nonce and body."""
import hashlib
import hmac
import os
import time
from types import SimpleNamespace

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest

from app.api.v1.endpoints import license_authority as la
from app.api.v1.endpoints.license_authority import HeartbeatPayload, license_heartbeat
from app.core.heartbeat_auth import heartbeat_signature
from app.config import settings

SECRET = "test-sync-secret-0123456789"


class _Req:
    client = None


@pytest.fixture(autouse=True)
def _secret(monkeypatch):
    monkeypatch.setattr(settings, "sync_secret", SECRET)
    la._local_nonces.clear()
    # Force the per-process nonce table so tests do not touch a shared Redis.
    import app.core.redis_client as rc
    monkeypatch.setattr(rc, "get_redis", lambda: None)


def _payload(**kw):
    base = dict(server_id="SRV-1", school_code="SCH-1", license_key="ZNV-KEY", version="1.0.0")
    base.update(kw)
    return HeartbeatPayload(**base)


def _body(p: HeartbeatPayload) -> bytes:
    return p.model_dump_json().encode()


def _signed(p, body=None, ts=None, nonce="nonce-abcdef12", secret=SECRET):
    body = body if body is not None else _body(p)
    ts = ts or str(int(time.time()))
    sig = heartbeat_signature(secret, p.school_code, p.server_id, p.license_key or "", ts, nonce, body)
    return dict(x_hmac_signature=sig, x_heartbeat_timestamp=ts, x_heartbeat_nonce=nonce, raw_body=body)


def _call(p, **headers):
    from unittest.mock import MagicMock
    return license_heartbeat(payload=p, request=_Req(), x_server_id=p.server_id, db=MagicMock(), **headers)


class TestHeartbeatSignature:
    def test_correctly_signed_fresh_heartbeat_is_accepted(self):
        p = _payload()
        assert _call(p, **_signed(p)).status == "ok"

    def test_unsigned_heartbeat_is_rejected(self):
        p = _payload()
        assert _call(p).status == "rejected"

    def test_unsigned_is_rejected_even_when_no_secret_configured(self, monkeypatch):
        monkeypatch.setattr(settings, "sync_secret", "")
        p = _payload()
        assert _call(p).status == "rejected"

    def test_legacy_school_code_only_signature_is_rejected(self):
        p = _payload()
        legacy = hmac.new(SECRET.encode(), p.school_code.encode(), hashlib.sha256).hexdigest()
        assert _call(p, x_hmac_signature=legacy, x_heartbeat_timestamp=str(int(time.time())),
                     x_heartbeat_nonce="nonce-abcdef12", raw_body=_body(p)).status == "rejected"

    def test_v2_signature_without_timestamp_is_rejected(self):
        p = _payload()
        v2 = hmac.new(SECRET.encode(), f"{p.school_code}.{p.server_id}.{p.license_key}".encode(),
                      hashlib.sha256).hexdigest()
        assert _call(p, x_hmac_signature=v2, raw_body=_body(p)).status == "rejected"

    def test_replayed_nonce_is_rejected(self):
        p = _payload()
        headers = _signed(p, nonce="nonce-replay-01")
        assert _call(p, **headers).status == "ok"
        assert _call(p, **headers).status == "rejected"

    def test_stale_timestamp_is_rejected(self):
        p = _payload()
        old = str(int(time.time()) - 3600)
        assert _call(p, **_signed(p, ts=old)).status == "rejected"

    def test_future_timestamp_is_rejected(self):
        p = _payload()
        future = str(int(time.time()) + 3600)
        assert _call(p, **_signed(p, ts=future)).status == "rejected"

    def test_altered_body_is_rejected(self):
        p = _payload()
        headers = _signed(p)
        headers["raw_body"] = headers["raw_body"] + b" "  # body changed after signing
        assert _call(p, **headers).status == "rejected"

    def test_altered_identity_is_rejected(self):
        signed_for = _payload(server_id="SRV-1")
        headers = _signed(signed_for)
        other = _payload(server_id="SRV-2")
        assert _call(other, **headers).status == "rejected"

    def test_wrong_secret_is_rejected(self):
        p = _payload()
        assert _call(p, **_signed(p, secret="not-the-secret-0123456789")).status == "rejected"

    def test_malformed_nonce_is_rejected(self):
        p = _payload()
        assert _call(p, **_signed(p, nonce="x")).status == "rejected"

    def test_refused_heartbeat_is_still_recorded(self):
        from unittest.mock import MagicMock
        p = _payload()
        db = MagicMock()
        license_heartbeat(payload=p, request=_Req(), x_server_id=p.server_id, db=db)
        added = [c.args[0] for c in db.add.call_args_list]
        assert any(getattr(a, "status", None) == "rejected" for a in added)


class TestClientServerInterop:
    """The real school-side sender must produce heartbeats the license authority accepts."""

    def test_send_heartbeat_output_verifies_on_server(self, monkeypatch):
        from unittest.mock import MagicMock
        from app.services import heartbeat_service as hs
        from app.models.server import ServerIdentity

        captured = {}

        class _Resp:
            def raise_for_status(self):
                return None

            def json(self):
                return {"status": "ok", "received_at": "x", "control": {}}

        def fake_post(url, content=None, headers=None, timeout=None, **kw):
            captured["content"] = content
            captured["headers"] = dict(headers)
            return _Resp()

        monkeypatch.setattr(hs.httpx, "post", fake_post)
        monkeypatch.setattr(hs, "_heartbeat_breaker", MagicMock(call=lambda fn: fn()), raising=False)
        monkeypatch.setattr(hs, "apply_remote_control", lambda data: None)

        identity = SimpleNamespace(server_id="SRV-INT-1", school_code="SCH-INT", server_role="primary",
                                   current_license_key="ZNV-INT-KEY", last_heartbeat=None,
                                   last_heartbeat_response=None)
        db = MagicMock()
        db.query.return_value.first.return_value = identity

        hs.send_heartbeat(db)  # must reach the HTTP call; no skip path
        assert "content" in captured, "send_heartbeat did not send a request"

        h = captured["headers"]
        import json as _json
        body_dict = _json.loads(captured["content"])
        p = HeartbeatPayload(**{k: v for k, v in body_dict.items() if k in HeartbeatPayload.model_fields})
        with patch_secret(SECRET):
            resp = license_heartbeat(
                payload=p, request=_Req(), x_server_id=h["X-Server-ID"], db=MagicMock(),
                x_hmac_signature=h["X-HMAC-Signature"],
                x_heartbeat_timestamp=h["X-Heartbeat-Timestamp"],
                x_heartbeat_nonce=h["X-Heartbeat-Nonce"],
                raw_body=captured["content"],
            )
        assert resp.status == "ok"


def patch_secret(value):
    from unittest.mock import patch
    return patch.object(settings, "sync_secret", value)
