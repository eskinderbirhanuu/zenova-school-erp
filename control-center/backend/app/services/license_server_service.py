"""License Server client for Control Center."""
import httpx
import logging
from typing import Optional
from datetime import datetime, timedelta, timezone
from app.config import settings

logger = logging.getLogger(__name__)

LICENSE_SERVER_ADMIN_TOKEN = None
LICENSE_SERVER_TOKEN_EXPIRY = None


async def get_license_server_token(force_refresh: bool = False) -> Optional[str]:
    """Get admin token from license server."""
    global LICENSE_SERVER_ADMIN_TOKEN, LICENSE_SERVER_TOKEN_EXPIRY
    if LICENSE_SERVER_ADMIN_TOKEN and not force_refresh:
        # Check if token is expired (with 5 min buffer)
        if LICENSE_SERVER_TOKEN_EXPIRY and datetime.now(timezone.utc) < LICENSE_SERVER_TOKEN_EXPIRY:
            return LICENSE_SERVER_ADMIN_TOKEN
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{settings.license_server_url}/api/v1/auth/login",
                json={
                    "email": settings.license_server_admin_email,
                    "password": settings.license_server_admin_password,
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                LICENSE_SERVER_ADMIN_TOKEN = data["access_token"]
                # Token expires in 60 minutes, set expiry to 55 minutes from now
                LICENSE_SERVER_TOKEN_EXPIRY = datetime.now(timezone.utc) + timedelta(minutes=55)
                return LICENSE_SERVER_ADMIN_TOKEN
            logger.error(f"License server login failed: {resp.status_code} {resp.text}")
    except Exception as e:
        logger.error(f"Failed to get license server token: {e}")
    return None


async def _make_authenticated_request(method: str, url: str, **kwargs) -> Optional[httpx.Response]:
    """Make an authenticated request with automatic token refresh on 401."""
    token = await get_license_server_token()
    if not token:
        return None
    
    async with httpx.AsyncClient(timeout=10.0) as client:
        headers = kwargs.pop("headers", {})
        headers["Authorization"] = f"Bearer {token}"
        resp = await client.request(method, url, headers=headers, **kwargs)
        
        # If token expired, force refresh and retry once
        if resp.status_code == 401:
            logger.warning("License server token expired, refreshing...")
            token = await get_license_server_token(force_refresh=True)
            if token:
                headers["Authorization"] = f"Bearer {token}"
                resp = await client.request(method, url, headers=headers, **kwargs)
        return resp


async def generate_license_on_server(
    school_id: str,
    license_type: str = "main",
    valid_until: Optional[str] = None,
    max_users: int = 100,
    max_branches: int = 1,
    school_code: Optional[str] = None,
    school_name: Optional[str] = None,
    plan: Optional[str] = None,
    features: Optional[dict] = None,
) -> Optional[dict]:
    """Generate a license on the external license server.

    The school code and name travel with the request so the authority can bind
    the key to that school and hand the name back to the school installer,
    which has no other way to learn it.
    """
    try:
        resp = await _make_authenticated_request(
            "POST",
            f"{settings.license_server_url}/api/v1/license/generate",
            json={
                "school_id": school_id,
                "license_type": license_type,
                "valid_until": valid_until,
                "max_users": max_users,
                "max_branches": max_branches,
                "school_code": school_code,
                "school_name": school_name,
                "plan": plan,
                "features": features,
            },
        )
        if resp and resp.status_code == 200:
            return resp.json()
        if resp:
            logger.error(f"License generation failed: {resp.status_code} {resp.text}")
        else:
            logger.error("No license server token available")
    except Exception as e:
        logger.error(f"Failed to generate license on server: {e}")
    return None


async def verify_license_on_server(
    license_key: str,
    machine_fingerprint: Optional[str] = None,
) -> Optional[dict]:
    """Verify a license on the external license server (admin endpoint)."""
    try:
        resp = await _make_authenticated_request(
            "POST",
            f"{settings.license_server_url}/api/v1/license/verify",
            json={
                "key": license_key,
                "machine_fingerprint": machine_fingerprint,
            },
        )
        if resp and resp.status_code == 200:
            return resp.json()
        if resp:
            logger.error(f"License verification failed: {resp.status_code} {resp.text}")
    except Exception as e:
        logger.error(f"Failed to verify license on server: {e}")
    return None


async def verify_license_on_server_public(
    license_key: str,
    machine_fingerprint: Optional[str] = None,
    school_code: Optional[str] = None,
) -> Optional[dict]:
    try:
        resp = await _make_authenticated_request(
            "POST",
            f"{settings.license_server_url}/api/v1/license/verify",
            json={
                "key": license_key,
                "machine_fingerprint": machine_fingerprint,
                "school_code": school_code,
            },
        )
    except httpx.TransportError:
        return None
    if resp is None or resp.status_code != 200:
        return {"valid": False, "message": "License authority verification unavailable"}
    try:
        result = resp.json()
    except ValueError:
        return {"valid": False, "message": "Invalid license authority response"}
    if not isinstance(result, dict) or not isinstance(result.get("valid"), bool):
        return {"valid": False, "message": "Invalid license authority response"}
    return result


async def activate_license_on_server(
    license_key: str,
    machine_fingerprint: str,
) -> Optional[dict]:
    """Activate a license on the external license server."""
    try:
        resp = await _make_authenticated_request(
            "POST",
            f"{settings.license_server_url}/api/v1/license/activate",
            json={
                "key": license_key,
                "machine_fingerprint": machine_fingerprint,
            },
        )
        if resp and resp.status_code == 200:
            return resp.json()
    except Exception as e:
        logger.error(f"Failed to activate license on server: {e}")
    return None


async def _license_state_change_on_server(path: str, payload: dict) -> Optional[dict]:
    """Shared helper for suspend/revoke/renew state changes on the license server.

    A 200 response can still refuse the change (``{"ok": false, ...}`` e.g.
    suspending a revoked licence). Treat that as a failed propagation so the
    caller records "propagation FAILED" instead of assuming success.
    """
    try:
        resp = await _make_authenticated_request("POST", f"{settings.license_server_url}{path}", json=payload)
        if resp and resp.status_code == 200:
            try:
                body = resp.json()
            except ValueError:
                logger.error("License server returned a non-JSON state change response")
                return None
            if isinstance(body, dict) and body.get("ok") is False:
                logger.error(f"License state change rejected by server: {body.get('message')}")
                return None
            return body
        if resp:
            logger.error(f"License state change failed: {resp.status_code} {resp.text}")
        else:
            logger.error("No license server token available")
    except Exception as e:
        logger.error(f"Failed license state change on server: {e}")
    return None


async def update_license_on_server(
    license_key: str,
    max_users: Optional[int] = None,
    max_branches: Optional[int] = None,
    plan: Optional[str] = None,
    features: Optional[dict] = None,
    valid_until: Optional[str] = None,
) -> Optional[dict]:
    """Propagate seat / branch / plan / feature / expiry changes to the authority.

    Without this, PATCH /licenses/{id} changed only the Control Center row and
    the schools kept the old seats, plan, features and expiry from the authority.
    """
    payload: dict = {"key": license_key}
    if max_users is not None:
        payload["max_users"] = max_users
    if max_branches is not None:
        payload["max_branches"] = max_branches
    if plan is not None:
        payload["plan"] = plan
    if features is not None:
        payload["features"] = features
    if valid_until is not None:
        payload["valid_until"] = valid_until
    return await _license_state_change_on_server("/api/v1/license/update", payload)


async def suspend_license_on_server(license_key: str, reason: Optional[str] = None) -> Optional[dict]:
    """Suspend a license on the external license server (state propagation)."""
    return await _license_state_change_on_server(
        "/api/v1/license/suspend", {"key": license_key, "reason": reason}
    )


async def reactivate_license_on_server(license_key: str) -> Optional[dict]:
    """Lift a suspension on the license server (state propagation).

    Without this, reactivating in the Control Center never reached the
    authority: the licence server kept refusing the key with "License has been
    suspended" while the operator's screen said active.
    """
    return await _license_state_change_on_server(
        "/api/v1/license/reactivate", {"key": license_key}
    )


async def revoke_license_on_server(license_key: str, reason: Optional[str] = None) -> Optional[dict]:
    """Revoke a license on the external license server (state propagation)."""
    return await _license_state_change_on_server(
        "/api/v1/license/revoke", {"key": license_key, "reason": reason}
    )


async def renew_license_on_server(license_key: str, valid_until: str) -> Optional[dict]:
    """Renew (extend expiry of) a license on the external license server."""
    return await _license_state_change_on_server(
        "/api/v1/license/renew", {"key": license_key, "valid_until": valid_until}
    )


async def ping_license_server() -> dict:
    """Probe license server connectivity for the service-health dashboard.

    Never raises; returns {reachable, authenticated, detail} with no secrets.
    """
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{settings.license_server_url}/api/v1/license/ping")
            reachable = resp.status_code == 200
            auth_ok = False
            if reachable:
                token = await get_license_server_token()
                auth_ok = bool(token)
            return {
                "reachable": reachable,
                "authenticated": auth_ok,
                "detail": "ok" if reachable else f"HTTP {resp.status_code}",
            }
    except httpx.TransportError as e:
        return {"reachable": False, "authenticated": False, "detail": f"unreachable: {type(e).__name__}"}
    except Exception as e:
        return {"reachable": False, "authenticated": False, "detail": f"error: {type(e).__name__}"}


async def list_school_licenses_on_server(school_id: str) -> Optional[list]:
    """List licenses for a school on the external license server."""
    try:
        resp = await _make_authenticated_request(
            "GET",
            f"{settings.license_server_url}/api/v1/license/school/{school_id}",
        )
        if resp and resp.status_code == 200:
            return resp.json()["licenses"]
        if resp:
            logger.error(f"List licenses failed: {resp.status_code} {resp.text}")
    except Exception as e:
        logger.error(f"Failed to list licenses on server: {e}")
    return None