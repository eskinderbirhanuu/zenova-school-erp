"""B12 regression: /staff must not be readable by STUDENT or PARENT accounts.

QA bug: GET /api/v1/staff only required an authenticated user, so student and
parent sessions received 200 (an empty list only because the demo school has no
staff rows). Any staff account would have leaked names, emails and phones to
every portal user. The directory is now gated to staff-facing roles.
"""

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.endpoints import staff as staff_endpoints
from app.api.v1.deps import get_current_user
from app.database import get_db


class _User:
    def __init__(self, role_name: str):
        self.id = "user-1"
        self.email = f"{role_name.lower()}@zenova.app"
        self.full_name = "Test User"
        self.is_active = True
        self.is_superuser = False
        self.is_view_only = False
        self.school_id = "school-1"
        self.branch_id = "branch-1"
        # Real user rows load the primary role relationship; require_staff_viewer
        # reads it directly before falling back to STUDENT_VIEW.
        self.role = SimpleNamespace(name=role_name)
        self._role = role_name

    def get_role_names(self):
        return [self._role]


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(staff_endpoints.router, prefix="/api/v1")
    db = MagicMock()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[staff_endpoints.get_include_deleted] = lambda: False
    with TestClient(app) as c:
        yield c


@pytest.mark.parametrize("role_name", ["STUDENT", "PARENT"])
def test_portal_roles_cannot_list_staff(client, role_name):
    client.app.dependency_overrides[get_current_user] = lambda: _User(role_name)
    assert client.get("/api/v1/staff").status_code == 403


@pytest.mark.parametrize("role_name", ["STUDENT", "PARENT"])
def test_portal_roles_cannot_read_one_staff_member(client, role_name):
    client.app.dependency_overrides[get_current_user] = lambda: _User(role_name)
    assert client.get("/api/v1/staff/staff-1").status_code == 403


@pytest.mark.parametrize("role_name", ["ADMIN", "DIRECTOR", "REGISTRAR", "HR", "TEACHER"])
def test_staff_roles_can_list_staff(client, role_name):
    client.app.dependency_overrides[get_current_user] = lambda: _User(role_name)
    with patch("app.api.v1.endpoints.staff.staff_service.list_staff", return_value=[]):
        resp = client.get("/api/v1/staff")
    assert resp.status_code == 200
    assert resp.json() == []


def test_staff_directory_uses_shared_staff_viewer_guard():
    """Guard against drift: staff endpoints must use the shared roster guard.

    `require_staff_viewer` is the dependency that already keeps PARENT/STUDENT
    out of the school-wide student roster, so both surfaces stay in step.
    """
    import inspect

    src = inspect.getsource(staff_endpoints.list_staff)
    assert "require_staff_viewer()" in src
    src_detail = inspect.getsource(staff_endpoints.get_staff)
    assert "require_staff_viewer()" in src_detail
