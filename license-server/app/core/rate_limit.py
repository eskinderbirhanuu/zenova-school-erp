"""Simple in-memory rate limiter for license server.

Thread-safe implementation using asyncio locks.
Not distributed (single-process only) — suitable for license server
which typically runs as a single instance.
"""
import time
import asyncio
from dataclasses import dataclass, field
from typing import Dict
from fastapi import Request, HTTPException, status


@dataclass
class RateLimitBucket:
    """Token bucket for a single client."""
    tokens: float
    last_refill: float = field(default_factory=time.monotonic)

    def take(self, capacity: int, refill_rate: float) -> bool:
        """Try to take one token. Returns True if allowed."""
        now = time.monotonic()
        # Refill tokens based on elapsed time
        elapsed = now - self.last_refill
        self.tokens = min(capacity, self.tokens + elapsed * refill_rate)
        self.last_refill = now

        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class InMemoryRateLimiter:
    """In-memory rate limiter with token bucket algorithm."""

    def __init__(self):
        self._buckets: Dict[str, RateLimitBucket] = {}
        self._lock = asyncio.Lock()

    async def check_limit(self, key: str, limit: int, window_seconds: int) -> bool:
        """Check if request is within rate limit.

        Args:
            key: Unique identifier (e.g., IP address or school_id)
            limit: Maximum requests allowed in the window
            window_seconds: Time window in seconds

        Returns:
            True if allowed, raises HTTPException if rate limited
        """
        async with self._lock:
            if key not in self._buckets:
                self._buckets[key] = RateLimitBucket(tokens=float(limit), last_refill=time.monotonic())
            bucket = self._buckets[key]
            refill_rate = limit / window_seconds  # tokens per second

            if not bucket.take(limit, refill_rate):
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Rate limit exceeded. Maximum {limit} requests per {window_seconds}s."
                )
            return True

    def get_client_key(self, request: Request, prefix: str = "") -> str:
        """Generate rate limit key from request."""
        # Use X-Forwarded-For if behind proxy, else client host
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            ip = forwarded.split(",")[0].strip()
        else:
            ip = request.client.host if request.client else "unknown"
        return f"{prefix}:{ip}"


# Global rate limiter instance
rate_limiter = InMemoryRateLimiter()


# Rate limit configurations
SCHOOL_VERIFY_LIMIT = 30      # 30 requests per minute
SCHOOL_VERIFY_WINDOW = 60
MONITORING_REPORT_LIMIT = 60  # 60 reports per minute
MONITORING_REPORT_WINDOW = 60
SCHOOL_LOGIN_LIMIT = 10       # 10 login attempts per 15 minutes
SCHOOL_LOGIN_WINDOW = 900
SCHOOL_REGISTER_LIMIT = 5     # 5 registrations per hour
SCHOOL_REGISTER_WINDOW = 3600