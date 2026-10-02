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
) -> Optional[dict]:
    """Generate a license on the external license server."""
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