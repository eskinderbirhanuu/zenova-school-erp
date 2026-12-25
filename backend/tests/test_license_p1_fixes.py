"""Regression tests for the P1 licence finding: writes must be locked.

Suspend / revoke / expiry must lock every school write, not only the
feature-gated endpoints. The lock lives in ``get_current_user``.
"""
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import Request

from app.core import auth_deps
from app.core.auth_deps import get_current_user
from app.core.exceptions import ForbiddenException
from app.services.auth_service import create_access_token


def _request(method="POST", path="/api/v1/students"):
    return Request({
        "type": "http",
        "method": method,
        "path": path,
        "headers": [],
        "client": ("10.0.0.5", 4000),
    })


@pytest.fixture
def user(monkeypatch):
    account = SimpleNamespace(id="user-1", email="admin@school.edu", is_active=True, is_superuser=True)
    monkeypatch.setattr(auth_deps, "get_user_by_id", lambda db, uid: account)
    return account


def _auth(request):
    request.cookies["access_token"] = create_access_token({"sub": "user-1", "type": "access"})
    return get_current_user(request, db=MagicMock())


@pytest.mark.parametrize("method", ["POST", "PUT", "PATCH", "DELETE"])
def test_invalid_licence_blocks_every_write(method, user):
    status = {"valid": False, "message": "License suspended — contact ZENOVA"}
    with patch("app.services.license_crypto.get_cached_license_status", return_value=status):
        with pytest.raises(ForbiddenException) as excinfo:
            _auth(_request(method))
    assert excinfo.value.status_code == 403
    assert "View only mode" in excinfo.value.detail
    assert "suspended" in excinfo.value.detail.lower()


def test_valid_licence_allows_write(user):
    with patch("app.services.license_crypto.get_cached_license_status", return_value={"valid": True}):
        assert _auth(_request("POST")) is user


def test_reads_stay_allowed_when_licence_is_invalid(user):
    status = {"valid": False, "message": "License revoked — contact ZENOVA"}
    with patch("app.services.license_crypto.get_cached_license_status", return_value=status):
        assert _auth(_request("GET")) is user


@pytest.mark.parametrize("path", ["/api/v1/auth/logout", "/api/v1/licenses/activate"])
def test_auth_and_licence_management_writes_stay_open(path, user):
    status = {"valid": False, "message": "License revoked — contact ZENOVA"}
    with patch("app.services.license_crypto.get_cached_license_status", return_value=status):
        assert _auth(_request("POST", path)) is user
