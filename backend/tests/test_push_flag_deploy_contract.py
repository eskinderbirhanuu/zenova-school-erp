"""Deploy-time contract tests: deploy.sh's FCM health check vs backend behavior.

`deploy/deploy.sh` probes the backend container env and emits one of:
  disabled | ok | missing <vars> | unreachable
Its WARN for `missing` assumes: with FEATURE_PUSH=true but FCM credentials
absent, device tokens still register and /config/features reports push=true,
but FCM delivery silently no-ops (`fcm_relay.push_enabled()` is False).

There is no Redis-cached push flag (`FCM_REDIS_KEY` does not exist) — the flag
is the env var FEATURE_PUSH mapped by pydantic-settings onto
`settings.feature_push` and read live by `/config/features`. These tests pin
that mechanism so the deploy check and the backend can't drift apart.
"""
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints.communication import register_device_token
from app.api.v1.endpoints.features import get_features
from app.config import Settings, settings
from app.services import fcm_relay
from app.services.fcm_relay import push_enabled, send_push


def _fresh_settings(monkeypatch, **env):
    """Build Settings from explicit env vars only (no .env file, no leftovers)."""
    for var in ("FEATURE_PUSH", "FCM_PROJECT_ID", "FCM_CREDENTIALS_JSON"):
        monkeypatch.delenv(var, raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    return Settings(_env_file=None)


class TestEnvVarMapping:
    """The probe reads FEATURE_PUSH / FCM_PROJECT_ID / FCM_CREDENTIALS_JSON from
    the container env; pydantic-settings must consume exactly those names."""

    def test_feature_push_true_lowercase(self, monkeypatch):
        # deploy probe treats only literal "true" as enabled
        s = _fresh_settings(monkeypatch, FEATURE_PUSH="true")
        assert s.feature_push is True

    def test_feature_push_false(self, monkeypatch):
        s = _fresh_settings(monkeypatch, FEATURE_PUSH="false")
        assert s.feature_push is False

    def test_feature_push_unset_defaults_to_disabled(self, monkeypatch):
        # probe: "${FEATURE_PUSH:-}" != "true" → disabled; backend must agree
        s = _fresh_settings(monkeypatch)
        assert s.feature_push is False

    def test_fcm_vars_map_to_relay_settings(self, monkeypatch):
        s = _fresh_settings(
            monkeypatch,
            FEATURE_PUSH="true",
            FCM_PROJECT_ID="proj",
            FCM_CREDENTIALS_JSON='{"client_email":"x"}',
        )
        assert s.fcm_project_id == "proj"
        assert s.fcm_credentials_json == '{"client_email":"x"}'


class TestDeployCheckStates:
    """Per-state contract: what the probe prints ↔ what the backend does."""

    def _patch_state(self, feature_push, project_id="", creds_json=""):
        return (
            patch.object(settings, "feature_push", feature_push),
            patch.object(settings, "fcm_project_id", project_id),
            patch.object(settings, "fcm_credentials_json", creds_json),
        )

    def test_disabled_state_flag_off(self):
        # Probe prints "disabled"; backend: flag off in /config/features,
        # delivery off, registration rejected.
        patches = self._patch_state(False, "proj", "{}")
        with patches[0], patches[1], patches[2]:
            assert get_features()["push"] is False
            assert push_enabled() is False

            with pytest.raises(HTTPException, match="Push channel is disabled"):
                register_device_token(
                    MagicMock(platform="android", token="tok-1"),
                    db=MagicMock(),
                    current_user=MagicMock(id="u1", school_id="s1"),
                )

    def test_missing_state_tokens_register_but_delivery_noops(self):
        # Probe prints "missing FCM_PROJECT_ID ..." and WARNs that tokens
        # register while delivery silently no-ops. Verify both halves.
        patches = self._patch_state(True, "", "")
        with patches[0], patches[1], patches[2]:
            # clients see push enabled → they register tokens
            assert get_features()["push"] is True

            db = MagicMock()
            db.query.return_value.filter.return_value.first.return_value = None
            device = register_device_token(
                MagicMock(platform="android", token="tok-1"),
                db=db,
                current_user=MagicMock(id="u1", school_id="s1"),
            )
            assert device.token == "tok-1"
            db.add.assert_called_once()

            # ...but delivery is a silent no-op: relay refuses to send
            assert push_enabled() is False
            notification = MagicMock(user_id="u1", school_id="s1")
            with patch.object(fcm_relay, "_send_to_fcm") as sender, \
                 patch.object(fcm_relay, "_prefs_allow_push", return_value=True):
                send_push(db, notification)  # must not raise
            sender.assert_not_called()

    def test_ok_state_delivers(self):
        # Probe prints "ok"; backend: flag on, credentials parsed, delivery runs.
        patches = self._patch_state(True, "proj", "{}")
        with patches[0], patches[1], patches[2]:
            assert get_features()["push"] is True
            assert push_enabled() is True

            db = MagicMock()
            # send_push applies two chained filters when the notification has
            # a school_id (user/device filter, then tenant scope).
            db.query.return_value.filter.return_value.filter.return_value.all.return_value = [
                MagicMock(token="tok-1")
            ]
            notification = MagicMock(user_id="u1", school_id="s1", title="t",
                                     message="m", notification_type="finance")
            with patch.object(fcm_relay, "_send_to_fcm", return_value=None) as sender, \
                 patch.object(fcm_relay, "_prefs_allow_push", return_value=True):
                send_push(db, notification)
            assert sender.call_count == 1

    def test_partial_credentials_still_noop(self):
        # Only one of the two vars present → probe reports "missing <one>",
        # backend must still refuse delivery (both are required).
        patches = self._patch_state(True, "proj", "")
        with patches[0], patches[1], patches[2]:
            assert push_enabled() is False
