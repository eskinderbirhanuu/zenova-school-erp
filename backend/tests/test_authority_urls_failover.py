"""Ordered authority URL list (ZENOVA_AUTHORITY_URLS) failover.

The school tries the stable name first and the LAN fallback second. A dead
first URL must not stop the second one from answering; when every URL is dead
the result is None (transport failure), never an "invalid licence" decision.
"""
import json
from unittest.mock import patch

import pytest

from app.config import Settings
from app.services import license_authority_client as client

CANONICAL = "/api/v1/license/school-verify"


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


def _with_urls(urls: str):
    return patch("app.config.settings.authority_urls", urls)


class TestAuthorityUrlSetting:
    def test_comma_separated_list_is_ordered_and_cleaned(self, monkeypatch):
        monkeypatch.setenv("ZENOVA_AUTHORITY_URLS", " https://www.control.zenova.test/ , http://control.zenova.test:8001 ,,")
        settings = Settings(_env_file=None)
        assert settings.authority_url_list() == [
            "https://www.control.zenova.test",
            "http://control.zenova.test:8001",
        ]

    def test_empty_list_falls_back_to_license_server_url(self, monkeypatch):
        monkeypatch.setenv("ZENOVA_AUTHORITY_URLS", "")
        monkeypatch.setenv("LICENSE_SERVER_URL", "https://cc.example.test/")
        settings = Settings(_env_file=None)
        assert settings.authority_url_list() == ["https://cc.example.test"]

    def test_duplicates_are_removed_preserving_order(self, monkeypatch):
        monkeypatch.setenv("ZENOVA_AUTHORITY_URLS", "https://a.test,https://b.test,https://a.test")
        settings = Settings(_env_file=None)
        assert settings.authority_url_list() == ["https://a.test", "https://b.test"]

    def test_env_alias_zenova_authority_urls(self, monkeypatch):
        monkeypatch.setenv("ZENOVA_AUTHORITY_URLS", "https://first.test,http://second.test:8001")
        settings = Settings(_env_file=None)
        assert settings.authority_url_list() == ["https://first.test", "http://second.test:8001"]


class TestFailover:
    def test_dead_first_url_falls_over_to_second(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            if url.startswith("https://stable.test"):
                raise OSError("name does not resolve")
            if url.endswith(CANONICAL):
                return _Response(200, {"valid": True, "license_type": "main", "message": "ok"})
            return _Response(404, {"detail": "Not Found"})

        with _with_urls("https://stable.test,http://lan.test:8001"), _install_transport(handler):
            result = client.verify_license_remote("ZNV-KEY", machine_fingerprint="fp")
        assert result is not None and result["valid"] is True
        assert result["authority_url"] == "http://lan.test:8001"
        # First URL was tried (canonical contract only) before the fallback answered.
        assert seen[0] == f"https://stable.test{CANONICAL}"
        assert f"http://lan.test:8001{CANONICAL}" in seen

    def test_first_url_authoritative_answer_is_used_without_fallback(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            return _Response(200, {"valid": False, "message": "License has been revoked"})

        with _with_urls("https://stable.test,http://lan.test:8001"), _install_transport(handler):
            result = client.verify_license_remote("ZNV-KEY")
        assert result["valid"] is False
        assert result["authority_url"] == "https://stable.test"
        assert all(u.startswith("https://stable.test") for u in seen)

    def test_all_urls_dead_returns_none(self):
        def handler(url, body, headers):
            raise OSError("unreachable")

        with _with_urls("https://stable.test,http://lan.test:8001"), _install_transport(handler):
            assert client.verify_license_remote("ZNV-KEY") is None

    def test_404_on_both_urls_returns_none(self):
        def handler(url, body, headers):
            return _Response(404, {"detail": "Not Found"})

        with _with_urls("https://stable.test,http://lan.test:8001"), _install_transport(handler):
            assert client.verify_license_remote("ZNV-KEY") is None

    def test_ping_fails_over_to_second_url(self):
        seen = []

        def handler(url, body, headers):
            seen.append(url)
            if url.startswith("https://stable.test"):
                raise OSError("unreachable")
            return _Response(200, {"status": "ok"})

        with _with_urls("https://stable.test,http://lan.test:8001"), _install_transport(handler):
            assert client.ping_license_authority() is True
        assert seen == [
            "https://stable.test/api/v1/license/ping",
            "http://lan.test:8001/api/v1/license/ping",
        ]

    def test_ping_false_when_all_urls_fail(self):
        def handler(url, body, headers):
            raise OSError("unreachable")

        with _with_urls("https://stable.test,http://lan.test:8001"), _install_transport(handler):
            assert client.ping_license_authority() is False
