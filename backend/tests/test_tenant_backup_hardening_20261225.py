"""Security audit 2026-12-25 — A-10 (backup route permissions) and A-13 (tenant fail-closed)."""
import os
os.environ.setdefault("SECRET_KEY", "x" * 48)

from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.api.v1.deps import get_current_user
from app.api.v1.endpoints import backup as backup_mod
from app.services import backup_service


def _user(**kw):
    base = dict(id="u", is_superuser=False, is_view_only=False, school_id="sch-a",
                role=None, is_active=True)
    base.update(kw)
    return SimpleNamespace(**base)


@pytest.fixture
def client_for():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine)()

    def make(user, perms):
        app = FastAPI()
        app.include_router(backup_mod.router, prefix="/api/v1")
        app.dependency_overrides[get_db] = lambda: db
        app.dependency_overrides[get_current_user] = lambda: user
        return TestClient(app), perms

    yield make
    db.close()
    engine.dispose()


class TestBackupRoutePermissions:
    @pytest.mark.parametrize("method,path", [
        ("get", "/api/v1/backups"),
        ("post", "/api/v1/backups"),
        ("get", "/api/v1/backups/status"),
    ])
    def test_user_without_settings_permission_is_refused(self, client_for, method, path):
        client, _ = client_for(_user(id="parent-1"), set())
        with patch("app.core.permissions.get_user_permissions", return_value=set()), \
             patch.object(backup_service, "create_backup", side_effect=AssertionError("must not run")), \
             patch.object(backup_service, "list_backups", side_effect=AssertionError("must not run")), \
             patch.object(backup_service, "backup_status", side_effect=AssertionError("must not run")):
            r = getattr(client, method)(path)
        assert r.status_code == 403, r.text

    @pytest.mark.parametrize("method,path,stub", [
        ("get", "/api/v1/backups", "list_backups"),
        ("post", "/api/v1/backups", "create_backup"),
        ("get", "/api/v1/backups/status", "backup_status"),
    ])
    def test_school_admin_with_settings_permission_is_allowed(self, client_for, method, path, stub):
        client, _ = client_for(_user(id="admin-a"), set())
        fake = {"ok": True} if stub != "list_backups" else []
        with patch("app.core.permissions.get_user_permissions", return_value={"settings.manage"}), \
             patch.object(backup_service, stub, return_value=fake):
            r = getattr(client, method)(path)
        assert r.status_code == 200, r.text


class TestTenantMiddlewareFailsClosed:
    def test_tenant_lookup_error_refuses_authenticated_request(self, monkeypatch):
        from app.core.security import get_password_hash  # noqa: F401  (ensures app imports)
        from app.main import app
        from app.services import auth_service
        from fastapi.testclient import TestClient as TC

        token = auth_service.create_access_token({"sub": "u-1", "school_id": "sch-a"})

        def boom(db, user_id):
            raise RuntimeError("db down")

        monkeypatch.setattr(auth_service, "get_user_by_id", boom)
        client = TC(app, raise_server_exceptions=False)
        r = client.get("/api/v1/students", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 503, r.text
        assert "Tenant context unavailable" in r.text

    def test_unauthenticated_request_still_passes(self):
        from app.main import app
        from fastapi.testclient import TestClient as TC
        r = TC(app).get("/api/v1/health/live")
        assert r.status_code == 200
