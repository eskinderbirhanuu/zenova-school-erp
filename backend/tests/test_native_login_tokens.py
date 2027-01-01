"""Native clients get their tokens in the JSON body; browsers keep cookies."""
from unittest.mock import MagicMock, patch

from fastapi import Response

from app.api.v1.endpoints import auth as auth_endpoint
from app.schemas.auth import LoginRequest


def _request(headers: dict[str, str]):
    request = MagicMock()
    request.headers = headers
    request.client = MagicMock()
    request.client.host = "10.0.0.5"
    request.cookies = {}
    request.state = MagicMock()
    request.url = MagicMock()
    return request


def _user():
    user = MagicMock()
    user.id = "user-1"
    user.email = "parent@school.test"
    user.employee_id = None
    user.is_active = True
    user.is_superuser = False
    user.is_view_only = False
    user.mfa_enabled = False
    user.hashed_password = "x"
    user.role = MagicMock()
    user.role.name = "PARENT"
    return user


def _run_login(headers: dict[str, str]):
    db = MagicMock()
    with (
        patch.object(auth_endpoint.auth_service, "authenticate_user", return_value=_user()),
        patch.object(auth_endpoint, "_check_brute_force", return_value=None),
        patch.object(auth_endpoint, "_record_failed_login", return_value=None),
        patch("app.core.redis_client.get_redis", return_value=None),
        patch.object(auth_endpoint.auth_service, "get_user_role_name", return_value="PARENT"),
        patch.object(auth_endpoint.auth_service, "get_user_role_names", return_value=["PARENT"]),
        patch.object(auth_endpoint.auth_service, "create_access_token", return_value="access-1"),
        patch.object(auth_endpoint.auth_service, "create_refresh_token", return_value="refresh-1"),
        patch.object(auth_endpoint.auth_service, "update_last_login", return_value=None),
        patch.object(auth_endpoint.auth_service, "log_login_audit", return_value=None),
        patch.object(auth_endpoint, "_set_session_cookies", return_value=None),
        patch.object(auth_endpoint.mfa_service, "mfa_required_for_any_role", return_value=False),
    ):
        return auth_endpoint.login(
            request=_request(headers),
            response=Response(),
            data=LoginRequest(email="parent@school.test", password="Sup3r-Secret-Pass"),
            db=db,
            ip="10.0.0.5",
        )


def test_native_client_receives_tokens_in_the_body():
    result = _run_login({"x-zenova-client": "native"})

    assert result.access_token == "access-1"
    assert result.refresh_token == "refresh-1"


def test_browser_login_still_returns_cookies_only():
    result = _run_login({})

    assert result.access_token is None
    assert result.refresh_token is None


def test_wants_body_tokens_matches_the_header_case_insensitively():
    assert auth_endpoint._wants_body_tokens(_request({"x-zenova-client": " Native "})) is True
    assert auth_endpoint._wants_body_tokens(_request({"x-zenova-client": "web"})) is False
    assert auth_endpoint._wants_body_tokens(_request({})) is False
