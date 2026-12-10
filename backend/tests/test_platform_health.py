"""
Tests — GET /platform/health: real infrastructure checks for the super-admin
dashboard (no mocks of the check logic itself). Asserts the endpoint returns
live DB/Redis/license-server checks and derives alerts from actual failures.
"""
from unittest.mock import MagicMock, patch


class TestPlatformHealth:
    def _endpoint(self):
        from app.api.v1.endpoints.platform_commission import platform_health
        return platform_health

    def test_all_operational_no_alerts(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        # COUNT queries return 0 (expired/suspended licenses, sync backlog)
        db.execute.return_value = MagicMock()
        db.query.return_value.filter.return_value.scalar.return_value = 0

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis"
        ):
            result = platform_health(db=db)

        assert result["status"] == "ok"
        assert result["alerts"] == []
        names = [s["name"] for s in result["services"]]
        assert "Database" in names
        assert "Redis" in names
        assert "License Server" in names
        assert "API" in names

    def test_db_down_sets_critical_alert(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.side_effect = Exception("connection refused")
        db.query.return_value.filter.return_value.scalar.return_value = 0

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis"
        ):
            result = platform_health(db=db)

        assert result["status"] == "critical"
        assert any(a["severity"] == "critical" and a["source"] == "database" for a in result["alerts"])

    def test_redis_down_sets_warning(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.return_value = MagicMock()
        db.query.return_value.filter.return_value.scalar.return_value = 0

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis",
            side_effect=Exception("redis down"),
        ):
            result = platform_health(db=db)

        assert result["status"] == "degraded"
        assert any(a["source"] == "redis" for a in result["alerts"])

    def test_license_server_down_sets_warning(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.return_value = MagicMock()
        db.query.return_value.filter.return_value.scalar.return_value = 0

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "down", "detail": "timeout", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis"
        ):
            result = platform_health(db=db)

        assert any(a["source"] == "license_server" for a in result["alerts"])
        lic = next(s for s in result["services"] if s["name"] == "License Server")
        assert lic["status"] == "down"

    def test_suspended_license_sets_critical_alert(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.return_value = MagicMock()
        # First scalar (expired) = 0, second (suspended) = 2
        db.query.return_value.filter.return_value.scalar.side_effect = [0, 2, 0]

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis"
        ):
            result = platform_health(db=db)

        assert any(
            a["severity"] == "critical" and "2 license(s) suspended" in a["message"]
            for a in result["alerts"]
        )

    def test_expired_license_sets_warning(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.return_value = MagicMock()
        db.query.return_value.filter.return_value.scalar.side_effect = [3, 0, 0]

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis"
        ):
            result = platform_health(db=db)

        assert any(
            a["severity"] == "warning" and "3 license(s) expired" in a["message"]
            for a in result["alerts"]
        )

    def test_sync_backlog_sets_warning_over_threshold(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.return_value = MagicMock()
        db.query.return_value.filter.return_value.scalar.side_effect = [0, 0, 150]

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis"
        ):
            result = platform_health(db=db)

        assert any(a["source"] == "sync" and "150" in a["message"] for a in result["alerts"])

    def test_no_backlog_alert_under_threshold(self):
        from app.api.v1.endpoints.platform_commission import platform_health

        db = MagicMock()
        db.execute.return_value = MagicMock()
        db.query.return_value.filter.return_value.scalar.side_effect = [0, 0, 5]

        with patch(
            "app.api.v1.endpoints.platform_commission._license_server_status",
            return_value={"status": "operational", "url": "http://x"},
        ), patch("app.core.server_identity.get_server_identity", return_value={"server_role": "org"}), patch(
            "app.core.redis_client.get_redis"
        ):
            result = platform_health(db=db)

        assert not any(a["source"] == "sync" for a in result["alerts"])


class TestLicenseAuthorityProbe:
    """The probe must hit a route the licence authority actually serves.

    Regression: it probed `/health/live`, which neither a standalone license
    server nor an org-mode ZENOVA server exposes, so a healthy authority was
    reported as degraded every time the dashboard loaded.
    """

    def _probe(self, responder):
        from app.api.v1.endpoints import platform_commission

        with patch("app.config.settings.license_server_url", "http://authority.test"), \
                patch("httpx.get") as mock_get:
            mock_get.side_effect = responder
            result = platform_commission._license_server_status()
        return result, mock_get

    def _response(self, status_code):
        resp = MagicMock()
        resp.status_code = status_code
        return resp

    def test_probes_the_ping_route(self):
        result, mock_get = self._probe(lambda url, timeout=None: self._response(200))
        assert mock_get.call_args[0][0] == "http://authority.test/api/v1/license/ping"
        assert result["status"] == "operational"

    def test_404_reports_a_misconfigured_url(self):
        result, _ = self._probe(lambda url, timeout=None: self._response(404))
        assert result["status"] == "degraded"
        assert "license/ping" in result["detail"]

    def test_other_status_is_degraded(self):
        result, _ = self._probe(lambda url, timeout=None: self._response(500))
        assert result["status"] == "degraded"
        assert result["detail"] == "HTTP 500"

    def test_transport_error_is_down(self):
        def boom(url, timeout=None):
            raise OSError("connection refused")

        result, _ = self._probe(boom)
        assert result["status"] == "down"

    def test_trailing_slash_in_config_does_not_double_up(self):
        from app.api.v1.endpoints import platform_commission

        with patch("app.config.settings.license_server_url", "http://authority.test/"), \
                patch("httpx.get") as mock_get:
            mock_get.return_value = self._response(200)
            platform_commission._license_server_status()
        assert mock_get.call_args[0][0] == "http://authority.test/api/v1/license/ping"
