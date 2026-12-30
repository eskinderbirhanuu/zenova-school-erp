"""Regression tests for the school licence heartbeat.

Found in the two-machine run: `send_heartbeat` read `identity.school_code`,
`identity.current_license_key` and `identity.last_heartbeat`, none of which
exist on `ServerIdentity`. Every hourly heartbeat crashed with AttributeError,
so the Control Center never received periodic reports and suspend/resume
directives were never applied after startup. The Control Center authority also
has no `/api/v1/heartbeat` route; its public school heartbeat is the control
channel.
"""
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import httpx

from app.models.license import License
from app.models.school import School
from app.models.server import ServerIdentity
from app.services import heartbeat_service as hb


class _Query:
    def __init__(self, result):
        self._result = result

    def filter(self, *args, **kwargs):
        return self

    def order_by(self, *args, **kwargs):
        return self

    def first(self):
        return self._result


class _DB:
    def __init__(self, identity, school, licence):
        self.identity = identity
        self.school = school
        self.licence = licence

    def query(self, model):
        if model is ServerIdentity:
            return _Query(self.identity)
        if model is School:
            return _Query(self.school)
        if model is License:
            return _Query(self.licence)
        raise AssertionError(f"unexpected query model: {model}")

    def commit(self):
        pass


def _identity(**extra):
    values = dict(
        server_id="SRV-1",
        school_id="school-uuid-1",
        server_role="MAIN_SCHOOL",
        last_seen=None,
        last_heartbeat_error=None,
    )
    values.update(extra)
    return SimpleNamespace(**values)


def _response(status_code=200, body=None):
    response = MagicMock()
    response.status_code = status_code
    response.json.return_value = body or {}
    if status_code >= 400:
        request = httpx.Request("POST", "https://authority.test/api/v1/heartbeat")
        response.raise_for_status.side_effect = httpx.HTTPStatusError(
            f"HTTP {status_code}", request=request, response=httpx.Response(status_code, request=request)
        )
    return response


def setup_function():
    hb._heartbeat_breaker.reset()


def test_payload_uses_school_code_and_licence_key_from_the_database():
    identity = _identity()
    school = SimpleNamespace(code="TS1-001")
    licence = SimpleNamespace(key="ZNV-M-TEST-KEY")
    db = _DB(identity, school, licence)
    captured = {}

    def fake_post(url, json=None, headers=None, content=None, timeout=None):
        import json as _json
        captured["url"] = url
        captured["json"] = json if json is not None else _json.loads(content)
        captured["headers"] = headers
        return _response(200, {"status": "ok", "control": {}})

    with patch.object(hb.httpx, "post", side_effect=fake_post), \
            patch.object(hb, "_report_to_control_center", return_value=None):
        result = hb.send_heartbeat(db)

    assert result["status"] == "ok"
    assert captured["url"].endswith("/api/v1/heartbeat")
    assert captured["json"]["school_code"] == "TS1-001"
    assert captured["json"]["license_key"] == "ZNV-M-TEST-KEY"
    assert identity.last_seen is not None
    assert identity.last_heartbeat_error is None


def test_control_center_404_falls_back_to_public_heartbeat_and_records_success():
    identity = _identity()
    db = _DB(identity, SimpleNamespace(code="TS1-001"), SimpleNamespace(key="ZNV-M-TEST-KEY"))
    directive = {"suspend": True, "message": "License suspended — contact ZENOVA"}
    report = {"found": True, "control": directive}

    with patch.object(hb.httpx, "post", return_value=_response(404)), \
            patch.object(hb, "_report_to_control_center", return_value=report) as report_mock:
        result = hb.send_heartbeat(db)

    assert result["status"] == "ok"
    assert result["authority"] == "control_center"
    assert result["control"] == directive
    assert report_mock.call_count == 1
    assert identity.last_seen is not None
    assert identity.last_heartbeat_error is None


def test_heartbeat_due_uses_persisted_last_seen_column():
    old = _identity(last_seen=datetime.now(UTC) - timedelta(hours=2))
    recent = _identity(last_seen=datetime.now(UTC) - timedelta(minutes=30))
    never = _identity(last_seen=None)

    assert hb.check_heartbeat_due(_DB(old, None, None)) is True
    assert hb.check_heartbeat_due(_DB(recent, None, None)) is False
    assert hb.check_heartbeat_due(_DB(never, None, None)) is True


def test_transport_error_is_persisted_not_raised():
    identity = _identity()
    db = _DB(identity, SimpleNamespace(code="TS1-001"), SimpleNamespace(key="ZNV-M-TEST-KEY"))
    error = httpx.ConnectError("connection refused")

    with patch.object(hb.httpx, "post", side_effect=error):
        result = hb.send_heartbeat(db)

    assert result["status"] == "error"
    assert "connection refused" in result["message"]
    assert "connection refused" in identity.last_heartbeat_error
    assert identity.last_seen is None


def test_heartbeat_fails_over_to_the_next_authority_url():
    """A public authority (Cloudflare Worker) first, the LAN server second.

    The school outside the LAN has no reachable LAN server; the first URL that
    answers 200 wins and reports which authority it was.
    """
    identity = _identity()
    db = _DB(identity, SimpleNamespace(code="TS1-001"), SimpleNamespace(key="ZNV-M-TEST-KEY"))
    tried = []

    def fake_post(url, json=None, headers=None, content=None, timeout=None):
        tried.append(url)
        if url.startswith("https://public.authority.test"):
            raise httpx.ConnectError("no route to host")
        return _response(200, {"status": "ok", "control": {}})

    with patch.object(hb.settings, "authority_urls",
                      "https://public.authority.test,http://lan.authority.test:8080"), \
            patch.object(hb.httpx, "post", side_effect=fake_post), \
            patch.object(hb, "_report_to_control_center", return_value=None):
        result = hb.send_heartbeat(db)

    assert tried == ["https://public.authority.test/api/v1/heartbeat",
                     "http://lan.authority.test:8080/api/v1/heartbeat"]
    assert result["status"] == "ok"
    assert result["authority_url"] == "http://lan.authority.test:8080"
    assert identity.last_heartbeat_error is None
