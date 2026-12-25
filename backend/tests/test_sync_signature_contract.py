"""Contract tests — the sync sender and receiver must agree byte for byte.

Regression class: the receiver was hardened to require a body-bound signature
(`<server_id>.<ts>.<sha256(canonical_body)>`) while the sender kept emitting the
legacy `<server_id>.<ts>` format. Every queue drain then failed verification, so
replication stopped silently and no test noticed because the two sides were
never exercised against each other.

These tests deliberately go through the same JSON serialisation the network
uses, so a drift in canonicalisation fails here instead of in the field.
"""
import json
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.services.sync_signature import (
    body_hash,
    build_sync_message,
    sign_sync_payload,
    verify_sync_signature,
)

SECRET = "shared-sync-secret-32-chars-minimum"
SERVER_ID = "SRV-AAAABBBBCCCC"
TIMESTAMP = "1770000000"


def _wire_round_trip(body: dict, sign_secret: str = SECRET,
                     verify_secret: str = SECRET) -> bool:
    """Sign `body` as the sender does, then verify as the receiver does.

    Mirrors the real path: the sender signs the dict it serialises, the receiver
    verifies the dict FastAPI parsed back out of the request body. The two
    secrets are separate parameters so a mismatch between peers is expressible.
    """
    signature = sign_sync_payload(sign_secret, SERVER_ID, TIMESTAMP, body)
    received = json.loads(json.dumps(body, default=str))
    return verify_sync_signature(
        secret=verify_secret,
        server_id=SERVER_ID,
        sync_ts=TIMESTAMP,
        payload=received,
        signature=signature,
    )


def _body() -> dict:
    return {
        "table": "students",
        "record_id": "stu-1",
        "operation": "create",
        "payload": {"first_name": "Alice", "amount": "100.00"},
        "school_id": "school-1",
        "branch_id": None,
        "server_id": SERVER_ID,
    }


class TestSignatureContract:
    def test_sender_and_receiver_agree_over_the_wire(self):
        assert _wire_round_trip(_body()) is True

    def test_tampered_body_is_rejected(self):
        body = _body()
        signature = sign_sync_payload(SECRET, SERVER_ID, TIMESTAMP, body)
        body["payload"] = {"first_name": "Alice", "amount": "999999.00"}
        assert verify_sync_signature(
            secret=SECRET, server_id=SERVER_ID, sync_ts=TIMESTAMP,
            payload=body, signature=signature,
        ) is False

    def test_signature_is_bound_to_the_timestamp(self):
        """A captured signature must not be reusable under a fresh timestamp."""
        body = _body()
        signature = sign_sync_payload(SECRET, SERVER_ID, TIMESTAMP, body)
        assert verify_sync_signature(
            secret=SECRET, server_id=SERVER_ID, sync_ts="1770003600",
            payload=body, signature=signature,
        ) is False

    def test_signature_is_bound_to_the_server_id(self):
        body = _body()
        signature = sign_sync_payload(SECRET, SERVER_ID, TIMESTAMP, body)
        assert verify_sync_signature(
            secret=SECRET, server_id="SRV-SOMEONEELSE", sync_ts=TIMESTAMP,
            payload=body, signature=signature,
        ) is False

    def test_wrong_secret_is_rejected(self):
        """Two peers with unpaired secrets must not accept each other's data."""
        assert _wire_round_trip(
            _body(), sign_secret=SECRET, verify_secret="a-different-secret-entirely"
        ) is False

    def test_legacy_format_is_rejected(self):
        """The removed `<server_id>.<ts>` signature must never verify again."""
        import hashlib
        import hmac

        body = _body()
        legacy = hmac.new(
            SECRET.encode(), f"{SERVER_ID}.{TIMESTAMP}".encode(), hashlib.sha256
        ).hexdigest()
        assert verify_sync_signature(
            secret=SECRET, server_id=SERVER_ID, sync_ts=TIMESTAMP,
            payload=body, signature=legacy,
        ) is False

    def test_missing_signature_is_rejected(self):
        assert verify_sync_signature(
            secret=SECRET, server_id=SERVER_ID, sync_ts=TIMESTAMP,
            payload=_body(), signature=None,
        ) is False

    def test_message_and_hash_are_the_documented_format(self):
        body = _body()
        message = build_sync_message(SERVER_ID, TIMESTAMP, body)
        assert message == f"{SERVER_ID}.{TIMESTAMP}.{body_hash(body)}"
        assert len(body_hash(body)) == 64

    def test_canonicalisation_ignores_key_order(self):
        """Key ordering must not change the hash, or peers would disagree."""
        assert body_hash({"a": 1, "b": 2}) == body_hash({"b": 2, "a": 1})


class TestSyncSecretResolution:
    def test_env_secret_wins(self):
        from app.services.sync_service import resolve_sync_secret

        with patch("app.config.settings.sync_secret", SECRET):
            assert resolve_sync_secret({"sync_secret": "stale-file-secret"}) == SECRET

    def test_identity_secret_is_the_fallback(self):
        from app.services.sync_service import resolve_sync_secret

        with patch("app.config.settings.sync_secret", ""):
            assert resolve_sync_secret({"sync_secret": "file-secret"}) == "file-secret"

    def test_no_secret_anywhere_returns_empty(self):
        from app.services.sync_service import resolve_sync_secret

        with patch("app.config.settings.sync_secret", ""):
            assert resolve_sync_secret({}) == ""


class TestServerIdentitySecretStability:
    def test_save_server_identity_preserves_an_existing_secret(self, tmp_path):
        """Regenerating on every save silently unpaired servers from each other."""
        from app.core import server_identity

        identity_file = tmp_path / "server_id.json"
        with patch.object(server_identity, "SERVER_ID_FILE", str(identity_file)):
            first = server_identity.save_server_identity("SRV-1", "MAIN_SCHOOL", "school-1")
            second = server_identity.save_server_identity("SRV-1", "MAIN_SCHOOL", "school-1")

        assert first["sync_secret"] == second["sync_secret"]
        assert first["sync_secret"]


class TestReceiveSyncEndpoint:
    """Endpoint-level checks: the receiver must fail closed, never trust the body."""

    def _call(self, payload, server_id, ts, sig, identity, secret):
        from app.api.v1.endpoints import sync as sync_endpoint

        with patch.object(sync_endpoint, "get_server_identity", return_value=identity), \
                patch("app.config.settings.sync_secret", secret), \
                patch.object(sync_endpoint.sync_service, "apply_sync_payload", return_value=1):
            return sync_endpoint.receive_sync(
                payload=payload,
                x_zenova_server_id=server_id,
                x_zenova_sync_ts=ts,
                x_zenova_sync_sig=sig,
                db=MagicMock(),
            )

    def test_valid_signature_is_accepted(self):
        import time

        ts = str(int(time.time()))
        body = _body()
        sig = sign_sync_payload(SECRET, SERVER_ID, ts, body)
        result = self._call(
            body, SERVER_ID, ts, sig,
            identity={"sync_secret": "ignored", "server_role": "VPS"}, secret=SECRET,
        )
        # SYNC-001: the response must not imply the data was applied. Inbound
        # sync records rows for audit/replay only; no apply registry exists yet.
        assert result["received"] is True
        assert result["count"] == 1
        assert result["applied"] is False
        assert "apply registry not implemented" in result["note"]

    def test_legacy_signature_is_rejected_with_401(self):
        import hashlib
        import hmac
        import time

        ts = str(int(time.time()))
        body = _body()
        legacy = hmac.new(
            SECRET.encode(), f"{SERVER_ID}.{ts}".encode(), hashlib.sha256
        ).hexdigest()
        with pytest.raises(HTTPException) as exc:
            self._call(
                body, SERVER_ID, ts, legacy,
                identity={"sync_secret": "ignored", "server_role": "VPS"}, secret=SECRET,
            )
        assert exc.value.status_code == 401

    def test_stale_timestamp_is_rejected_with_401(self):
        body = _body()
        stale_ts = "1700000000"
        sig = sign_sync_payload(SECRET, SERVER_ID, stale_ts, body)
        with pytest.raises(HTTPException) as exc:
            self._call(
                body, SERVER_ID, stale_ts, sig,
                identity={"sync_secret": "ignored", "server_role": "VPS"}, secret=SECRET,
            )
        assert exc.value.status_code == 401

    def test_no_configured_secret_returns_503(self):
        import time

        ts = str(int(time.time()))
        body = _body()
        sig = sign_sync_payload(SECRET, SERVER_ID, ts, body)
        with pytest.raises(HTTPException) as exc:
            self._call(body, SERVER_ID, ts, sig, identity={}, secret="")
        assert exc.value.status_code == 503
        assert "SYNC_SECRET" in str(exc.value.detail)
