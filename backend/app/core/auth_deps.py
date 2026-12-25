"""Core authentication dependencies — safe for use from other core modules without circular imports."""
import hmac
import ipaddress
from dataclasses import dataclass

from fastapi import Depends, Header, Request
from sqlalchemy.orm import Session

from app.config import settings
from app.core.exceptions import ForbiddenException, UnauthorizedException
from app.core.redis_client import get_redis
from app.database import get_db
from app.models.user import User
from app.services.auth_service import decode_token, get_user_by_id


def get_client_ip(request: Request) -> str:
    """Get the real client IP address.

    Security: Only trust X-Forwarded-For when trusted_proxies is configured.
    Without trusted_proxies, always use the direct connection IP to prevent
    IP spoofing for rate limiting bypass.
    """
    peer = request.client.host if request.client else "unknown"
    forwarded = request.headers.get("X-Forwarded-For")
    trusted = {value.strip() for value in settings.trusted_proxies.split(",") if value.strip()}
    if not forwarded or peer not in trusted:
        return peer
    for value in reversed(forwarded.split(",")):
        candidate = value.strip()
        try:
            ipaddress.ip_address(candidate)
        except ValueError:
            return peer
        if candidate not in trusted:
            return candidate
    return peer


def get_user_agent(request: Request) -> str:
    return request.headers.get("User-Agent", "unknown")


# Methods that change state. Reads stay available from anywhere so a teacher or
# admin off-campus can still consult the system (the constitution's "view only"
# rule); only mutations are restricted to the school network, and to a valid
# licence (see ``_enforce_licence_write_lock``).
STATE_CHANGING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})

# Writes that stay open while the licence is invalid: signing in/out and
# credential recovery, plus licence management so a replacement key can be
# activated on a suspended, revoked or expired school.
LICENCE_WRITE_LOCK_EXEMPT_PREFIXES = ("/api/v1/auth/", "/api/v1/licenses/")


def request_is_outside_trusted_network(request: Request) -> bool:
    """True when TRUSTED_NETWORKS is configured and this request comes from outside it.

    Unset (the default) is a no-op, so existing deployments behave exactly as
    before. An undeterminable client address is also treated as inside: refusing
    it would lock out ASGI servers that do not populate ``request.client``.
    """
    if not settings.trusted_networks:
        return False
    ip = get_client_ip(request)
    if ip == "unknown":
        return False
    return not _ip_in_networks(ip, settings.trusted_networks)


def _is_token_blacklisted(jti: str) -> bool:
    try:
        redis = get_redis()
        return redis.exists(f"token:bl:{jti}") == 1
    except Exception:
        return False


def _enforce_licence_write_lock(request: Request) -> None:
    """Refuse every school write while the licence is not valid.

    Suspend, revoke and expiry used to stop only the feature-gated endpoints
    (NFC, QR, import, ID card); a revoked school could still create students and
    change every other record. The check sits next to the network guard in
    ``get_current_user`` so it covers permission-gated, role-gated and
    hand-rolled writes alike, and it reads the same cached status the feature
    gate uses. Only the auth and licence routes are exempt (login/logout,
    password/MFA recovery, activating a replacement licence).
    """
    if request.method not in STATE_CHANGING_METHODS:
        return
    path = request.url.path or ""
    if path.startswith(LICENCE_WRITE_LOCK_EXEMPT_PREFIXES):
        return
    from app.services.license_crypto import get_cached_license_status

    status_data = get_cached_license_status()
    if not status_data.get("valid", False):
        reason = status_data.get("message") or "licence is not valid"
        raise ForbiddenException(
            f"View only mode: changes are disabled ({reason})",
        )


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
    # Enforced here rather than on each route (ZEN-007): every authenticated
    # endpoint resolves the caller through this function, so one check covers
    # permission-gated, role-gated and hand-rolled writes alike. Unauthenticated
    # flows (login, refresh, activation, installer) never reach it.
    if (
        request.method in STATE_CHANGING_METHODS
        and request_is_outside_trusted_network(request)
    ):
        raise ForbiddenException(
            "View only mode: changes are only allowed from the school network",
        )
    _enforce_licence_write_lock(request)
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
        restrict_key = f"restrict_{feature}"
        if not status_data.get("valid", False):
            if status_data.get(restrict_key, True):
                raise ForbiddenException(f"View only mode. Cannot use {feature} without a valid license.")
        elif "features" in status_data and status_data.get(restrict_key, False):
            # A valid licence can still exclude a feature: the licence's feature
            # set (plan entitlements) is enforced, not only the view-only lock.
            raise ForbiddenException(
                f"Your licence plan does not include {feature}. Contact ZENOVA to upgrade.",
            )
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
    """Mark an off-network caller as view-only.

    Kept for explicit opt-in on read endpoints that want ``is_view_only``
    reflected in the response; mutation blocking no longer depends on this
    dependency being attached — ``get_current_user`` enforces it for every
    authenticated write.
    """
    def _check(request: Request, current_user: User = Depends(get_current_user)):
        if request_is_outside_trusted_network(request):
            current_user.is_view_only = True
        return current_user
    return _check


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
    def school_id(self) -> str | None:
        return getattr(self.user, "school_id", None)

    @property
    def id(self) -> str:
        return self.user.id

    @property
    def is_superuser(self) -> bool:
        return self.user.is_superuser

    @property
    def role(self) -> str | None:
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
