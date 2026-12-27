"""SECURITY (A-15, owner-approved set): control-center API docs follow the same rule as the
school backend. Docs and the raw schema are served only when ENVIRONMENT is set explicitly
to a development value. Unset means off. Subprocess tests, so the env is controlled."""
import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize("env_value,expect_docs", [
    (None, False),        # unset: off
    ("production", False),
    ("staging", False),
    ("development", True),
    ("test", True),
])
def test_cc_docs_and_schema_follow_explicit_environment(env_value, expect_docs):
    env = {k: v for k, v in os.environ.items() if k != "ENVIRONMENT"}
    if env_value is not None:
        env["ENVIRONMENT"] = env_value
    # Startup validation refuses production without a TOTP secret; this test only
    # inspects the docs URLs, so hand it a throwaway base32 value.
    env.setdefault("SUPER_ADMIN_TOTP_SECRET", "JBSWY3DPEHPK3PXP")
    code = ("from app.main import app; print('DOCS=' + str(app.docs_url));"
            " print('OPENAPI=' + str(app.openapi_url))")
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env,
                         capture_output=True, text=True, timeout=120)
    assert out.returncode == 0, out.stderr[-800:]
    lines = out.stdout.splitlines()
    docs = [l for l in lines if l.startswith("DOCS=")][-1]
    openapi = [l for l in lines if l.startswith("OPENAPI=")][-1]
    assert (docs == "DOCS=/docs") is expect_docs, docs
    assert (openapi == "OPENAPI=/openapi.json") is expect_docs, openapi
