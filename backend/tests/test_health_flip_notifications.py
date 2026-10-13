"""
Tests — /platform/health flips to critical → in-app + WebSocket notification
to super-admins. MagicMock-style (real-DB drop_all raises
CircularDependencyError so conftest mocks; see test_platform_health.py).
"""
import asyncio
import threading
from unittest.mock import MagicMock, patch

import pytest

from app.services import health_alert_service as health_alerts


@pytest.fixture(autouse=True)
def _clean_state():
    health_alerts.reset_health_alert_state()
    health_alerts.set_main_loop(None)
    yield
    health_alerts.reset_health_alert_state()
    health_alerts.set_main_loop(None)


def _patch_redis(value):
    return patch("app.core.redis_client.get_redis", return_value=value)


def _notify(db=None, status="critical", alerts=None):
    return health_alerts.notify_health_flip(db or MagicMock(), status, alerts or [])


class TestFlipDetection:
    def test_flip_to_critical_notifies_super_admins(self):
        db = MagicMock()
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1", "u2"]), \
             patch.object(health_alerts, "_schedule_ws_push") as ws, \
             _patch_redis(None):
            fired = _notify(db)

        assert fired is True
        assert db.add.call_count == 2  # one persisted Notification per super-admin
        assert ws.call_count == 2

    def test_critical_to_critical_no_duplicate(self):
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]), \
             patch.object(health_alerts, "_schedule_ws_push") as ws, \
             _patch_redis(None):
            assert _notify() is True
            assert _notify() is False
        assert ws.call_count == 1

    def test_recovery_re_arms(self):
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]), \
             patch.object(health_alerts, "_schedule_ws_push") as ws, \
             _patch_redis(None):
            assert _notify() is True
            assert _notify(status="ok") is False
            assert _notify(status="degraded") is False
            assert _notify() is True  # fires again after recovery
        assert ws.call_count == 2

    def test_ok_and_degraded_never_notify(self):
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]), \
             patch.object(health_alerts, "_schedule_ws_push") as ws, \
             _patch_redis(None):
            assert _notify(status="ok") is False
            assert _notify(
                status="degraded",
                alerts=[{"severity": "warning", "message": "Redis is unreachable"}],
            ) is False
        ws.assert_not_called()

    def test_no_recipients_is_not_fatal(self):
        with patch.object(health_alerts, "_super_admin_ids", return_value=[]), \
             patch.object(health_alerts, "_schedule_ws_push") as ws, \
             _patch_redis(None):
            assert _notify() is False
        ws.assert_not_called()
        # state was still updated — a second critical does not re-fire
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]):
            assert _notify() is False


class TestNotificationPayload:
    def test_message_includes_critical_alerts(self):
        db = MagicMock()
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]), \
             patch.object(health_alerts, "_schedule_ws_push"), \
             _patch_redis(None):
            _notify(db, alerts=[
                {"severity": "critical", "message": "Database is unreachable"},
                {"severity": "critical", "message": "2 license(s) suspended"},
            ])

        n = db.add.call_args[0][0]
        assert n.user_id == "u1"
        assert n.notification_type == "system"
        assert "Database is unreachable" in n.message
        assert "2 license(s) suspended" in n.message
        assert "CRITICAL" in n.title

    def test_ws_payload_matches_bell_shape(self):
        db = MagicMock()
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]), \
             patch.object(health_alerts, "_schedule_ws_push") as ws, \
             _patch_redis(None):
            _notify(db)

        n = db.add.call_args[0][0]
        payload = ws.call_args[0][1]
        assert ws.call_args[0][0] == "u1"
        assert payload["id"] == n.id
        assert payload["title"] == n.title
        assert payload["message"] == n.message
        assert payload["notification_type"] == n.notification_type
        assert payload["is_read"] == n.is_read
        assert payload["created_at"] == str(n.created_at)


class TestStateStorage:
    def test_redis_state_persists_across_calls(self):
        store = {}

        class FakeRedis:
            def get(self, k):
                return store.get(k)

            def set(self, k, v, ex=None):
                store[k] = v

            def delete(self, k):
                store.pop(k, None)

        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]), \
             patch.object(health_alerts, "_schedule_ws_push"), \
             _patch_redis(FakeRedis()):
            assert _notify() is True
            assert store["platform:health:status"] == "critical"
            # a "restart" (new session) still sees the Redis state — no re-fire
            assert _notify() is False

    def test_in_process_fallback_when_redis_unavailable(self):
        with patch.object(health_alerts, "_super_admin_ids", return_value=["u1"]), \
             patch.object(health_alerts, "_schedule_ws_push"), \
             _patch_redis(None):
            assert _notify() is True
            assert _notify() is False  # in-process state still dedupes


class TestSuperAdminResolution:
    def test_includes_superuser_and_role_holders(self):
        db = MagicMock()
        # Role.id lookup → ["role-1"]; user query (superuser ∪ role_id ∪ user_roles) → su + ur
        db.query.return_value.filter.return_value.all.side_effect = [
            [("role-1",)],
            [("su",), ("ur",)],
        ]
        ids = health_alerts._super_admin_ids(db)
        assert set(ids) == {"su", "ur"}

    def test_query_failure_returns_empty_not_fatal(self):
        db = MagicMock()
        db.query.return_value.filter.return_value.all.side_effect = Exception("db gone")
        assert health_alerts._super_admin_ids(db) == []


class TestWsPush:
    def test_push_runs_on_captured_loop(self):
        loop = asyncio.new_event_loop()
        t = threading.Thread(target=loop.run_forever, daemon=True, name="fake-uvicorn-loop")
        t.start()
        try:
            pushes = []

            async def fake_push(uid, payload):
                pushes.append((uid, payload))

            with patch.object(health_alerts.notification_manager, "push", fake_push):
                health_alerts.set_main_loop(loop)
                health_alerts._schedule_ws_push("u1", {"title": "System health is CRITICAL"})
                asyncio.run_coroutine_threadsafe(asyncio.sleep(0.05), loop).result(2)

            assert pushes == [("u1", {"title": "System health is CRITICAL"})]
        finally:
            loop.call_soon_threadsafe(loop.stop)
            t.join(timeout=2)
            loop.close()
            health_alerts.set_main_loop(None)

    def test_push_without_loop_is_skipped_not_fatal(self):
        health_alerts.set_main_loop(None)
        health_alerts._schedule_ws_push("u1", {"title": "x"})  # must not raise


class TestEndpointWiring:
    def test_endpoint_calls_notify_on_critical(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.side_effect = Exception("connection refused")
        db.query.return_value.filter.return_value.scalar.return_value = 0

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), \
            patch("app.core.redis_client.get_redis"), \
            patch("app.api.v1.endpoints.platform_commission.notify_health_flip") as notify:
            result = platform_health(db=db)

        assert result["status"] == "critical"
        notify.assert_called_once()
        assert notify.call_args[0][1] == "critical"

    def test_notify_failure_does_not_break_health_endpoint(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.side_effect = Exception("connection refused")
        db.query.return_value.filter.return_value.scalar.return_value = 0

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), \
            patch("app.core.redis_client.get_redis"), \
            patch("app.api.v1.endpoints.platform_commission.notify_health_flip", side_effect=Exception("boom")):
            result = platform_health(db=db)  # must not raise

        assert result["status"] == "critical"
