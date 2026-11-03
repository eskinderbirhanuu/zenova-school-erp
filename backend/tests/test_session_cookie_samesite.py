"""Regression test (Bug B2): direct-URL navigations bounced to /login.

Session cookies were SameSite=strict, so omnibox/bookmark top-level
navigations (treated as cross-site by browsers) withheld the access_token
cookie and the middleware redirected signed-in users to /login. Lax is the
industry-standard samesite for session cookies; CSRF protection is separate
(the csrf_token cookie + X-CSRF-Token header flow).
"""

from types import SimpleNamespace


def _make_response() -> SimpleNamespace:
    captured: dict[str, dict] = {}

    def set_cookie(key: str, value: str = "", **kwargs) -> None:
        captured[key] = dict(kwargs, value=value)

    response = SimpleNamespace(set_cookie=set_cookie, headers={})
    return SimpleNamespace(
        headers_client=response,
        set_cookie=set_cookie,
        captured=captured,
    )


def test_session_cookies_use_lax_samesite() -> None:
    from app.api.v1.endpoints.auth import _set_session_cookies

    holder: dict[str, dict] = {}
    response = SimpleNamespace()
    response.set_cookie = lambda key, value="", **kw: holder.update(
        {key: dict(kw, value=value)}
    )

    _set_session_cookies(
        response,
        SimpleNamespace(id="u-1", employee_id=None),
        role_name="ADMIN",
        role_names_str="ADMIN",
        access_token="a",
        refresh_token="r",
    )

    assert set(holder) == {"access_token", "refresh_token", "user_role", "user_roles"}
    for name, options in holder.items():
        assert options["samesite"] == "lax", (
            f"{name} must use samesite=lax so signed-in users survive "
            "top-level direct-URL navigations"
        )
    assert holder["access_token"]["httponly"] is True
    assert holder["access_token"]["path"] == "/"
