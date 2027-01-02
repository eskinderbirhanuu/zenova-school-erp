"""CORS preflight must allow the headers the ZENOVA mobile app sends.

The app's web export (and a dev browser session) calls the school API from a
different origin. Login always carries ``X-Zenova-Client: native`` and offline
attendance replays carry ``X-Idempotency-Key``; if either is missing from the
CORS allow-list the browser's preflight is rejected (400) and login fails with
a bare "Failed to fetch".
"""
from fastapi.testclient import TestClient

from app.main import app


def _preflight(path: str, requested_headers: str, origin: str = "http://127.0.0.1:3001"):
    client = TestClient(app)
    return client.options(
        path,
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": requested_headers,
        },
    )


def test_login_preflight_allows_the_native_client_header():
    res = _preflight("/api/v1/auth/login", "content-type,x-zenova-client")
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "http://127.0.0.1:3001"
    allowed = res.headers.get("access-control-allow-headers", "").lower()
    assert "x-zenova-client" in allowed


def test_attendance_preflight_allows_the_idempotency_and_csrf_headers():
    res = _preflight(
        "/api/v1/attendance/bulk",
        "content-type,x-idempotency-key,x-csrf-token,x-zenova-client",
    )
    assert res.status_code == 200
    allowed = res.headers.get("access-control-allow-headers", "").lower()
    for header in ("x-idempotency-key", "x-csrf-token", "x-zenova-client"):
        assert header in allowed
