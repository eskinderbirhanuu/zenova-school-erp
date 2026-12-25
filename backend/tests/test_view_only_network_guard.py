"""ZEN-007 (task T-15) — the view-only control is actually wired.

Two defects:

1. ``require_inside_network`` existed but was **not attached to a single route**
   (``deps.py`` only re-exported it), so ``TRUSTED_NETWORKS`` had no effect at all.
2. Even if it had been attached, ``has_permission`` returned ``True`` for
   ``is_superuser`` *before* looking at ``is_view_only`` — the most powerful
   account was immune to the restriction.

The guard now runs in ``get_current_user``, the single authenticated choke point,
so it covers permission-gated, role-gated and hand-rolled writes without
decorating dozens of routes. Reads stay available from anywhere; ``TRUSTED_NETWORKS``
unset keeps the old behaviour exactly.
"""
from unittest.mock import MagicMock

import pytest
from fastapi import Request

from app.config import settings
from app.core import auth_deps
from app.core.auth_deps import (
    get_current_user,
    request_is_outside_trusted_network,
    require_inside_network,
)
from app.core.exceptions import ForbiddenException
from app.core.permissions import has_permission
from app.services.auth_service import create_access_token

STAFF_USER = {"sub": "user-1", "type": "access"}


def _request(method="POST", client=("203.0.113.9", 4000), headers=None):
    raw_headers = [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()]
    return Request({
        "type": "http",
        "method": method,
        "path": "/api/v1/students",
        "headers": raw_headers,
        "client": client,
    })


@pytest.fixture
def user(monkeypatch):
    """A loaded user, with db lookups stubbed out."""
    from app.models.user import User

    account = User(
        id="user-1",
        email="admin@school.edu",
        hashed_password="x",
        full_name="Admin",
        is_active=True,
        is_superuser=True,
    )
    monkeypatch.setattr(auth_deps, "get_user_by_id", lambda db, uid: account)
    return account


def _auth(request, user):
    request.cookies["access_token"] = create_access_token(STAFF_USER)
    return get_current_user(request, db=MagicMock())


@pytest.fixture(autouse=True)
def valid_licence(monkeypatch):
    """These tests cover the network rule only; keep the licence valid."""
    monkeypatch.setattr(
        "app.services.license_crypto.get_cached_license_status",
        lambda: {"valid": True, "message": "License is valid"},
    )


class TestDefaultBehaviourIsUnchanged:
    def test_unset_trusted_networks_allows_writes_from_anywhere(self, monkeypatch, user):
        monkeypatch.setattr(settings, "trusted_networks", "")
        assert _auth(_request("POST"), user) is user
        assert request_is_outside_trusted_network(_request("POST")) is False

    def test_request_without_client_address_is_treated_as_inside(self, monkeypatch, user):
        monkeypatch.setattr(settings, "trusted_networks", "10.0.0.0/8")
        assert _auth(_request("POST", client=None), user) is user


class TestWritesAreRestrictedWhenConfigured:
    @pytest.fixture(autouse=True)
    def configured(self, monkeypatch):
        monkeypatch.setattr(settings, "trusted_networks", "10.0.0.0/8")
        monkeypatch.setattr(settings, "trusted_proxies", "")

    @pytest.mark.parametrize("method", ["POST", "PUT", "PATCH", "DELETE"])
    def test_outside_writes_are_refused(self, method, user):
        with pytest.raises(ForbiddenException) as excinfo:
            _auth(_request(method), user)
        assert excinfo.value.status_code == 403
        assert "View only" in excinfo.value.detail

    def test_inside_writes_are_allowed(self, user):
        assert _auth(_request("POST", client=("10.1.2.3", 4000)), user) is user

    @pytest.mark.parametrize("method", ["GET", "HEAD", "OPTIONS"])
    def test_reads_from_outside_are_allowed(self, method, user):
        assert _auth(_request(method), user) is user

    def test_superuser_is_not_exempt(self, user):
        """The whole point: the strongest account obeys the network rule."""
        assert user.is_superuser is True
        with pytest.raises(ForbiddenException):
            _auth(_request("PUT"), user)

    def test_x_forwarded_for_is_ignored_without_a_trusted_proxy(self, user):
        spoofed = _request("POST", headers={"X-Forwarded-For": "10.9.9.9"})
        with pytest.raises(ForbiddenException):
            _auth(spoofed, user)

    def test_x_forwarded_for_is_honoured_for_a_trusted_proxy(self, monkeypatch, user):
        monkeypatch.setattr(settings, "trusted_proxies", "172.18.0.1")
        proxied = _request(
            "POST",
            client=("172.18.0.1", 4000),
            headers={"X-Forwarded-For": "10.9.9.9"},
        )
        assert _auth(proxied, user) is user

    def test_trusted_proxy_forwarding_an_outside_address_is_still_refused(
        self, monkeypatch, user
    ):
        monkeypatch.setattr(settings, "trusted_proxies", "172.18.0.1")
        proxied = _request(
            "POST",
            client=("172.18.0.1", 4000),
            headers={"X-Forwarded-For": "203.0.113.9"},
        )
        with pytest.raises(ForbiddenException):
            _auth(proxied, user)


class TestViewOnlyOutranksSuperuser:
    """`has_permission` used to return True for is_superuser before checking
    is_view_only, so the flag did nothing for SUPER_ADMIN."""

    def test_view_only_superuser_cannot_take_a_write_permission(self, user):
        assert has_permission(user, "student.create") is True
        user.is_view_only = True
        assert has_permission(user, "student.create") is False

    def test_view_only_superuser_keeps_read_permissions(self, user):
        user.is_view_only = True
        assert has_permission(user, "student.view") is True
        assert has_permission(user, "finance.read") is True
        assert has_permission(user, "audit.list") is True

    def test_superuser_without_the_flag_is_unrestricted(self, user):
        assert has_permission(user, "student.create") is True


class TestLegacyDependencyStillMarksReadOnly:
    def test_off_network_caller_is_marked_view_only(self, monkeypatch, user):
        monkeypatch.setattr(settings, "trusted_networks", "10.0.0.0/8")
        check = require_inside_network()
        marked = check(current_user=user, request=_request("GET"))
        assert marked.is_view_only is True

    def test_inside_caller_is_left_alone(self, monkeypatch, user):
        monkeypatch.setattr(settings, "trusted_networks", "10.0.0.0/8")
        check = require_inside_network()
        kept = check(current_user=user, request=_request("GET", client=("10.0.0.5", 4000)))
        # The column default is applied at flush, so an unsaved instance is None.
        assert not kept.is_view_only
