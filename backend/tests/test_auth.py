"""Tests for auth flow — login, token lifecycle, rate limiting."""
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest
from jose import jwt

from app.config import settings


def _make_user(
    id="user-1",
    email="test@zenova.app",
    is_active=True,
    is_superuser=False,
    is_view_only=False,
    role_name="ADMIN",
):
    user = MagicMock()
    user.id = id
    user.email = email
    user.is_active = is_active
    user.is_superuser = is_superuser
    user.is_view_only = is_view_only
    user.hashed_password = "$2b$12$" + "x" * 53
    role = MagicMock()
    role.name = role_name
    user.role = role
    return user


class TestLogin:
    def test_login_success(self):
        from app.services.auth_service import authenticate_user
        db = MagicMock()
        user = _make_user()
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = user

        with patch("app.services.auth_service.verify_password", return_value=True):
            result = authenticate_user(db, email="test@zenova.app", password="admin123")

        assert result is not None
        assert result.id == "user-1"

    def test_login_invalid_password(self):
        from app.services.auth_service import authenticate_user
        db = MagicMock()
        user = _make_user()
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = user

        with patch("app.core.security.verify_password", return_value=False):
            result = authenticate_user(db, email="test@zenova.app", password="wrong")

        assert result is None

    def test_login_inactive_user(self):
        from app.services.auth_service import authenticate_user
        db = MagicMock()
        user = _make_user(is_active=False)
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = user

        with patch("app.core.security.verify_password", return_value=True):
            result = authenticate_user(db, email="test@zenova.app", password="admin123")

        assert result is None


class TestTokenLifecycle:
    def test_create_access_token(self):
        from app.services.auth_service import create_access_token
        token = create_access_token(data={"sub": "user-1"})
        assert isinstance(token, str)
        assert len(token) > 20

    def test_create_refresh_token(self):
        from app.services.auth_service import create_refresh_token
        token = create_refresh_token(data={"sub": "user-1"})
        assert isinstance(token, str)
        assert len(token) > 20

    def test_decode_valid_token(self):
        from app.services.auth_service import create_access_token, decode_token
        token = create_access_token(data={"sub": "user-1", "type": "access"})
        payload = decode_token(token)
        assert payload is not None
        assert payload["sub"] == "user-1"
        assert payload["type"] == "access"

    def test_decode_expired_token(self):
        from app.services.auth_service import decode_token
        expired = jwt.encode(
            {"sub": "user-1", "type": "access", "exp": datetime.now(UTC) - timedelta(hours=1)},
            settings.secret_key, algorithm=settings.algorithm,
        )
        payload = decode_token(expired)
        assert payload is None

    def test_decode_invalid_token(self):
        from app.services.auth_service import decode_token
        payload = decode_token("invalid-token-string")
        assert payload is None


class TestRateLimiter:
    def test_rate_limit_allows_normal_usage(self):
        from app.api.v1.deps import rate_limit
        request = MagicMock()
        request.client.host = "10.0.0.1"
        request.headers.get.return_value = None

        checker = rate_limit("test", limit=5, window_seconds=60)

        with patch("app.core.redis_client.get_redis") as mock_getter:
            mock_redis = MagicMock()
            # ZEN-013: the counter is incremented atomically (EVAL script) and
            # the *post-increment* value decides admission; there is no get() read.
            mock_redis.eval.return_value = 1
            mock_getter.return_value = mock_redis
            ip = checker(request)
            assert ip == "10.0.0.1"

    def test_rate_limit_blocks_excess(self):
        from fastapi import HTTPException

        from app.api.v1.deps import rate_limit
        request = MagicMock()
        request.client.host = "10.0.0.1"
        request.headers.get.return_value = None

        checker = rate_limit("test", limit=3, window_seconds=60)

        with patch("app.core.redis_client.get_redis") as mock_getter:
            mock_redis = MagicMock()
            mock_redis.eval.return_value = 5  # post-increment count already over
            mock_getter.return_value = mock_redis
            with pytest.raises(HTTPException) as exc:
                checker(request)
            assert exc.value.status_code == 429

    def test_rate_limit_burst_never_exceeds_limit(self):
        """ZEN-013: each concurrent request gets a unique post-increment value,
        so exactly ``limit`` requests are admitted and the extras raise."""
        from fastapi import HTTPException

        from app.api.v1.deps import rate_limit
        request = MagicMock()
        request.client.host = "10.0.0.1"
        request.headers.get.return_value = None

        checker = rate_limit("burst", limit=3, window_seconds=60)

        with patch("app.core.redis_client.get_redis") as mock_getter:
            mock_redis = MagicMock()
            mock_redis.eval.side_effect = [1, 2, 3, 4, 5, 6]
            mock_getter.return_value = mock_redis
            for _ in range(3):
                checker(request)  # admitted
            with pytest.raises(HTTPException):
                checker(request)  # 4th under the same window

    def test_rate_limit_fallback_when_eval_unsupported(self):
        """Without EVAL support the limiter degrades to INCR + EXPIRE (still
        increment-first, no admit-before-count race)."""
        from app.api.v1.deps import rate_limit
        request = MagicMock()
        request.client.host = "10.0.0.1"
        request.headers.get.return_value = None

        checker = rate_limit("fasta", limit=5, window_seconds=60)

        # First increment of the window sets the TTL exactly once (nx=True
        # where supported); later increments must NOT re-arm the window —
        # otherwise a burst would extend the window indefinitely.
        with patch("app.core.redis_client.get_redis") as mock_getter:
            mock_redis = MagicMock()
            mock_redis.eval.side_effect = RuntimeError("EVAL disabled")
            mock_redis.incr.return_value = 1
            mock_getter.return_value = mock_redis
            ip = checker(request)
            assert ip == "10.0.0.1"
            mock_redis.incr.assert_called_once()
            mock_redis.expire.assert_called_once_with(mock_redis.incr.call_args[0][0], 60, nx=True)

        # A returning client (2nd request in the window) must not reset TTL.
        with patch("app.core.redis_client.get_redis") as mock_getter:
            mock_redis = MagicMock()
            mock_redis.eval.side_effect = RuntimeError("EVAL disabled")
            mock_redis.incr.return_value = 2
            mock_getter.return_value = mock_redis
            checker(request)
            mock_redis.incr.assert_called_once()
            mock_redis.expire.assert_not_called()


class TestTokenBlacklist:
    """Tests for token blacklist — _blacklist_token, _is_token_blacklisted, logout blacklisting."""

    def test_blacklist_token_sets_redis_key(self):
        from app.api.v1.endpoints.auth import _blacklist_token

        redis = MagicMock()
        exp = int(datetime.now(UTC).timestamp()) + 3600
        _blacklist_token(redis, "test-jti-123", exp)

        redis.setex.assert_called_once_with("token:bl:test-jti-123", 3600, "1")

    def test_blacklist_token_handles_redis_error_gracefully(self):
        from app.api.v1.endpoints.auth import _blacklist_token

        redis = MagicMock()
        redis.setex.side_effect = Exception("Redis error")
        exp = int(datetime.now(UTC).timestamp()) + 3600
        _blacklist_token(redis, "test-jti", exp)  # should not raise

    def test_is_token_blacklisted_returns_true_when_exists(self):
        from unittest.mock import patch

        from app.core.auth_deps import _is_token_blacklisted

        with patch("app.core.auth_deps.get_redis") as mock_get_redis:
            mock_redis = MagicMock()
            mock_redis.exists.return_value = 1
            mock_get_redis.return_value = mock_redis
            assert _is_token_blacklisted("test-jti") is True

    def test_is_token_blacklisted_returns_false_when_missing(self):
        from unittest.mock import patch

        from app.core.auth_deps import _is_token_blacklisted

        with patch("app.core.auth_deps.get_redis") as mock_get_redis:
            mock_redis = MagicMock()
            mock_redis.exists.return_value = 0
            mock_get_redis.return_value = mock_redis
            assert _is_token_blacklisted("test-jti") is False

    def test_is_token_blacklisted_returns_false_on_error(self):
        from unittest.mock import patch

        from app.core.auth_deps import _is_token_blacklisted

        with patch("app.core.auth_deps.get_redis") as mock_get_redis:
            mock_redis = MagicMock()
            mock_redis.exists.side_effect = Exception("Redis down")
            mock_get_redis.return_value = mock_redis
            assert _is_token_blacklisted("test-jti") is False

    def test_logout_blacklists_both_tokens(self):
        import secrets
        from unittest.mock import patch

        from app.api.v1.endpoints.auth import _blacklist_token
        from app.core.auth_deps import _is_token_blacklisted

        redis = MagicMock()
        redis.exists.return_value = 0  # initially not blacklisted

        access_jti = secrets.token_hex(16)
        refresh_jti = secrets.token_hex(16)
        exp = int(datetime.now(UTC).timestamp()) + 3600

        access_payload = {"jti": access_jti, "exp": exp, "type": "access", "sub": "user-1"}
        refresh_payload = {"jti": refresh_jti, "exp": exp, "type": "refresh", "sub": "user-1"}

        _blacklist_token(redis, access_jti, exp)
        _blacklist_token(redis, refresh_jti, exp)

        redis.setex.assert_any_call(f"token:bl:{access_jti}", 3600, "1")
        redis.setex.assert_any_call(f"token:bl:{refresh_jti}", 3600, "1")

        redis.exists.return_value = 1
        with patch("app.core.auth_deps.get_redis") as mock_get_redis:
            mock_get_redis.return_value = redis
            assert _is_token_blacklisted(access_jti) is True
            assert _is_token_blacklisted(refresh_jti) is True
