"""Shared test setup for the license server.

Sets an isolated SQLite database for every test run and ensures the data
directory exists (the repo .env points at ./data/zenova_cloud.db).
"""
import os
import tempfile

# Must be set BEFORE any app module is imported (Settings is a singleton).
_tmpdir = tempfile.mkdtemp(prefix="zenova-ls-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmpdir}/zenova_cloud_test.db"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production-1234567890"
os.environ["SUPER_ADMIN_EMAIL"] = "super@zenova.app"
os.environ["SUPER_ADMIN_PASSWORD"] = "dev-admin-pass-change-me"
os.environ["HEARTBEAT_SECRET"] = "test-heartbeat-secret"
os.environ["ENVIRONMENT"] = "test"

import pytest
from app.core.rate_limit import rate_limiter


@pytest.fixture(autouse=True)
def reset_rate_limits():
    rate_limiter._buckets.clear()
    yield
    rate_limiter._buckets.clear()