"""Security audit 2026-12-25 — A-15 (docs off unless dev) and A-16 (headers everywhere)."""
import os
import subprocess
import sys

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from fastapi.testclient import TestClient

from app.main import app

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _csp(resp):
    return resp.headers.get("Content-Security-Policy", "")


class TestSecurityHeadersEverywhere:
    def test_headers_on_api_json_response(self):
        r = TestClient(app).get("/api/v1/health/live")
        assert r.status_code == 200
        assert r.headers["X-Frame-Options"] == "DENY"
        assert "frame-ancestors 'none'" in _csp(r)

    def test_headers_on_not_found_response(self):
        r = TestClient(app, raise_server_exceptions=False).get("/api/v1/does-not-exist-404")
        assert r.status_code == 404
        assert r.headers.get("X-Content-Type-Options") == "nosniff"
        assert "default-src 'self'" in _csp(r)

    def test_headers_on_non_api_path(self):
        # Previously only /api/ and /docs paths got headers.
        r = TestClient(app, raise_server_exceptions=False).get("/some/other/path")
        assert r.headers.get("X-Frame-Options") == "DENY"
        assert "Strict-Transport-Security" in r.headers

    def test_api_responses_never_allow_unsafe_eval(self):
        r = TestClient(app).get("/api/v1/health/live")
        assert "unsafe-eval" not in _csp(r)


class TestDocsDefault:
    @pytest.mark.parametrize("env_value,expect_docs", [
        (None, False),          # unset: docs off (A-15)
        ("production", False),
        ("staging", False),
        ("development", True),
        ("test", True),
    ])
    def test_docs_follow_explicit_environment(self, env_value, expect_docs):
        env = {k: v for k, v in os.environ.items() if k != "ENVIRONMENT"}
        if env_value is not None:
            env["ENVIRONMENT"] = env_value
        code = ("from app.main import app; print('DOCS=' + str(app.docs_url));"
                " print('OPENAPI=' + str(app.openapi_url))")
        out = subprocess.run(
            [sys.executable, "-c", code], cwd=BACKEND, env=env,
            capture_output=True, text=True, timeout=120,
        )
        assert out.returncode == 0, out.stderr[-800:]
        docs_url = [l for l in out.stdout.splitlines() if l.startswith("DOCS=")][-1]
        assert (docs_url == "DOCS=/docs") is expect_docs, docs_url
        # A-15 follow-up: the raw schema must follow the same rule as the docs UI.
        openapi_url = [l for l in out.stdout.splitlines() if l.startswith("OPENAPI=")][-1]
        assert (openapi_url == "OPENAPI=/openapi.json") is expect_docs, openapi_url
