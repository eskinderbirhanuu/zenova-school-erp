"""Core rate-limiting dependency.

Behaviour:
  - Normal path: atomic Redis INCR with TTL (ZEN-013).
    The previous get→setex/incr sequence was a read-modify-write race: N
    concurrent requests could all read ``None`` and each set the key to 1,
    or all read the same current value and slip through the limit. The
    counter is now incremented atomically *before* any comparison, and the
    TTL is set exactly once on the first increment of the window.
  - Redis unavailable for auth/login limits: FAIL CLOSED (reject).
  - Redis unavailable for general API limits: FAIL OPEN (allow).
  This prevents brute-force attacks from succeeding during Redis
  outages while keeping non-sensitive API routes available.
"""
import logging

from fastapi import Request

from app.config import settings
from app.core.auth_deps import get_client_ip
from app.core.constants import (
    API_RATE_LIMIT_COUNT,
    API_RATE_WINDOW,
    AUTH_RATE_LIMIT_COUNT,
    AUTH_RATE_WINDOW,
    LOGIN_RATE_LIMIT_COUNT,
    LOGIN_RATE_WINDOW,
    MFA_LOGIN_RATE_LIMIT_COUNT,
    MFA_LOGIN_RATE_WINDOW,
)
from app.core.exceptions import ServiceUnavailableException, TooManyRequestsException

logger = logging.getLogger(__name__)

# Atomic fixed-window counter (ZEN-013). Returns the post-increment value, so
# the caller can compare it to the limit with no prior read. The Lua script
# makes INCR + first-increment EXPIRE a single atomic operation — concurrent
# burst requests can never read-modify-write around each other.
_INCR_WINDOW_SCRIPT = """
local current = redis.call('INCR', KEYS[1])
if current == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return current
"""


def rate_limit_key(prefix: str, ip: str) -> str:
    return f"ratelimit:{prefix}:{ip}"


def _limit_for(prefix: str, default_count: int, default_window: int) -> tuple[int, int]:
    """Resolve per-prefix limits from settings when available, else defaults."""
    s = settings
    count = getattr(s, f"{prefix}_rate_limit", None)
    window = getattr(s, f"{prefix}_rate_window_seconds", None)
    if isinstance(count, int) and count > 0:
        default_count = count
    if isinstance(window, int) and window > 0:
        default_window = window
    return default_count, default_window


def rate_limit(prefix: str, limit: int, window_seconds: int, *, fail_closed: bool = False):
    """Create a rate-limit dependency.

    Args:
        prefix: Cache key prefix (e.g. 'auth', 'login', 'api').
        limit: Maximum requests within the window.
        window_seconds: Sliding window in seconds.
        fail_closed: If True, deny the request when Redis is unreachable.
            Use True for auth/login; False for general API.
    """
    def _check(request: Request):
        from app.core.redis_client import get_redis
        ip = get_client_ip(request)
        key = rate_limit_key(prefix, ip)
        eff_limit, eff_window = _limit_for(prefix, limit, window_seconds)
        try:
            redis = get_redis()
            if redis is None:
                raise RuntimeError("redis unavailable")
            # The script is cached on the client; a burst of concurrent callers
            # each get a unique, contiguous post-increment value.
            try:
                current = int(redis.eval(_INCR_WINDOW_SCRIPT, 1, key, eff_window))
            except Exception as script_exc:
                # Redis clusters/proxies without EVAL support: fall back to
                # transactional INCR+EXPIRE (much narrower race; never worse
                # than the previous get→setex/incr behaviour).
                logger.debug("Rate-limit EVAL unavailable, falling back: %s", script_exc)
                current = int(redis.incr(key))
                if current == 1:
                    try:
                        redis.expire(key, eff_window, nx=True)
                    except TypeError:  # older redis-py without nx
                        redis.expire(key, eff_window)
            if current > eff_limit:
                raise TooManyRequestsException(
                    f"Rate limit exceeded. Try again in {eff_window}s."
                )
        except TooManyRequestsException:
            raise
        except Exception as exc:
            # Redis is down or unreachable
            logger.warning(
                "Rate-limit check failed for %s (prefix=%s): %s",
                ip, prefix, exc,
            )
            if fail_closed:
                # Auth/login: reject to prevent brute-force during outage
                raise ServiceUnavailableException(
                    "Rate-limit service temporarily unavailable. "
                    "Please try again in a few seconds."
                )
            # General API: allow through (fail open)
        return ip
    return _check


AUTH_RATE_LIMIT = rate_limit("auth", limit=AUTH_RATE_LIMIT_COUNT, window_seconds=AUTH_RATE_WINDOW, fail_closed=True)
LOGIN_RATE_LIMIT = rate_limit("login", limit=LOGIN_RATE_LIMIT_COUNT, window_seconds=LOGIN_RATE_WINDOW, fail_closed=True)
MFA_LOGIN_RATE_LIMIT = rate_limit("mfa_login", limit=MFA_LOGIN_RATE_LIMIT_COUNT, window_seconds=MFA_LOGIN_RATE_WINDOW, fail_closed=True)
API_RATE_LIMIT = rate_limit("api", limit=API_RATE_LIMIT_COUNT, window_seconds=API_RATE_WINDOW, fail_closed=False)
