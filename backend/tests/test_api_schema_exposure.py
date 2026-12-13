"""The customer image must not describe its own API.

`ENVIRONMENT=production` is set by the packaged compose file. In that mode
FastAPI must serve neither /docs, /redoc nor /openapi.json: the schema lists
every route, parameter and role guard.
"""
import json
import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]

_SNIPPET = (
    "import json\n"
    "from app.main import app\n"
    "print(json.dumps({\n"
    "    'docs': app.docs_url,\n"
    "    'redoc': app.redoc_url,\n"
    "    'openapi': app.openapi_url,\n"
    "}))\n"
)


def _schema_urls(environment: str) -> dict:
    env = dict(os.environ)
    env["ENVIRONMENT"] = environment
    env["SECRET_KEY"] = "test-secret-key-not-used-for-anything-real"
    env.setdefault("DATABASE_URL", "postgresql://user:pass@localhost:5432/test")
    env.setdefault("REDIS_URL", "redis://localhost:6379/0")
    env.setdefault("SKIP_MAIN_STARTUP", "1")
    result = subprocess.run(
        [sys.executable, "-c", _SNIPPET],
        cwd=str(BACKEND), env=env, capture_output=True, text=True, timeout=120,
    )
    assert result.returncode == 0, result.stderr[-800:]
    line = [row for row in result.stdout.splitlines() if row.startswith("{")][-1]
    return json.loads(line)


def test_production_hides_every_schema_url():
    urls = _schema_urls("production")

    assert urls["docs"] is None
    assert urls["redoc"] is None
    assert urls["openapi"] is None


def test_development_keeps_docs():
    urls = _schema_urls("development")

    assert urls["docs"] == "/docs"
    assert urls["openapi"] == "/openapi.json"
