"""HTTP-level regression tests for mobile logout token revocation.

The real auth router, bearer-token dependency, JWT codec and CSRF middleware are
exercised over ASGI HTTP requests. Database and Redis are isolated in-memory
test boundaries; no external school data is touched.
"""
from __future__ import annotations

import asyncio
from unittest.mock import MagicMock

import httpx
import pytest
from fastapi import Depends, FastAPI

from app.api.v1.endpoints import auth as auth_endpoint
from app.config import settings
from app.core import auth_deps, redis_client
from app.core.auth_deps import get_current_user
from app.database import get_db
from app.main import CSRFMiddleware
from app.services import auth_service


@pytest.fixture(scope="session")
def event_loop_policy():
    """Use the Windows selector loop; Proactor socketpair startup hangs here."""
    selector_policy = getattr(asyncio, "WindowsSelectorEventLoopPolicy", None)
    return selector_policy() if selector_policy else asyncio.get_event_loop_policy()


class MemoryRedis:
    def __init__(self) -> None:
        self.values: dict[str, str] = {}

    def exists(self, key: str) -> int:
        return int(key in self.values)

    def setex(self, key: str, _ttl: int, value: str) -> bool:
        self.values[key] = str(value)
        return True

    def get(self, key: str) -> str | None:
        return self.values.get(key)

    def delete(self, *keys: str) -> int:
        deleted = 0
        for key in keys:
            if key in self.values:
                del self.values[key]
                deleted += 1
        return deleted


@pytest.fixture

def mobile_logout_app(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "secret_key", "logout-e2e-secret-key-at-least-32-bytes")
    user = MagicMock()
    user.id = "mobile-user-1"
    user.is_active = True
    user.school_id = "school-e2e-1"

    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = user
    redis = MemoryRedis()

    monkeypatch.setattr(redis_client, "get_redis", lambda: redis)
    monkeypatch.setattr(auth_deps, "get_redis", lambda: redis)
    monkeypatch.setattr(auth_service, "log_login_audit", lambda *_args, **_kwargs: None)

    app = FastAPI()
    app.add_middleware(CSRFMiddleware)
    app.include_router(auth_endpoint.router, prefix="/api/v1/auth")
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[auth_endpoint.AUTH_RATE_LIMIT] = lambda: "127.0.0.1"

    @app.get("/__test/protected")
    def protected(current_user=Depends(get_current_user)):
        return {"user_id": current_user.id}

    access_token = auth_service.create_access_token({"sub": user.id, "role": "PARENT"})
    refresh_token = auth_service.create_refresh_token({"sub": user.id})
    return app, redis, access_token, refresh_token


async def _mobile_logout(client: httpx.AsyncClient, access_token: str, refresh_token: str):
    return await client.post(
        "/api/v1/auth/logout",
        headers={
            "Authorization": f"Bearer {access_token}",
            "X-CSRF-Token": "csrf-e2e-token",
        },
        cookies={"csrf_token": "csrf-e2e-token"},
        json={"refresh_token": refresh_token},
    )


@pytest.mark.asyncio
async def test_mobile_logout_revokes_bearer_access_token(mobile_logout_app):
    app, _redis, access_token, refresh_token = mobile_logout_app
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await _mobile_logout(client, access_token, refresh_token)
        assert response.status_code == 200
        probe = await client.get(
            "/__test/protected",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        assert probe.status_code == 401
        assert probe.json()["detail"] == "Token has been revoked"


@pytest.mark.asyncio
async def test_mobile_logout_revokes_refresh_token_sent_in_json_body(mobile_logout_app):
    app, _redis, access_token, refresh_token = mobile_logout_app
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await _mobile_logout(client, access_token, refresh_token)
        assert response.status_code == 200
        refresh = await client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": refresh_token},
        )
        assert refresh.status_code == 401
        assert refresh.json()["detail"] == "Token has been revoked — possible token reuse detected. Please log in again."


@pytest.mark.asyncio
async def test_mobile_logout_expires_authentication_cookies(mobile_logout_app):
    app, _redis, access_token, refresh_token = mobile_logout_app
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await _mobile_logout(client, access_token, refresh_token)
    assert response.status_code == 200
    cookie_headers = response.headers.get_list("set-cookie")
    for name in ("access_token", "refresh_token", "user_role", "user_roles"):
        matching = [header for header in cookie_headers if header.startswith(f"{name}=")]
        assert matching, f"logout must expire the {name} cookie"
        assert "max-age=0" in matching[0].lower()
