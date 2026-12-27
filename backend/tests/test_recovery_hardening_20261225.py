"""Security audit 2026-12-25 — recovery hardening (A-05, A-06, A-08).

Owner-approved fixes. Real SQLite (in-memory) so the authorisation and single-use
checks run against real rows.
"""
import os
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.core.security import get_password_hash
from app.models.school import School
from app.models.role import Role
from app.models.user import User
from app.models.password_recovery import PasswordAudit
from app.services import password_recovery_service as prs

OLD = "OldPass!2026"
NEW = "NewPass!2026"
NEW2 = "Another!2027"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    s.add_all([School(id="sch-a", name="A", code="SA1"), School(id="sch-b", name="B", code="SB1")])
    s.flush()
    roles = {}
    for sid in ("sch-a", "sch-b"):
        for name in ("ADMIN", "TEACHER"):
            r = Role(school_id=sid, name=name)
            s.add(r)
            roles[(sid, name)] = r
    s.flush()

    def user(uid, sid, role, **kw):
        u = User(id=uid, school_id=sid, full_name=uid, email=f"{uid}@t.demo",
                 employee_id=uid.upper(), hashed_password=get_password_hash(OLD),
                 is_active=True, role=roles.get((sid, role)) if role else None, **kw)
        s.add(u)
        return u

    user("admin-a", "sch-a", "ADMIN")
    user("teacher-a", "sch-a", "TEACHER")
    user("teacher-b", "sch-b", "TEACHER")
    user("admin-b", "sch-b", "ADMIN")
    user("root", None, None, is_superuser=True)
    s.commit()
    yield s
    s.close()
    engine.dispose()


def _u(db, uid):
    return db.query(User).filter(User.id == uid).first()


# ─── A-05 emergency token ────────────────────────────────────────────

class TestEmergencyToken:
    def test_generation_is_audit_logged(self, db):
        token, _ = prs.issue_emergency_token(db, "teacher-a", _u(db, "admin-a"), ttl_seconds=600)
        rows = db.query(PasswordAudit).filter(PasswordAudit.action == "emergency_token_generated").all()
        assert len(rows) == 1
        assert rows[0].target_user_id == "teacher-a"
        assert rows[0].initiated_by_user_id == "admin-a"
        assert rows[0].metadata_json["jti"] == prs.parse_emergency_token(token)["jti"]

    def test_ttl_is_capped_at_one_hour(self, db):
        _, expires_at = prs.issue_emergency_token(db, "teacher-a", _u(db, "root"), ttl_seconds=86400)
        assert expires_at <= datetime.now(timezone.utc) + timedelta(seconds=3600 + 5)

    def test_token_is_single_use(self, db):
        token, _ = prs.issue_emergency_token(db, "teacher-a", _u(db, "admin-a"))
        prs.emergency_apply(db, token, NEW, NEW)
        with pytest.raises(ValueError, match="already been used"):
            prs.emergency_apply(db, token, NEW2, NEW2)

    def test_token_bound_to_school(self, db):
        token, _ = prs.issue_emergency_token(db, "teacher-a", _u(db, "admin-a"))
        _u(db, "teacher-a").school_id = "sch-b"  # user moved after minting
        db.commit()
        with pytest.raises(ValueError, match="Invalid or expired"):
            prs.emergency_apply(db, token, NEW, NEW)

    def test_tampered_token_rejected(self, db):
        token, _ = prs.issue_emergency_token(db, "teacher-a", _u(db, "admin-a"))
        parts = token.split(".")
        parts[0] = "teacher-b"  # swap the user id, keep the signature
        with pytest.raises(ValueError, match="Invalid or expired"):
            prs.emergency_apply(db, ".".join(parts), NEW, NEW)

    def test_expired_token_rejected(self, db, monkeypatch):
        class Clock:
            @staticmethod
            def time():
                return 1_000_000.0
        monkeypatch.setattr(prs, "_time", Clock)
        token = prs.generate_emergency_token("teacher-a", ttl_seconds=300, school_id="sch-a")
        monkeypatch.undo()
        assert prs.parse_emergency_token(token) is None

    def test_wrong_part_count_rejected(self):
        assert prs.parse_emergency_token("a.b.c") is None
        assert prs.parse_emergency_token("") is None


# ─── A-06 cross-school scope ─────────────────────────────────────────

class TestCrossSchoolScope:
    def test_admin_cannot_temp_reset_other_school(self, db):
        with pytest.raises(PermissionError, match="another school"):
            prs.admin_generate_temp_password(db, "teacher-b", _u(db, "admin-a"))

    def test_admin_can_temp_reset_own_school(self, db):
        result = prs.admin_generate_temp_password(db, "teacher-a", _u(db, "admin-a"))
        assert result["temp_password"]

    def test_admin_cannot_approve_other_school(self, db):
        req = prs.initiate_recovery_request(db, identifier="teacher-b@t.demo")
        with pytest.raises(PermissionError, match="another school"):
            prs.approve_recovery_request(db, req["request_id"], _u(db, "admin-a"), approved=True)

    def test_superuser_crosses_schools(self, db):
        # SUPER_ADMIN may reset SCHOOL_OWNER by hierarchy; the school check must not block it.
        owner_role = Role(school_id="sch-b", name="SCHOOL_OWNER")
        db.add(owner_role)
        db.flush()
        db.add(User(id="owner-b", school_id="sch-b", full_name="Owner B", email="ob@t.demo",
                    employee_id="OWN-B", hashed_password=get_password_hash(OLD), is_active=True,
                    role=owner_role))
        db.commit()
        result = prs.admin_generate_temp_password(db, "owner-b", _u(db, "root"))
        assert result["temp_password"]

    def test_school_owner_is_not_blocked_by_school_check_for_own_school(self, db):
        # Sanity: the same school check passes for an approver of the same school.
        assert prs.actor_can_access_school(_u(db, "admin-a"), "sch-a") is True
        assert prs.actor_can_access_school(_u(db, "admin-a"), "sch-b") is False

    def test_audit_list_scoped_to_actor_school(self, db):
        prs.admin_generate_temp_password(db, "teacher-a", _u(db, "admin-a"))
        prs.admin_generate_temp_password(db, "teacher-b", _u(db, "admin-b"))
        seen = prs.list_audit_log(db, actor=_u(db, "admin-a"))
        assert seen["total"] >= 1
        assert all(e["target_user_id"] == "teacher-a" for e in seen["entries"])

    def test_audit_list_platform_sees_all(self, db):
        prs.admin_generate_temp_password(db, "teacher-a", _u(db, "admin-a"))
        prs.admin_generate_temp_password(db, "teacher-b", _u(db, "admin-b"))
        seen = prs.list_audit_log(db, actor=_u(db, "root"))
        targets = {e["target_user_id"] for e in seen["entries"]}
        assert {"teacher-a", "teacher-b"} <= targets


# ─── A-08 public recovery endpoints ──────────────────────────────────

class TestPublicRecoveryHardening:
    def test_unknown_and_known_responses_have_same_shape(self, db):
        known = prs.initiate_recovery_request(db, identifier="teacher-a@t.demo")
        unknown = prs.initiate_recovery_request(db, identifier="nobody@t.demo")
        assert set(known) == set(unknown)
        assert known["message"] == unknown["message"]
        assert known["request_id"] and unknown["request_id"]
        assert "target_user_name" not in known and "target_user_name" not in unknown

    def test_unknown_request_id_cannot_be_applied(self, db):
        unknown = prs.initiate_recovery_request(db, identifier="nobody@t.demo")
        with pytest.raises(ValueError):
            prs.apply_recovery_password(db, unknown["request_id"], NEW, NEW)

    def test_public_recovery_routes_are_rate_limited(self):
        from app.main import app
        from app.core.rate_limit import AUTH_RATE_LIMIT
        wanted = {
            "/api/v1/auth/recovery/initiate",
            "/api/v1/auth/recovery/codes/verify",
            "/api/v1/auth/recovery/apply",
            "/api/v1/auth/recovery/emergency/apply",
        }
        found = {}
        # The v1 router nests its sub-routers, so the recovery routes are not
        # directly on app.routes; read the module's own router instead.
        from app.api.v1.endpoints import password_recovery as pr
        for route in pr.router.routes:
            path = getattr(route, "path", "")
            full = path if path.startswith("/api/v1") else "/api/v1" + path
            if full in wanted and "POST" in getattr(route, "methods", set()):
                calls = [d.call for d in route.dependant.dependencies]
                found[full] = AUTH_RATE_LIMIT in calls
        assert set(found) == wanted, found
        assert all(found.values()), found
