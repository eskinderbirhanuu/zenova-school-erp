"""Production startup guards for Control Center settings (ZEN-005 / task T-14).

The Control Center signs in to the licence authority with
``LICENSE_SERVER_ADMIN_PASSWORD``. Its shipped default (``ChangeMe123!``) is
published in source, so a production deployment that never overrode it would
authenticate upstream with a public credential. ``Settings`` now refuses to
start in that case, alongside the existing SECRET_KEY and
SUPER_ADMIN_PASSWORD guards.

Each test builds ``Settings`` explicitly (it does not re-import the module, which
would validate the ambient environment) and flips ``ENVIRONMENT`` for the
duration, because the guard reads it from the process environment.
"""
import pytest

from app.config import Settings

STRONG_SECRET = "s" * 48
STRONG_ADMIN = "admin-password-strong-1"
STRONG_LICENSE = "licence-password-strong-1"
STRONG_TOTP = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"


def _production(monkeypatch, **overrides):
    monkeypatch.setenv("ENVIRONMENT", "production")
    values = {
        "environment": "production",
        "secret_key": STRONG_SECRET,
        "super_admin_password": STRONG_ADMIN,
        "license_server_admin_password": STRONG_LICENSE,
        "super_admin_totp_secret": STRONG_TOTP,
    }
    values.update(overrides)
    return Settings(**values)


class TestLicenseServerPasswordGuard:
    @pytest.mark.parametrize("password", [
        "",                 # never configured
        "ChangeMe123!",     # the published default
        "change-me",
        "changeme",
        "super123",
        "short",            # below the length floor
        "abc123",           # 6 chars
        "CHANGE_ME_LICENSE_SERVER_ADMIN_PASSWORD_12_CHARS",  # the shipped placeholder
        "change_me_long_enough_but_a_placeholder",
    ])
    def test_production_refuses_weak_or_missing_password(self, monkeypatch, capsys, password):
        with pytest.raises(SystemExit) as exit_info:
            _production(monkeypatch, license_server_admin_password=password)
        assert exit_info.value.code == 1
        assert "LICENSE_SERVER_ADMIN_PASSWORD is required in production" in capsys.readouterr().err

    def test_production_accepts_a_strong_password(self, monkeypatch):
        settings = _production(monkeypatch)
        assert settings.license_server_admin_password == STRONG_LICENSE

    def test_development_keeps_the_working_default(self, monkeypatch):
        """Dev/test convenience is unchanged — only production is refused."""
        monkeypatch.setenv("ENVIRONMENT", "test")
        settings = Settings(environment="test", license_server_admin_password="ChangeMe123!")
        assert settings.license_server_admin_password == "ChangeMe123!"

    def test_guard_runs_alongside_the_existing_secret_key_guard(self, monkeypatch, capsys):
        """A weak SECRET_KEY still aborts first, with its own message."""
        with pytest.raises(SystemExit):
            _production(monkeypatch, secret_key="short-secret")
        assert "SECRET_KEY environment variable is required in production" in capsys.readouterr().err


class TestTotpSecretGuard:
    @pytest.mark.parametrize("secret", ["", "   ", "not-base32!", "ABC", "1234567890123456"])
    def test_production_refuses_missing_or_invalid_totp_secret(self, monkeypatch, capsys, secret):
        with pytest.raises(SystemExit) as exit_info:
            _production(monkeypatch, super_admin_totp_secret=secret)
        assert exit_info.value.code == 1
        assert "SUPER_ADMIN_TOTP_SECRET is required in production" in capsys.readouterr().err

    def test_production_accepts_a_valid_totp_secret(self, monkeypatch):
        settings = _production(monkeypatch)
        assert settings.super_admin_totp_secret == STRONG_TOTP
