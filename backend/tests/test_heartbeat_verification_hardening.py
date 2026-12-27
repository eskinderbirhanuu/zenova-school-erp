"""Regression tests — heartbeat signature and freshness hardening.

Covers the two audit findings that were still open in the heartbeat receiver:

* ZEN-038 — the freshness predicate accepted arbitrarily future timestamps,
  because `abs(now - ts) > SKEW and (now - ts) > WINDOW` is always false for a
  future `ts` on the second clause.
* ZEN-037 — the legacy `HMAC(school_code)` signature binds no request field and
  was accepted before any server-id/timestamp/body check.

The tests call the endpoint function directly with a fake session so a rejected
request can be proven not to persist a heartbeat row.
"""
import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

SECRET = "test-secret-value-0123456789abcdef"


def _payload(ts: datetime, **overrides):
    from app.api.v1.endpoints.license_authority import HeartbeatPayload

    data = {
        "server_id": "SRV-TEST-0001",
        "school_code": "ETA82444",
        "server_role": "MAIN_SCHOOL",
        "version": "1.0.0",
        "timestamp": ts.isoformat(),
        "license_key": "ZNV-AAAA-1111-BBBB-2222",
    }
    data.update(overrides)
    return HeartbeatPayload(**data)


def _sign(payload, secret: str = SECRET, server_id: str | None = None) -> str:
    server_id = server_id or payload.server_id
    body = json.dumps(payload.model_dump(), sort_keys=True, separators=(",", ":"))
    message = f"{payload.timestamp}|{server_id}|{body}".encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def _legacy_sign(payload, secret: str = SECRET) -> str:
    return hmac.new(secret.encode(), payload.school_code.encode(), hashlib.sha256).hexdigest()


def _call(payload, signature, *, secret=SECRET, production=False, legacy=None, db=None):
    """Invoke the endpoint exactly as FastAPI would, with controlled settings."""
    from app.api.v1.endpoints.license_authority import license_heartbeat

    fake_settings = MagicMock()
    fake_settings.sync_secret = secret
    fake_settings.is_production = production
    # `is True` in the implementation means a plain bool is required.
    fake_settings.heartbeat_allow_legacy_hmac = False if legacy is None else legacy
    with patch("app.api.v1.endpoints.license_authority.settings", fake_settings):
        return license_heartbeat(
            payload,
            request=MagicMock(),
            db=db if db is not None else MagicMock(),
            x_server_id=payload.server_id,
            x_hmac_signature=signature,
        )


def _rejects(payload, signature, **kwargs):
    """A-12: refused heartbeats answer status=rejected and are logged as such.

    Only the refusal audit row may be written — never an accepted heartbeat.
    """
    db = MagicMock()
    result = _call(payload, signature, db=db, **kwargs)
    assert result.status == "rejected"
    for call in db.add.call_args_list:
        assert getattr(call.args[0], "status", None) == "rejected"
    return result


class TestFreshnessBounds:
    """ZEN-038 — explicit past/future bounds, no compound predicate."""

    def test_current_timestamp_is_accepted(self):
        payload = _payload(datetime.now(UTC))
        assert _call(payload, _sign(payload)).status == "ok"

    def test_just_inside_future_tolerance_is_accepted(self):
        payload = _payload(datetime.now(UTC) + timedelta(minutes=4))
        assert _call(payload, _sign(payload)).status == "ok"

    def test_just_beyond_future_tolerance_is_rejected(self):
        payload = _payload(datetime.now(UTC) + timedelta(minutes=6))
        _rejects(payload, _sign(payload))

    def test_days_ahead_is_rejected(self):
        payload = _payload(datetime.now(UTC) + timedelta(days=3))
        _rejects(payload, _sign(payload))

    def test_far_future_rejection_persists_only_the_refusal(self):
        """A rejected request is logged as rejected, never as an accepted heartbeat."""
        payload = _payload(datetime.now(UTC) + timedelta(days=30))
        _rejects(payload, _sign(payload))

    def test_just_inside_past_replay_window_is_accepted(self):
        payload = _payload(datetime.now(UTC) - timedelta(minutes=9))
        assert _call(payload, _sign(payload)).status == "ok"

    def test_beyond_past_replay_window_is_rejected(self):
        payload = _payload(datetime.now(UTC) - timedelta(minutes=11))
        _rejects(payload, _sign(payload))

    def test_missing_timestamp_is_rejected(self):
        from app.api.v1.endpoints.license_authority import HeartbeatPayload

        payload = HeartbeatPayload(server_id="SRV-TEST-0001", school_code="ETA82444")
        _rejects(payload, _sign(payload).replace(payload.timestamp or "x", "x"))

    def test_timezone_naive_timestamp_is_treated_as_utc(self):
        naive = datetime.now(UTC).replace(tzinfo=None)
        payload = _payload(naive)
        assert _call(payload, _sign(payload)).status == "ok"

    def test_modified_timestamp_after_signing_is_rejected(self):
        payload = _payload(datetime.now(UTC))
        signature = _sign(payload)
        payload.timestamp = (datetime.now(UTC) + timedelta(minutes=1)).isoformat()
        _rejects(payload, signature)


class TestLegacySignatureIsOptIn:
    """ZEN-037 — HMAC(school_code) must not authenticate by default."""

    def test_legacy_signature_rejected_by_default(self):
        payload = _payload(datetime.now(UTC))
        _rejects(payload, _legacy_sign(payload))

    def test_legacy_signature_rejected_when_flag_is_false(self):
        payload = _payload(datetime.now(UTC))
        _rejects(payload, _legacy_sign(payload), legacy=False)

    def test_legacy_signature_accepted_only_when_explicitly_enabled(self):
        payload = _payload(datetime.now(UTC))
        assert _call(payload, _legacy_sign(payload), legacy=True).status == "ok"

    def test_legacy_signature_still_requires_matching_server_id(self):
        from app.api.v1.endpoints.license_authority import license_heartbeat

        payload = _payload(datetime.now(UTC))
        signature = _legacy_sign(payload)
        fake_settings = MagicMock()
        fake_settings.sync_secret = SECRET
        fake_settings.is_production = False
        fake_settings.heartbeat_allow_legacy_hmac = True
        db = MagicMock()
        with patch("app.api.v1.endpoints.license_authority.settings", fake_settings):
            result = license_heartbeat(
                payload,
                request=MagicMock(),
                db=db,
                x_server_id="SRV-SOMEONE-ELSE",
                x_hmac_signature=signature,
            )
        assert result.status == "rejected"
        for call in db.add.call_args_list:
            assert getattr(call.args[0], "status", None) == "rejected"

    def test_legacy_signature_still_requires_fresh_timestamp(self):
        payload = _payload(datetime.now(UTC) + timedelta(days=2))
        _rejects(payload, _legacy_sign(payload), legacy=True)

    def test_legacy_signature_does_not_bind_changed_body_when_enabled(self):
        """The opt-in legacy digest authenticates school_code, not the body."""
        payload = _payload(datetime.now(UTC))
        signature = _legacy_sign(payload)
        payload.license_key = "ZNV-M-FORGED-DEADBEEF"
        assert _call(payload, signature, legacy=True).status == "ok"
        _rejects(payload, signature, legacy=False)


class TestReplayDedup:
    """VER-002 — a byte-identical captured request must not be admitted twice.

    The dedup marker is stored in Redis with the replay-window TTL. Genuine
    heartbeats carry a fresh timestamp (and therefore a fresh signature), so
    they are never treated as duplicates.
    """

    def test_unique_signature_is_accepted_and_persisted(self):
        payload = _payload(datetime.now(UTC))
        signature = _sign(payload)
        db = MagicMock()
        with patch("app.core.redis_client.get_redis", return_value=None):
            assert _call(payload, signature, db=db).status == "ok"
        db.add.assert_called_once()

    def test_identical_request_is_blocked_before_persisting(self):
        payload = _payload(datetime.now(UTC))
        signature = _sign(payload)
        db = MagicMock()

        def _fail_open_then_seen(getter, _id, key, ex, stored=[False]):
            stored[0] = not stored[0]
            return stored[0]

        fake_redis = MagicMock()
        # First request sets the marker (nx → True), second is a replay (nx → False).
        fake_redis.set.side_effect = [True, False]
        with patch("app.core.redis_client.get_redis", return_value=fake_redis):
            with patch(
                "app.api.v1.endpoints.license_authority.settings",
                MagicMock(**{"sync_secret": SECRET, "is_production": False}),
            ):
                from app.api.v1.endpoints.license_authority import license_heartbeat

                assert license_heartbeat(
                    payload, request=MagicMock(), db=db, x_server_id=payload.server_id,
                    x_hmac_signature=signature,
                ).status == "ok"
                replay = license_heartbeat(
                    payload, request=MagicMock(), db=db,
                    x_server_id=payload.server_id, x_hmac_signature=signature,
                )
        assert replay.status == "rejected"
        # accepted once, then one refusal row for the replay
        statuses = [getattr(c.args[0], "status", None) for c in db.add.call_args_list]
        assert statuses == ["ok", "rejected"]

    def test_redis_outage_fails_open(self):
        """Telemetry must not break when Redis is unreachable (fail-open)."""
        payload = _payload(datetime.now(UTC))
        signature = _sign(payload)
        db = MagicMock()
        with patch(
            "app.core.redis_client.get_redis",
            side_effect=RuntimeError("redis down"),
        ):
            assert _call(payload, signature, db=db).status == "ok"
        db.add.assert_called_once()

    def test_ttl_matches_replay_window(self):
        payload = _payload(datetime.now(UTC))
        signature = _sign(payload)
        fake_redis = MagicMock()
        fake_redis.set.return_value = True
        with patch("app.core.redis_client.get_redis", return_value=fake_redis):
            _call(payload, signature)
        kwargs = fake_redis.set.call_args.kwargs
        assert kwargs.get("ex") == 600  # HEARTBEAT_REPLAY_WINDOW = 10 min
