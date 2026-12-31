"""Route-level guards for the dashboard spine.

Every director aggregate and the school-wide timetable grid are leadership
only; an ordinary teacher or a student must be refused before any query runs.
"""
from unittest.mock import MagicMock

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.endpoints import behavior, chat, director, timetable
from app.core.auth_deps import get_current_user
from app.database import get_db


def make_user(role: str, school_id: str | None = "school-1"):
    user = MagicMock()
    user.id = "user-1"
    user.school_id = school_id
    user.is_superuser = False
    role_row = MagicMock()
    role_row.name = role
    user.role = role_row
    return user


def client_for(user) -> TestClient:
    app = FastAPI()
    for router in (director.router, timetable.router, behavior.router, chat.router):
        app.include_router(router, prefix="/api/v1")
    app.dependency_overrides[get_db] = lambda: MagicMock()
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def test_director_endpoints_refuse_a_teacher():
    client = client_for(make_user("TEACHER"))
    for path in (
        "/api/v1/director/overview",
        "/api/v1/director/behavior-summary",
        "/api/v1/director/gradebook-status",
        "/api/v1/director/at-risk-students",
        "/api/v1/director/staff-duty",
        "/api/v1/director/enrollment-trend",
        "/api/v1/director/activity",
        "/api/v1/attendance/summary",
    ):
        response = client.get(path)
        assert response.status_code == 403, f"{path} must be leadership only, got {response.status_code}"


def test_the_school_day_grid_refuses_non_leadership():
    client = client_for(make_user("PARENT"))
    response = client.get("/api/v1/timetable/school-day")
    assert response.status_code == 403


def test_a_director_without_a_school_is_refused():
    client = client_for(make_user("DIRECTOR", school_id=None))
    response = client.get("/api/v1/director/overview")
    assert response.status_code == 403


def test_a_student_may_not_record_behaviour_points():
    client = client_for(make_user("STUDENT"))
    response = client.post(
        "/api/v1/behavior/records",
        json={"student_id": "student-1", "category": "negative", "note": "Late"},
    )
    assert response.status_code == 403


def test_chat_thread_creation_validates_the_thread_type():
    client = client_for(make_user("TEACHER"))
    response = client.post(
        "/api/v1/chat/threads",
        json={"thread_type": "nonsense", "participant_user_ids": ["user-2"]},
    )
    assert response.status_code in (400, 403)
