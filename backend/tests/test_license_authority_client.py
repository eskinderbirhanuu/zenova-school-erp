"""Unit tests for the single HMAC-authenticated licence-authority client.

All school verification traffic uses ``POST /api/v1/license/school-verify``
signed with ``SYNC_SECRET`` HMAC (and ``GET /api/v1/license/ping`` for health).
The unauthenticated Control Center ``/api/v1/licenses/validate-public`` and
admin-only ``/api/v1/license/verify`` endpoints must never be called.
"""
import json
import ssl
from unittest.mock import patch

import httpx
import pytest

from app.services import license_authority_client as client

CANONICAL = "/api/v1/license/school-verify"
ADMIN = "/api/v1/license/verify"
CONTROL_CENTER = "/api/v1/licenses/validate-public"
TEST_SECRET = "test-shared-sync-secret-value-0123456789"


class _Response:
    def __init__(self, status_code: int, body=None):
        self.status_code = status_code
        self._body = body
        self.text = json.dumps(body) if body is not None else ""

    def json(self):
        if self._body is None:
            raise ValueError("no json body")
        return self._body


def _install_transport(handler):
    """Patch the module's httpx.Client with one driven by `handler`."""

    class _Client:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

        def post(self, url, json=None, headers=None):
            return handler(url, json, headers)

        def get(self, url):
            return handler(url, None, None)

    return patch.object(client.httpx, "Client", _Client)


@pytest.fixture(autouse=True)
def _authority_config():
    with (
        patch("app.config.settings.license_server_url", "https://authority.test"),
        patch("app.config.settings.authority_urls", ""),
        patch("app.config.settings.sync_secret", TEST_SECRET),
        patch("app.core.server_identity.get_server_identity", return_value=None),
    ):
        yield


class TestSingleHmacContract:
    def test_calls_only_canonical_school_verify_with_hmac_headers(self):
        seen = []

        def handler(url, body, headers):
            seen.append((url, body, headers))
            return _Response(200, {"valid": True, "license_type": "main", "message": "ok"})

        with _install_transport(handler):
            result = client.verify_license_remote_detailed(
                "ZNV-KEY", machine_fingerprint="fp-1", school_code="SCH-1"
            )

        assert len(seen) == 1
        url, body, headers = seen[0]
        assert url == f"https://authority.test{CANONICAL}"
        assert body == {
            "key": "ZNV-KEY",
            "machine_fingerprint": "fp-1",
            "tpm_sealed": None,
            "environment": None,
            "school_code": "SCH-1",
        }
        assert headers.get("X-Timestamp")
        assert headers.get("X-HMAC-Signature")
        assert "X-Server-ID" in headers
        assert result["valid"] is True
        assert result["contract"] == client.CANONICAL_CONTRACT
        assert result["authority_url"] == "https://authority.test"
        assert result["transport_error"] is False

    def test_never_falls_back_to_validate_public_or_admin_verify_on_404(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            detailed = client.verify_license_remote_detailed("ZNV-KEY")
            compat = client.verify_license_remote("ZNV-KEY")

        assert seen == [f"https://authority.test{CANONICAL}"] * 2
        assert all(ADMIN not in u and CONTROL_CENTER not in u for u in seen)
        assert detailed["valid"] is False
        assert detailed["error_code"] == "endpoint_not_found"
        assert detailed["transport_error"] is True
        assert compat is None

    def test_missing_sync_secret_refuses_to_send_unsigned_request(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            return _Response(200, {"valid": True})

        with (
            patch("app.config.settings.sync_secret", ""),
            _install_transport(handler),
        ):
            detailed = client.verify_license_remote_detailed("ZNV-KEY")
            compat = client.verify_license_remote("ZNV-KEY")

        assert seen == []
        assert detailed["valid"] is False
        assert detailed["error_code"] == "missing_sync_secret"
        assert "SYNC_SECRET" in detailed["message"]
        assert compat is None

    def test_missing_authority_url_returns_clear_error(self):
        with patch("app.config.settings.license_server_url", ""):
            detailed = client.verify_license_remote_detailed("ZNV-KEY")
            compat = client.verify_license_remote("ZNV-KEY")

        assert detailed["valid"] is False
        assert detailed["error_code"] == "missing_authority_url"
        assert "LICENSE_SERVER_URL" in detailed["message"]
        assert compat is None

    def test_hmac_headers_include_server_id_when_paired(self):
        seen = []

        def handler(url, body, headers):
            seen.append(headers or {})
            return _Response(200, {"valid": True, "message": "ok"})

        with (
            patch(
                "app.core.server_identity.get_server_identity",
                return_value={"server_id": "SRV-TEST", "sync_secret": TEST_SECRET},
            ),
            _install_transport(handler),
        ):
            client.verify_license_remote_detailed("ZNV-KEY")

        assert seen[0]["X-Server-ID"] == "SRV-TEST"
        assert seen[0]["X-Timestamp"]
        assert seen[0]["X-HMAC-Signature"]


class TestErrorClassificationAndFailover:
    def test_http_401_reports_auth_failed_and_does_not_try_backup_url(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            return _Response(401, {"detail": "School token or X-HMAC-Signature required"})

        with (
            patch(
                "app.config.settings.authority_urls",
                "https://first.test,https://second.test",
            ),
            _install_transport(handler),
        ):
            result = client.verify_license_remote_detailed("ZNV-KEY")

        assert seen == [f"https://first.test{CANONICAL}"]
        assert result["valid"] is False
        assert result["error_code"] == "auth_failed"
        assert result["transport_error"] is False
        assert "SYNC_SECRET" in result["message"]

    def test_transport_error_fails_over_to_next_authority_url(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            if url.startswith("https://first.test"):
                raise httpx.ConnectError("connection refused")
            return _Response(200, {"valid": True, "license_type": "main", "message": "ok"})

        with (
            patch(
                "app.config.settings.authority_urls",
                "https://first.test,https://second.test",
            ),
            _install_transport(handler),
        ):
            result = client.verify_license_remote_detailed("ZNV-KEY")

        assert seen == [f"https://first.test{CANONICAL}", f"https://second.test{CANONICAL}"]
        assert result["valid"] is True
        assert result["authority_url"] == "https://second.test"

    def test_loopback_unreachable_mentions_container_localhost_caveat(self):
        def handler(url, body, headers):
            raise httpx.ConnectError("Connection refused")

        with (
            patch("app.config.settings.license_server_url", "http://127.0.0.1:8002"),
            _install_transport(handler),
        ):
            result = client.verify_license_remote_detailed("ZNV-KEY")

        assert result["error_code"] == "unreachable"
        assert "container" in result["message"].lower()

    def test_tls_error_reports_ca_certificate_hint(self):
        def handler(url, body, headers):
            raise ssl.SSLCertVerificationError("certificate verify failed")

        with _install_transport(handler):
            result = client.verify_license_remote_detailed("ZNV-KEY")

        assert result["error_code"] == "tls_error"
        assert "SSL_CERT_FILE" in result["message"]

    def test_dns_error_reports_hosts_hint(self):
        def handler(url, body, headers):
            raise httpx.ConnectError("[Errno -2] Name or service not known")

        with _install_transport(handler):
            result = client.verify_license_remote_detailed("ZNV-KEY")

        assert result["error_code"] == "unreachable"
        assert "resolve" in result["message"].lower()

    def test_timeout_error_returns_unreachable_and_compat_none(self):
        def handler(url, body, headers):
            raise httpx.ReadTimeout("timed out")

        with _install_transport(handler):
            detailed = client.verify_license_remote_detailed("ZNV-KEY")
            compat = client.verify_license_remote("ZNV-KEY")

        assert detailed["error_code"] == "unreachable"
        assert "timed out" in detailed["message"].lower()
        assert compat is None

    def test_invalid_json_or_missing_valid_flag_returns_invalid_response(self):
        for body in (None, {"status": "ok"}):
            with _install_transport(lambda url, b, h, _body=body: _Response(200, _body)):
                result = client.verify_license_remote_detailed("ZNV-KEY")
            assert result["valid"] is False
            assert result["error_code"] == "invalid_response"
            assert result["transport_error"] is True

    @pytest.mark.parametrize(
        "raw_msg,expected_code,expected_fragment",
        [
            ("License key not found", "unknown_key", "not found"),
            ("License does not belong to this school", "wrong_school", "does not belong"),
            ("License has expired", "expired", "expired"),
            ("License has been suspended", "suspended", "suspended"),
            ("License has been revoked", "revoked", "revoked"),
            ("Hardware fingerprint mismatch", "already_bound", "already bound"),
        ],
    )
    def test_policy_rejections_are_classified_clearly(
        self, raw_msg, expected_code, expected_fragment
    ):
        with _install_transport(
            lambda url, body, headers: _Response(200, {"valid": False, "message": raw_msg})
        ):
            detailed = client.verify_license_remote_detailed("ZNV-KEY")
            compat = client.verify_license_remote("ZNV-KEY")

        assert detailed["valid"] is False
        assert detailed["transport_error"] is False
        assert detailed["error_code"] == expected_code
        assert expected_fragment in detailed["message"].lower()
        if expected_code == "already_bound":
            # Preserved for legacy fingerprint retry in license_crypto._verify_cloud_license.
            assert "fingerprint" in detailed["message"].lower()
        assert compat is not None and compat["valid"] is False

    def test_policy_rejection_stops_without_trying_backup_url(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            return _Response(200, {"valid": False, "message": "License has been revoked"})

        with (
            patch(
                "app.config.settings.authority_urls",
                "https://first.test,https://second.test",
            ),
            _install_transport(handler),
        ):
            result = client.verify_license_remote_detailed("ZNV-KEY")

        assert seen == [f"https://first.test{CANONICAL}"]
        assert result["error_code"] == "revoked"


class TestPing:
    def test_ping_true_on_200(self):
        with _install_transport(lambda url, body, headers: _Response(200, {"status": "ok"})):
            assert client.ping_license_authority() is True

    def test_ping_false_on_404_without_health_live_fallback(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            assert client.ping_license_authority() is False
        assert seen == ["https://authority.test/api/v1/license/ping"]

    def test_ping_false_on_transport_error(self):
        def handler(url, body, headers):
            raise OSError("unreachable")

        with _install_transport(handler):
            assert client.ping_license_authority() is False

    def test_ping_false_without_a_configured_url(self):
        with patch("app.config.settings.license_server_url", ""):
            assert client.ping_license_authority() is False
