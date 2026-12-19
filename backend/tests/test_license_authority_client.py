"""Contract resolution tests for the licence-authority client.

Regression class: the school called two different licence-verification paths
from two different code paths (`/api/v1/license/school-verify` at runtime and
`/api/v1/licenses/validate-public` in the installer), so a deployment whose
`LICENSE_SERVER_URL` pointed at the Control Center got a 404 from the runtime
path and quietly ran on the offline grace period. The client now tries the
canonical contract first, falls through the documented alternatives, and reports
which one answered.
"""
import json
from unittest.mock import patch

import pytest

from app.services import license_authority_client as client

CANONICAL = "/api/v1/license/school-verify"
ADMIN = "/api/v1/license/verify"
CONTROL_CENTER = "/api/v1/licenses/validate-public"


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


def _calls():
    seen = []

    def handler(url, body, headers):
        seen.append((url, body, headers))
        return _Response(404, {"detail": "Not Found"})

    return seen, handler


@pytest.fixture(autouse=True)
def _authority_url():
    with patch("app.config.settings.license_server_url", "https://authority.test"):
        yield


class TestContractResolution:
    def test_canonical_contract_is_preferred(self):
        def handler(url, body, headers):
            if url.endswith(CANONICAL):
                return _Response(200, {"valid": True, "license_type": "main", "message": "ok"})
            raise AssertionError(f"should not try {url} once the canonical contract answers")

        with _install_transport(handler):
            result = client.verify_license_remote("ZNV-KEY", machine_fingerprint="fp")
        assert result["valid"] is True
        assert result["contract"] == client.CANONICAL_CONTRACT

    def test_falls_through_to_the_admin_contract(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            if url.endswith(ADMIN):
                return _Response(200, {"valid": True, "message": "ok"})
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            result = client.verify_license_remote("ZNV-KEY")
        assert seen == [f"https://authority.test{CANONICAL}", f"https://authority.test{ADMIN}"]
        assert result["contract"] == client.ADMIN_CONTRACT

    def test_control_center_contract_is_normalised(self):
        """The Control Center spells expiry/seats differently — map them once."""

        def handler(url, body, headers):
            if url.endswith(CONTROL_CENTER):
                return _Response(200, {
                    "valid": True,
                    "expires_at": "2027-01-01T00:00:00",
                    "seats": 500,
                    "license_type": "main",
                })
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            result = client.verify_license_remote("ZNV-KEY", school_id="school-1")
        assert result["valid_until"] == "2027-01-01T00:00:00"
        assert result["max_users"] == 500
        assert result["contract"] == client.CONTROL_CENTER_CONTRACT

    def test_control_center_payload_uses_the_documented_field_names(self):
        seen = []

        def handler(url, body, headers):
            seen.append((url, body))
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            client.verify_license_remote("ZNV-KEY", school_id="school-9")
        cc_body = [b for u, b in seen if u.endswith(CONTROL_CENTER)][0]
        assert cc_body["license_key"] == "ZNV-KEY"
        assert cc_body["school_id"] == "school-9"
        assert cc_body["domain"] == "school-9"

    def test_no_contract_answering_returns_none(self):
        """A missing contract is a transport problem, never a 'licence invalid'."""
        _, handler = _calls()
        with _install_transport(handler):
            assert client.verify_license_remote("ZNV-KEY") is None

    def test_transport_error_returns_none_and_stops_early(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            raise OSError("connection refused")

        with _install_transport(handler):
            assert client.verify_license_remote("ZNV-KEY") is None
        assert seen == [f"https://authority.test{CANONICAL}"]

    def test_authoritative_rejection_is_returned_as_data(self):
        def handler(url, body, headers):
            if url.endswith(CANONICAL):
                return _Response(200, {"valid": False, "message": "License has been revoked"})
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            result = client.verify_license_remote("ZNV-KEY")
        assert result is not None
        assert result["valid"] is False
        assert result["message"] == "License has been revoked"

    def test_unparseable_200_body_moves_on_to_the_next_contract(self):
        def handler(url, body, headers):
            if url.endswith(CANONICAL):
                return _Response(200, None)  # .json() raises
            if url.endswith(ADMIN):
                return _Response(200, {"valid": True, "message": "ok"})
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            result = client.verify_license_remote("ZNV-KEY")
        assert result is not None and result["valid"] is True
        assert result["contract"] == client.ADMIN_CONTRACT

    def test_no_authority_url_returns_none(self):
        with patch("app.config.settings.license_server_url", ""):
            assert client.verify_license_remote("ZNV-KEY") is None


class TestMachineIdentityHeaders:
    def _captured_headers(self):
        seen = []

        def handler(url, body, headers):
            seen.append(headers or {})
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            client.verify_license_remote("ZNV-KEY")
        return seen[0]

    def test_hmac_headers_are_sent_for_a_paired_server(self):
        with patch("app.config.settings.sync_secret", "shared-secret-value"), \
                patch("app.core.server_identity.get_server_identity",
                      return_value={"server_id": "SRV-TEST", "sync_secret": "shared-secret-value"}):
            headers = self._captured_headers()
        assert headers.get("X-Server-ID") == "SRV-TEST"
        assert headers.get("X-Timestamp")
        assert headers.get("X-HMAC-Signature")

    def test_no_headers_when_the_server_is_not_paired(self):
        with patch("app.config.settings.sync_secret", ""), \
                patch("app.core.server_identity.get_server_identity", return_value=None):
            headers = self._captured_headers()
        assert "X-HMAC-Signature" not in headers


class TestPing:
    def test_ping_true_on_200(self):
        with _install_transport(lambda url, body, headers: _Response(200, {"status": "ok"})):
            assert client.ping_license_authority() is True

    def test_ping_false_on_error_status(self):
        with _install_transport(lambda url, body, headers: _Response(404, {})):
            assert client.ping_license_authority() is False

    def test_ping_false_on_transport_error(self):
        def handler(url, body, headers):
            raise OSError("unreachable")

        with _install_transport(handler):
            assert client.ping_license_authority() is False

    def test_ping_false_without_a_configured_url(self):
        with patch("app.config.settings.license_server_url", ""):
            assert client.ping_license_authority() is False

    def test_ping_falls_back_to_control_center_health_on_404(self):
        """A Control Center has no /license/ping; its /health/live means up."""
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            if url.endswith("/api/v1/health/live"):
                return _Response(200, {"status": "alive"})
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            assert client.ping_license_authority() is True
        assert seen == [
            "https://authority.test/api/v1/license/ping",
            "https://authority.test/api/v1/health/live",
        ]

    def test_ping_false_when_control_center_health_is_down_too(self):
        def handler(url, body, headers):
            if url.endswith("/api/v1/health/live"):
                return _Response(503, {"detail": "down"})
            return _Response(404, {"detail": "Not Found"})

        with _install_transport(handler):
            assert client.ping_license_authority() is False
