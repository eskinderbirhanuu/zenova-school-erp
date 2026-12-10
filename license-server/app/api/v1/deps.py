"""License server API dependencies."""
from fastapi import Request, Depends
from app.core.rate_limit import (
    rate_limiter,
    SCHOOL_VERIFY_LIMIT, SCHOOL_VERIFY_WINDOW,
    MONITORING_REPORT_LIMIT, MONITORING_REPORT_WINDOW,
    SCHOOL_LOGIN_LIMIT, SCHOOL_LOGIN_WINDOW,
    SCHOOL_REGISTER_LIMIT, SCHOOL_REGISTER_WINDOW,
)


async def rate_limit_school_verify(request: Request):
    """Rate limit for school license verification."""
    key = rate_limiter.get_client_key(request, "school_verify")
    await rate_limiter.check_limit(key, SCHOOL_VERIFY_LIMIT, SCHOOL_VERIFY_WINDOW)


async def rate_limit_monitoring_report(request: Request):
    """Rate limit for monitoring reports."""
    key = rate_limiter.get_client_key(request, "monitoring_report")
    await rate_limiter.check_limit(key, MONITORING_REPORT_LIMIT, MONITORING_REPORT_WINDOW)


async def rate_limit_school_login(request: Request):
    """Rate limit for school login."""
    key = rate_limiter.get_client_key(request, "school_login")
    await rate_limiter.check_limit(key, SCHOOL_LOGIN_LIMIT, SCHOOL_LOGIN_WINDOW)


async def rate_limit_school_register(request: Request):
    """Rate limit for school registration."""
    key = rate_limiter.get_client_key(request, "school_register")
    await rate_limiter.check_limit(key, SCHOOL_REGISTER_LIMIT, SCHOOL_REGISTER_WINDOW)