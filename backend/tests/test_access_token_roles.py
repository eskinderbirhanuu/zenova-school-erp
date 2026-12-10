"""ZEN-008 (task T-16) — access tokens carry the roles the UI authorises with.

The frontend middleware used to read a `user_role` cookie that JavaScript wrote
(`auth-context.tsx`), so `document.cookie = "user_role=ADMIN"` was enough to be
routed into the admin area. It now derives roles from the signed, HttpOnly access
token — which only works if the token actually carries them, including for
multi-role accounts (the old cookie path supplied the whole set).

These tests pin the claim contract so a future change to token creation cannot
silently empty the UI's role list.
"""
from app.services.auth_service import create_access_token, decode_token


class TestRolesClaim:
    def test_explicit_role_list_is_preserved(self):
        token = create_access_token({"sub": "u1", "roles": ["DIRECTOR", "TEACHER"]})
        payload = decode_token(token)
        assert payload["roles"] == ["DIRECTOR", "TEACHER"]

    def test_role_list_is_sorted_and_de_duplicated(self):
        token = create_access_token({"sub": "u1", "roles": ["TEACHER", "ADMIN", "TEACHER"]})
        assert decode_token(token)["roles"] == ["ADMIN", "TEACHER"]

    def test_singular_role_still_produces_a_list(self):
        """Tokens minted through a caller that only knows the primary role must
        still give the middleware something to authorise with."""
        payload = decode_token(create_access_token({"sub": "u1", "role": "TEACHER"}))
        assert payload["roles"] == ["TEACHER"]
        assert payload["role"] == "TEACHER"  # backwards compatibility

    def test_empty_and_blank_entries_are_dropped(self):
        token = create_access_token({"sub": "u1", "roles": ["", None, "ADMIN"]})
        assert decode_token(token)["roles"] == ["ADMIN"]

    def test_no_role_at_all_omits_the_claim(self):
        payload = decode_token(create_access_token({"sub": "u1"}))
        assert "roles" not in payload

    def test_token_shape_is_unchanged(self):
        payload = decode_token(create_access_token({"sub": "u1", "roles": ["ADMIN"]}))
        assert payload["type"] == "access"
        assert payload["sub"] == "u1"
        assert payload["jti"]
        assert payload["exp"]
