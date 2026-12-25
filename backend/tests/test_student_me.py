"""Tests for the student self-service endpoints (GET /students/me, POST /students/me/qr).

Real in-memory SQLite through the real router so route ordering ("me" before
"{student_id}") and tenant scoping are exercised end to end.
"""
import os
import uuid as uuid_mod
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

os.environ.setdefault("SECRET_KEY", "test-secret-key-student-me")

from app.database import Base, get_db
from fastapi import FastAPI as _FastAPI
from app.core.auth_deps import get_current_user, require_licensed_feature, require_csrf
from app.models.school import School
from app.models.student import Student
from app.models.user import User
from app.models.qr_code import QRCode


@pytest.fixture(autouse=True)
def license_ok(monkeypatch):
    """The require_licensed_feature factory produces fresh closures per route, so
    overriding it in dependency_overrides does not apply — patch the underlying
    license status (pattern from test_api_integration)."""
    from unittest.mock import patch as _patch
    with _patch("app.services.license_crypto.get_cached_license_status") as m:
        m.return_value = {"valid": True}
        yield m


@pytest.fixture()
def env():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine)()
    db.add(School(id="sch-1", name="Zenova", code="ZV1"))
    db.commit()

    student_user = User(
        id=str(uuid_mod.uuid4()), email="stu@zenova.app", hashed_password="x",
        full_name="Stu Dent", school_id="sch-1", is_active=True,
    )
    other_user = User(
        id=str(uuid_mod.uuid4()), email="other@zenova.app", hashed_password="x",
        full_name="Other User", school_id="sch-1", is_active=True,
    )
    unlinked_user = User(
        id=str(uuid_mod.uuid4()), email="unlinked@zenova.app", hashed_password="x",
        full_name="No Student", school_id="sch-1", is_active=True,
    )
    db.add_all([student_user, other_user, unlinked_user])
    db.commit()

    st = Student(
        id=str(uuid_mod.uuid4()), student_id="STU-2026-00001",
        first_name="Stu", last_name="Dent", gender="male",
        date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
        school_id="sch-1", status="active", user_id=student_user.id,
    )
    db.add(st)
    db.commit()

    # a student linked to a DIFFERENT account, for cross-account isolation checks
    db.add(Student(
        id=str(uuid_mod.uuid4()), student_id="STU-2026-00002",
        first_name="Other", last_name="Kid", gender="female",
        date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
        school_id="sch-1", status="active", user_id=other_user.id,
    ))
    db.commit()

    sub_app = _FastAPI()
    from app.api.v1.endpoints.students import router as students_router
    sub_app.include_router(students_router, prefix="/api/v1")
    sub_app.dependency_overrides[get_db] = lambda: db
    sub_app.dependency_overrides[get_current_user] = lambda: student_user
    sub_app.dependency_overrides[require_licensed_feature] = lambda: None
    sub_app.dependency_overrides[require_csrf] = lambda: None
    client = TestClient(sub_app)
    yield client, db, student_user
    client.close()
    sub_app.dependency_overrides.clear()
    db.close()


class TestStudentsMe:
    def test_returns_own_profile_linked_to_account(self, env):
        client, db, user = env
        res = client.get("/api/v1/students/me")
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["student_id"] == "STU-2026-00001"
        assert body["first_name"] == "Stu"
        assert body["qr_uuid"] is None  # no QR issued yet

    def test_404_when_no_student_linked(self, env):
        client, db, user = env
        unlinked = _make_unlinked(db)
        # swap the current user override on the sub-app
        client.app.dependency_overrides[get_current_user] = lambda: unlinked
        res = client.get("/api/v1/students/me")
        assert res.status_code == 404
        assert "No student profile" in res.json()["detail"]

    def test_me_route_not_captured_by_student_id_route(self, env):
        # "/students/me" must resolve to the self-service endpoint, not the {student_id} lookup
        client, db, user = env
        res = client.get("/api/v1/students/me")
        assert res.status_code == 200
        assert res.json()["student_id"] == "STU-2026-00001"

    def test_qr_issue_creates_then_reuses(self, env):
        client, db, user = env
        hdr = {"X-CSRF-Token": "test-csrf-token"}
        first = client.post("/api/v1/students/me/qr", headers=hdr)
        assert first.status_code == 200, first.text
        assert first.json()["reused"] is False
        assert first.json()["uuid"]

        second = client.post("/api/v1/students/me/qr", headers=hdr)
        assert second.status_code == 200
        assert second.json()["reused"] is True
        assert second.json()["uuid"] == first.json()["uuid"]

        # profile now exposes the QR uuid for the digital ID card
        me = client.get("/api/v1/students/me")
        assert me.json()["qr_uuid"] == first.json()["uuid"]

    def test_qr_issue_is_tenant_scoped(self, env):
        client, db, user = env
        res = client.post("/api/v1/students/me/qr", headers={"X-CSRF-Token": "test-csrf-token"})
        assert res.status_code == 200
        qr = db.query(QRCode).filter(QRCode.reference_type == "student").first()
        assert qr.school_id == "sch-1"


def _make_unlinked(db):
    """A user with no Student row linked to it."""
    from app.models.user import User as U
    return db.query(U).filter(U.email == "unlinked@zenova.app").first()
