"""School → Control Center reporting and update checks.

The school server had no way to appear in the Control Center's fleet view: the
monitoring endpoint that feeds it requires a Control Center admin token, which a
school never has. These tests pin the public report contract (including that it
is optional, best-effort and never raises into startup or the heartbeat loop)
and the advisory update check.
"""
import json
from unittest.mock import MagicMock, patch

import pytest

from app.services import control_center_service as ccs

URL = "http://control-center.test"


class _Response:
    def __init__(self, status_code: int, body=None):
        self.status_code = status_code
        self._body = body

    def json(self):
        if self._body is None:
            raise ValueError("no json")
        return self._body


def _install_transport(handler):
    class _Client:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def post(self, url, json=None, headers=None):
            return handler("POST", url, json, None)

        def get(self, url, params=None):
            return handler("GET", url, None, params)

    return patch.object(ccs.httpx, "Client", _Client)


@pytest.fixture(autouse=True)
def _reset_state():
    ccs._last_report_at = None
    with patch("app.config.settings.control_center_url", URL), \
            patch("app.config.settings.school_id", "SCH-1"), \
            patch("app.config.settings.build_id", "2.1.0"), \
            patch.object(ccs, "_dependency_status", return_value=("ok", "ok")), \
            patch.object(ccs, "_identity", return_value={
                "school_code": "FLT001", "server_id": "SRV-1",
            }):
        yield
    ccs._last_report_at = None


class TestReporting:
    def test_posts_the_documented_payload(self):
        seen = {}

        def handler(method, url, body, params):
            seen["method"] = method
            seen["url"] = url
            seen["body"] = body
            return _Response(200, {"found": True, "license_status": "active"})

        with _install_transport(handler):
            result = ccs.report_to_control_center(trigger="startup")

        assert seen["method"] == "POST"
        assert seen["url"] == f"{URL}/api/v1/public/schools/heartbeat"
        assert seen["body"] == {
            "school_code": "FLT001",
            "domain": "FLT001",
            "version": "2.1.0",
            "server_id": "SRV-1",
            "db_status": "ok",
            "redis_status": "ok",
        }
        assert result["found"] is True

    def test_unconfigured_control_center_is_a_no_op(self, tmp_path):
        # Point the remembered-URL file somewhere empty: a machine that once
        # talked to a Control Center has one on disk and would not be unconfigured.
        with patch("app.config.settings.control_center_url", ""),                 patch("app.services.control_center_service._remembered_url_path",
                      return_value=tmp_path / "control_center.json"):
            assert ccs.configured() is False
            assert ccs.report_to_control_center(trigger="startup") is None

    def test_unknown_school_is_reported_back_without_raising(self):
        with _install_transport(
            lambda m, u, b, p: _Response(200, {"found": False, "error": "unknown school"})
        ):
            result = ccs.report_to_control_center()
        assert result == {"found": False, "error": "unknown school"}

    def test_error_status_returns_none(self):
        with _install_transport(lambda m, u, b, p: _Response(500, {"detail": "boom"})):
            assert ccs.report_to_control_center() is None

    def test_transport_failure_never_raises(self):
        def boom(method, url, body, params):
            raise OSError("network unreachable")

        with _install_transport(boom):
            assert ccs.report_to_control_center() is None

    def test_unreadable_body_returns_none(self):
        with _install_transport(lambda m, u, b, p: _Response(200, None)):
            assert ccs.report_to_control_center() is None

    def test_a_restart_loop_is_throttled(self):
        calls = []

        def handler(method, url, body, params):
            calls.append(url)
            return _Response(200, {"found": True})

        with _install_transport(handler):
            ccs.report_to_control_center(trigger="startup", force=True)
            ccs.report_to_control_center(trigger="heartbeat")
        assert len(calls) == 1

    def test_force_ignores_the_throttle(self):
        calls = []

        def handler(method, url, body, params):
            calls.append(url)
            return _Response(200, {"found": True})

        with _install_transport(handler):
            ccs.report_to_control_center(force=True)
            ccs.report_to_control_center(force=True)
        assert len(calls) == 2

    def test_server_without_a_school_code_does_not_report(self):
        with patch.object(ccs, "_identity", return_value={}), \
                patch("app.config.settings.school_id", ""):
            assert ccs.report_to_control_center(force=True) is None

    def test_dependency_status_reports_known_values(self):
        db_status, redis_status = ccs._dependency_status()
        assert db_status in {"ok", "error"}
        assert redis_status in {"ok", "error", "disabled"}


class TestVersion:
    def test_build_id_is_used_when_it_looks_like_a_version(self):
        with patch("app.config.settings.build_id", "3.4.5"):
            assert ccs.school_version() == "3.4.5"

    def test_default_build_id_is_not_reported_as_a_version(self):
        with patch("app.config.settings.build_id", "0"):
            assert ccs.school_version() == "0.0.0"

    def test_missing_build_id_falls_back(self):
        with patch("app.config.settings.build_id", ""):
            assert ccs.school_version() == "0.0.0"


class TestUpdateCheck:
    def test_update_available_is_reported(self):
        def handler(method, url, body, params):
            assert method == "GET"
            assert url == f"{URL}/api/v1/updates/latest"
            assert params == {"current_version": "2.1.0"}
            return _Response(200, {
                "update_available": True,
                "version": "2.2.0",
                "changelog": "fixes",
                "is_mandatory": True,
                "file_size": 1234,
            })

        with _install_transport(handler):
            result = ccs.check_for_update()

        assert result["update_available"] is True
        assert result["latest_version"] == "2.2.0"
        assert result["current_version"] == "2.1.0"
        assert result["is_mandatory"] is True
        assert result["changelog"] == "fixes"

    def test_up_to_date_is_not_an_update(self):
        with _install_transport(
            lambda m, u, b, p: _Response(200, {"update_available": False})
        ):
            result = ccs.check_for_update()
        assert result["update_available"] is False
        assert result["latest_version"] == "2.1.0"

    def test_same_version_offered_is_still_not_an_update(self):
        with _install_transport(
            lambda m, u, b, p: _Response(200, {"update_available": True, "version": "2.1.0"})
        ):
            assert ccs.check_for_update()["update_available"] is False

    def test_unconfigured_returns_a_stable_shape(self, tmp_path):
        with patch("app.config.settings.control_center_url", ""),                 patch("app.services.control_center_service._remembered_url_path",
                      return_value=tmp_path / "control_center.json"):
            result = ccs.check_for_update()
        assert result["configured"] is False
        assert result["update_available"] is False
        assert "message" in result

    def test_unreachable_center_is_reported_not_raised(self):
        def boom(method, url, body, params):
            raise OSError("unreachable")

        with _install_transport(boom):
            result = ccs.check_for_update()
        assert result["update_available"] is False
        assert "unreachable" in result["message"].lower()

    def test_error_status_is_reported(self):
        with _install_transport(lambda m, u, b, p: _Response(503, {})):
            result = ccs.check_for_update()
        assert result["update_available"] is False
        assert "503" in result["message"]


class TestUpdateStatusEndpoint:
    def test_endpoint_states_that_installation_is_manual(self):
        from app.api.v1.endpoints.health import system_update_status

        with patch.object(ccs, "check_for_update", return_value={
            "configured": True, "current_version": "2.1.0", "update_available": False,
        }):
            result = system_update_status(_=None)

        assert result["installation"] == "manual"
        assert "operator" in result["note"].lower()

    def test_endpoint_requires_settings_management(self):
        import inspect

        from app.api.v1.endpoints.health import system_update_status

        signature = inspect.signature(system_update_status)
        assert "_" in signature.parameters
        default = signature.parameters["_"].default
        assert getattr(default, "dependency", None) is not None
