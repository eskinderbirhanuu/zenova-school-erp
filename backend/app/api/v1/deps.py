"""API dependency injection — re-exports from core/ modules for backward compatibility.

New code should import directly from the core modules:
  - ``app.core.auth_deps`` for ``get_current_user``, ``get_client_ip``, etc.
  - ``app.core.rate_limit`` for ``rate_limit``, ``API_RATE_LIMIT``, etc.
"""
from fastapi import Depends

from app.core.auth_deps import (
    AuthContext,
    get_auth_context,
    get_client_ip,
    get_current_user,
    get_user_agent,
    require_csrf,
    require_inside_network,
    require_licensed_feature,
)
from app.core.permissions import require_staff_viewer
from app.core.rate_limit import (
    API_RATE_LIMIT,
    AUTH_RATE_LIMIT,
    LOGIN_RATE_LIMIT,
    MFA_LOGIN_RATE_LIMIT,
    rate_limit,
    rate_limit_key,
)
from app.database import get_db

__all__ = [
    "API_RATE_LIMIT",
    "AUTH_RATE_LIMIT",
    "LOGIN_RATE_LIMIT",
    "MFA_LOGIN_RATE_LIMIT",
    "AuthContext",
    "get_auth_context",
    "get_client_ip",
    "get_current_user",
    "get_db",
    "get_include_deleted",
    "get_user_agent",
    "rate_limit",
    "rate_limit_key",
    "require_csrf",
    "require_inside_network",
    "require_licensed_feature",
    "require_staff_viewer",
]


def get_include_deleted(current_user=Depends(get_current_user)) -> bool:
    """Dependency that returns whether the current user can include soft-deleted records."""
    return current_user.can_include_deleted()
