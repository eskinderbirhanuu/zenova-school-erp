"""Regression tests for the 2026-12-27 independent review fixes.

* A refused heartbeat is answered with status=rejected; the school sender must
  record that as a failure instead of marking the server healthy.
* The JSON restore path must not send the SQLite-only PRAGMA to PostgreSQL.
"""
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.services import heartbeat_service as hs


class TestRejectedHeartbeatIsAFailure:
    def _identity(self):
        return SimpleNamespace(
            server_id="SRV-RV-1",
            school_code="RV1",
            server_role="primary",
            current_license_key="ZNV-RV-KEY",
            last_seen=None,
            last_heartbeat_error=None,
            last_heartbeat_response=None,
            remote_suspend=False,
        )

    def _response(self, payload):
        resp = MagicMock()
        resp.raise_for_status.return_value = None
        resp.json.return_value = payload
        return resp

    def test_rejected_heartbeat_sets_the_error_and_does_not_mark_seen(self):
        identity = self._identity()
        db = MagicMock()
        db.query.return_value.first.return_value = identity
        db.query.return_value.filter.return_value.first.return_value = identity

        with patch.object(hs.httpx, "post", return_value=self._response({"status": "rejected"})), \
                patch.object(hs, "apply_remote_control", lambda *a, **k: None), \
                patch.object(hs, "_report_to_control_center", return_value=None):
            result = hs.send_heartbeat(db)

        assert result["status"] == "rejected"
        assert identity.last_heartbeat_error and "rejected" in identity.last_heartbeat_error.lower()
        assert identity.last_seen is None

    def test_accepted_heartbeat_clears_the_error(self):
        identity = self._identity()
        identity.last_heartbeat_error = "stale error"
        db = MagicMock()
        db.query.return_value.first.return_value = identity
        db.query.return_value.filter.return_value.first.return_value = identity

        with patch.object(hs.httpx, "post", return_value=self._response({"status": "ok", "control": {}})), \
                patch.object(hs, "apply_remote_control", lambda *a, **k: None), \
                patch.object(hs, "_report_to_control_center", return_value=None):
            hs.send_heartbeat(db)

        assert identity.last_heartbeat_error is None
        assert identity.last_seen is not None


class TestJsonRestoreIsPortable:
    def test_pragma_is_only_sent_to_sqlite(self):
        source = (__import__("pathlib").Path(__file__).resolve().parents[1]
                  / "app" / "services" / "backup_service.py").read_text(encoding="utf-8")
        idx = source.index("PRAGMA foreign_keys=OFF")
        window = source[max(0, idx - 260): idx]
        assert 'dialect.name == "sqlite"' in window, (
            "the SQLite-only PRAGMA must be guarded by a dialect check or a "
            "PostgreSQL restore fails"
        )
