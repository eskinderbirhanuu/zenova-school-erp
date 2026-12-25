"""Core authentication dependencies — safe for use from other core modules without circular imports."""
import ipaddress
import hmac
from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session
from app.database import get_db
from app.services.auth_service import decode_token, get_user_by_id
from app.models.user import User
from app.config import settings
from app.core.redis_client import get_redis
from app.core.exceptions import UnauthorizedException, ForbiddenException


def get_client_ip(request: Request) -> str:
    """Get the real client IP address.
    
    Security: Only trust X-Forwarded-For when trusted_proxies is configured.
    Without trusted_proxies, always use the direct connection IP to prevent
    IP spoofing for rate limiting bypass.
    """
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        ips = [ip.strip() for ip in forwarded.split(",")]
        trusted_raw = settings.trusted_proxies
        if trusted_raw:
            trusted = {t.strip() for t in trusted_raw.split(",") if t.strip()}
            if trusted:
                # Walk backwards through the chain to find the first untrusted IP
                for ip in reversed(ips):
                    if ip not in trusted:
                        return ip
                return ips[-1]
        # No trusted proxies configured — never trust X-Forwarded-For
        # Fall through to use direct connection IP
    return request.client.host if request.client else "unknown"


def get_user_agent(request: Request) -> str:
    return request.headers.get("User-Agent", "unknown")


def _is_token_blacklisted(jti: str) -> bool:
    try:
        redis = get_redis()
        return redis.exists(f"token:bl:{jti}") == 1
    except Exception:
        return False


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get("access_token", "")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise UnauthorizedException("Missing authentication token")
    payload = decode_token(token)
    if payload is None:
        raise UnauthorizedException("Invalid or expired token")
    if payload.get("type") != "access":
        raise UnauthorizedException("Invalid token type")
    user_id = payload.get("sub")
    if not user_id:
        raise UnauthorizedException("Invalid token payload")
    jti = payload.get("jti")
    if jti and _is_token_blacklisted(jti):
        raise UnauthorizedException("Token has been revoked")
    user = get_user_by_id(db, user_id)
    if not user:
        raise UnauthorizedException("User not found or inactive")
    return user


def require_csrf(request: Request, x_csrf_token: str = Header(None, alias="X-CSRF-Token")):
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    csrf_cookie = request.cookies.get("csrf_token")
    if not x_csrf_token:
        raise ForbiddenException("Missing CSRF token")
    if not csrf_cookie or not hmac.compare_digest(x_csrf_token, csrf_cookie):
        raise ForbiddenException("Invalid CSRF token")


def _ip_in_networks(ip_str: str, networks_csv: str) -> bool:
    if not networks_csv:
        return False
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    for cidr in networks_csv.split(","):
        cidr = cidr.strip()
        if not cidr:
            continue
        try:
            net = ipaddress.ip_network(cidr, strict=False)
            if addr in net:
                return True
        except ValueError:
            pass
    return False


def require_licensed_feature(feature: str = "default"):
    async def _check(current_user: User = Depends(get_current_user)):
        from app.services.license_crypto import get_cached_license_status
        status_data = get_cached_license_status()
        if not status_data["valid"]:
            restrict_key = f"restrict_{feature}"
            if status_data.get(restrict_key, True):
                raise ForbiddenException(f"View only mode. Cannot use {feature} without a valid license.")
        return current_user
    return _check


def require_control_center_staff():
    """Only ZENOVA Control-Center staff may pass: superuser or any ZENOVA_* role.

    Used for card PDF production — school installs can REQUEST prints but can
    never download/print the card artwork themselves (ZENOVA-only print lane).
    """
    def _check(current_user: User = Depends(get_current_user)):
        if current_user.is_superuser:
            return current_user
        roles = current_user.get_role_names() or []
        if any(str(r).upper().startswith("ZENOVA_") for r in roles):
            return current_user
        raise ForbiddenException(
            "Card printing is ZENOVA Control-Center-only — schools submit print requests"
        )
    return _check


def require_inside_network():
    def _check(request: Request, current_user: User = Depends(get_current_user)):
        if not settings.trusted_networks:
            return current_user
        ip = get_client_ip(request)
        if ip == "unknown":
            return current_user
        if _ip_in_networks(ip, settings.trusted_networks):
            return current_user
        current_user.is_view_only = True
        return current_user
    return _check


from dataclasses import dataclass
from typing import Optional


@dataclass
class AuthContext:
    """Consolidated authentication context — user + permissions + shortcuts.
    
    Provides a single dependency to replace the common pattern of using both
    ``require_permission`` (router-level) and ``Depends(get_current_user)``
    (function-level) in the same endpoint.
    
    Usage::
    
        from app.core.auth_deps import get_auth_context
    
        @router.get("/items")
        def list_items(ctx: AuthContext = Depends(get_auth_context)):
            if not ctx.has_permission("students.view"):
                ...
            return service.list(ctx.school_id)
    """
    user: User

    def has_permission(self, permission: str) -> bool:
        from app.core.permissions import has_permission as _has_perm
        return _has_perm(self.user, permission)

    def has_any_permission(self, *permissions: str) -> bool:
        from app.core.permissions import has_permission as _has_perm
        return any(_has_perm(self.user, p) for p in permissions)

    def has_all_permissions(self, *permissions: str) -> bool:
        from app.core.permissions import has_permission as _has_perm
        return all(_has_perm(self.user, p) for p in permissions)

    def require_permission(self, *permissions: str) -> "AuthContext":
        if not permissions:
            return self
        from app.core.permissions import has_permission as _has_perm
        for perm in permissions:
            if _has_perm(self.user, perm):
                return self
        raise ForbiddenException(f"Missing one of: {', '.join(permissions)}")

    @property
    def school_id(self) -> Optional[str]:
        return getattr(self.user, "school_id", None)

    @property
    def id(self) -> str:
        return self.user.id

    @property
    def is_superuser(self) -> bool:
        return self.user.is_superuser

    @property
    def role(self) -> Optional[str]:
        return self.user.role.name if self.user.role else None

    @property
    def roles(self) -> list[str]:
        return self.user.get_role_names()

    @property
    def permissions(self) -> list[str]:
        from app.core.permissions import get_user_permissions
        return sorted(get_user_permissions(self.user))


    @property
    def can_include_deleted(self) -> bool:
        return self.is_superuser or self.role in ("ADMIN", "SUPER_ADMIN")


def get_auth_context(user: User = Depends(get_current_user)) -> AuthContext:
    """Consolidated auth dependency — returns an ``AuthContext`` with user + permission helpers.
    
    Replaces the need for both router-level ``require_permission()``
    and function-level ``Depends(get_current_user)`` in the same endpoint.
    """
    return AuthContext(user=user)
