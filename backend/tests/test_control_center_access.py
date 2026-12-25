"""Control-Center-only access guarantees.

1. Card PDF production (print-card download) is ZENOVA Control-Center-only:
   superuser or ZENOVA_* roles pass; school-side roles (ADMIN/REGISTRAR/…) are
   hard-blocked — schools submit print REQUESTS, ZENOVA prints.
2. /platform/fleet-health returns REAL per-school telemetry (heartbeat-derived
   online status, active users, 24h security events) and never fabricates data.
"""
import os
import uuid as uuid_mod
from datetime import datetime, timezone, timedelta

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.core.auth_deps import require_control_center_staff
from app.core.exceptions import ForbiddenException
from app.models.school import School
from app.models.user import User
from app.models.heartbeat import SchoolHeartbeat
from app.models.audit_log import AuditLog
from app.api.v1.endpoints.platform_commission import platform_fleet_health


class _FakeUser:
    def __init__(self, *, is_superuser=False, roles=None):
        self.id = "u-" + uuid_mod.uuid4().hex[:8]
        self.is_superuser = is_superuser
        self._roles = roles or []

    def get_role_names(self):
        if self.is_superuser:
            return ["SUPER_ADMIN"]
        return self._roles


def _dep():
    return require_control_center_staff()


class TestControlCenterStaffGate:
    def test_superuser_passes(self):
        dep = _dep()
        assert dep(current_user=_FakeUser(is_superuser=True)).is_superuser is True

    def test_zenova_card_officer_passes(self):
        dep = _dep()
        u = _FakeUser(roles=["ZENOVA_CARD_OFFICER"])
        assert dep(current_user=u) is u

    def test_school_admin_blocked(self):
        dep = _dep()
        with pytest.raises(ForbiddenException):
            dep(current_user=_FakeUser(roles=["ADMIN"]))

    def test_registrar_blocked(self):
        dep = _dep()
        with pytest.raises(ForbiddenException):
            dep(current_user=_FakeUser(roles=["REGISTRAR"]))

    def test_parent_blocked(self):
        dep = _dep()
        with pytest.raises(ForbiddenException):
            dep(current_user=_FakeUser(roles=["PARENT"]))


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    yield session
    session.close()
    engine.dispose()


class TestFleetHealthEndpoint:
    def test_real_telemetry_only(self, db):
        school = School(id="sch-f1", name="Fleet Academy", code="FLT1")
        db.add(school)
        db.add(School(id="sch-f2", name="Silent Academy", code="SIL1"))
        db.flush()
        hour_ago = datetime.now(timezone.utc) - timedelta(hours=1)
        db.add(SchoolHeartbeat(
            server_id="srv-1", school_code="FLT1", server_role="primary",
            version="2026.12.1", license_key="ZNV-X", received_at=hour_ago,
        ))
        db.flush()
        db.add(AuditLog(
            id=str(uuid_mod.uuid4()), school_id="sch-f1", user_id="u1",
            action="LOGIN_FAILED", table_name="users", created_at=datetime.now(timezone.utc),
        ))
        db.add(User(id="uu1", school_id="sch-f1", full_name="T", email="t1@x.demo", hashed_password="x", is_active=True))
        db.commit()

        admin = db.query(User).first()
        admin.is_superuser = True
        result = platform_fleet_health(db=db, current_user=admin)

        assert result["summary"]["total_schools"] == 2
        assert result["summary"]["online"] == 1
        assert result["summary"]["security_events_24h"] == 1

        by_code = {r["code"]: r for r in result["schools"]}
        flt = by_code["FLT1"]
        assert flt["online"] is True
        assert flt["last_version"] == "2026.12.1"
        assert flt["security_events_24h"] == 1
        assert flt["active_users"] == 1
        sil = by_code["SIL1"]
        assert sil["online"] is False
        assert sil["offline_for_hours"] is None
        assert sil["last_version"] is None

    def test_school_never_fakes_fields(self, db):
        db.add(School(id="sch-f3", name="No Telemetry", code="NTL1"))
        db.commit()
        admin = User(id="su1", is_superuser=True, full_name="SU", email="su@x.demo", hashed_password="x")
        db.add(admin)
        db.commit()
        result = platform_fleet_health(db=db, current_user=admin)
        row = result["schools"][0]
        for field in ("online", "last_seen", "offline_for_hours", "last_version", "license_status"):
            assert row[field] in (False, None)
