import pytest

from app.config import Settings

STRONG_KEY = "a-strong-secret-key-that-is-long-enough-32chars"
STRONG_SYNC_SECRET = "a-strong-sync-secret-that-is-long-enough"


def test_production_settings_require_non_default_secret_key():
    with pytest.raises(ValueError):
        Settings(environment="production", secret_key="dev-secret-key").validate()


def test_non_default_key_allowed_in_dev():
    settings = Settings(environment="development", secret_key="a-strong-secret-key-that-is-long-enough-32chars")
    settings.validate()
    assert settings.environment == "development"


# ── SYNC_SECRET hardening (audit ZEN-033 / task TB-01) ───────────────────────
# SYNC_SECRET signs heartbeat and sync HMACs. The example env files ship a
# placeholder that is published in the repository, so production must refuse
# it instead of authenticating with a value anyone can read.


def test_production_rejects_the_example_placeholder_sync_secret():
    with pytest.raises(ValueError) as exc:
        Settings(
            environment="production",
            secret_key=STRONG_KEY,
            sync_secret="CHANGE_ME_SHARED_SYNC_SECRET",
        ).validate()
    assert "SYNC_SECRET" in str(exc.value)


def test_production_rejects_a_short_sync_secret():
    with pytest.raises(ValueError) as exc:
        Settings(
            environment="production",
            secret_key=STRONG_KEY,
            sync_secret="short-secret",
        ).validate()
    assert "SYNC_SECRET" in str(exc.value)


def test_production_accepts_a_strong_sync_secret():
    settings = Settings(
        environment="production",
        secret_key=STRONG_KEY,
        sync_secret=STRONG_SYNC_SECRET,
    )
    settings.validate()
    # The rest of the production hardening still applies.
    assert settings.cookie_secure is True


def test_production_requires_a_secret_when_a_control_center_is_configured():
    """An unsigned control channel is fatal, not a silent degradation."""
    with pytest.raises(ValueError) as exc:
        Settings(
            environment="production",
            secret_key=STRONG_KEY,
            control_center_url="https://cc.example.et",
            sync_secret="",
        ).validate()
    assert "SYNC_SECRET" in str(exc.value)


def test_production_without_a_control_center_only_warns_on_a_missing_secret():
    """A school that runs without a control centre keeps booting unchanged."""
    settings = Settings(environment="production", secret_key=STRONG_KEY, sync_secret="")
    with pytest.warns(RuntimeWarning, match="SYNC_SECRET"):
        settings.validate()


def test_development_warns_but_accepts_a_placeholder_sync_secret():
    settings = Settings(
        environment="development",
        secret_key=STRONG_KEY,
        sync_secret="CHANGE_ME_SHARED_SYNC_SECRET",
    )
    with pytest.warns(RuntimeWarning, match="SYNC_SECRET"):
        settings.validate()
