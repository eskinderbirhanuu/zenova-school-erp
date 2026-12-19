"""Regression tests — Control Center production credential validation (ZEN-036).

The production guard runs during `Settings` initialization at import time and
calls `sys.exit(1)`. That cannot be exercised inside the pytest process without
killing it, so each case imports `app.config` in a subprocess with a controlled
environment — the same startup an operator gets.
"""
import os
import pathlib
import subprocess
import sys

import pytest

BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
STRONG_SECRET = "u" * 48
STRONG_LS_PASSWORD = "licence-server-password-01"
STRONG_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"
# Any non-empty passlib-style value: config validation only needs to see that a
# hash was configured; login verification is covered by test_login_security.py.
BCRYPT_HASH = "$2b$12$abcdefghijklmnopqrstuvABCDEFGHIJKLMNOPQRSTUVWXYZ01234"

_VARIABLES = (
    "ENVIRONMENT",
    "SECRET_KEY",
    "SUPER_ADMIN_PASSWORD",
    "SUPER_ADMIN_PASSWORD_HASH",
    "SUPER_ADMIN_TOTP_SECRET",
    "LICENSE_SERVER_ADMIN_PASSWORD",
)


def _run(overrides: dict) -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if k not in _VARIABLES}
    env.update(overrides)
    return subprocess.run(
        [sys.executable, "-c", "import app.config; print('CONFIG_OK')"],
        cwd=BACKEND_DIR,
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )


def _production(**overrides):
    base = {
        "ENVIRONMENT": "production",
        "SECRET_KEY": STRONG_SECRET,
        "LICENSE_SERVER_ADMIN_PASSWORD": STRONG_LS_PASSWORD,
        "SUPER_ADMIN_PASSWORD": "",
        "SUPER_ADMIN_PASSWORD_HASH": "",
        "SUPER_ADMIN_TOTP_SECRET": STRONG_TOTP_SECRET,
    }
    base.update(overrides)
    return base


class TestProductionStartupCredentialValidation:
    def test_hash_only_mode_starts(self):
        """ZEN-036: a configured hash must not require a plaintext password."""
        result = _run(_production(SUPER_ADMIN_PASSWORD_HASH=BCRYPT_HASH))
        assert result.returncode == 0, result.stderr
        assert "CONFIG_OK" in result.stdout
        assert "FATAL" not in result.stderr

    def test_hash_only_mode_allows_short_unused_plaintext(self):
        """The plaintext is ignored when a hash is set, so a leftover value is fine."""
        result = _run(
            _production(
                SUPER_ADMIN_PASSWORD_HASH=BCRYPT_HASH,
                SUPER_ADMIN_PASSWORD="x",
            )
        )
        assert result.returncode == 0, result.stderr
        assert "CONFIG_OK" in result.stdout

    def test_plaintext_only_short_password_still_fails(self):
        result = _run(_production(SUPER_ADMIN_PASSWORD="short"))
        assert result.returncode == 1
        assert "SUPER_ADMIN_PASSWORD" in result.stderr
        assert "SUPER_ADMIN_PASSWORD_HASH" in result.stderr

    def test_plaintext_only_long_password_starts(self):
        result = _run(_production(SUPER_ADMIN_PASSWORD="a-long-enough-admin-password"))
        assert result.returncode == 0, result.stderr
        assert "CONFIG_OK" in result.stdout

    def test_weak_license_server_password_still_fails(self):
        """The sibling check (ZEN-005) is unchanged by the hash-mode fix."""
        result = _run(
            _production(
                SUPER_ADMIN_PASSWORD_HASH=BCRYPT_HASH,
                LICENSE_SERVER_ADMIN_PASSWORD="ChangeMe123!",
            )
        )
        assert result.returncode == 1
        assert "LICENSE_SERVER_ADMIN_PASSWORD" in result.stderr

    def test_development_mode_is_not_affected(self):
        result = _run({"ENVIRONMENT": "development"})
        assert result.returncode == 0, result.stderr
        assert "CONFIG_OK" in result.stdout
