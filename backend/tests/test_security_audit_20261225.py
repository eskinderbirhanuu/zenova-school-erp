"""Security audit 2026-12-25 — regression tests for confirmed findings.

Each test pins a finding from docs/SECURITY_AUDIT_2026-12-25.md. They use a real
SQLite database (not mocks) so the authorisation decision is exercised end to end.
"""
import os
from datetime import date

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.core.security import get_password_hash, verify_password
from app.models.school import School
from app.models.user import User
from app.models.password_recovery import PasswordResetRequest
from app.services import password_recovery_service as prs

OLD_PASSWORD = "OldPass!2026"
NEW_PASSWORD = "NewPass!2026"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(School(id="sch-a", name="School A", code="SA1"))
    session.flush()
    session.add(User(
        id="u-victim", school_id="sch-a", full_name="Victim Admin",
        email="victim@school-a.demo", employee_id="ADMIN-A1",
        hashed_password=get_password_hash(OLD_PASSWORD), is_active=True,
    ))
    session.add(User(
        id="u-approver", school_id="sch-a", full_name="Approver",
        email="approver@school-a.demo", employee_id="APP-A1",
        hashed_password=get_password_hash(OLD_PASSWORD), is_active=True,
    ))
    session.commit()
    yield session
    session.close()
    engine.dispose()


def _victim_password_is(db, password: str) -> bool:
    user = db.query(User).filter(User.id == "u-victim").first()
    return verify_password(password, user.hashed_password)


class TestPendingRecoveryCannotSetPassword:
    """F-01 (critical): public initiate returns request_id; apply accepted 'pending'."""

    def test_pending_request_cannot_reset_password(self, db):
        result = prs.initiate_recovery_request(db, identifier="victim@school-a.demo")
        request_id = result["request_id"]
        assert request_id, "initiate must create a request for a known account"

        with pytest.raises(ValueError):
            prs.apply_recovery_password(db, request_id, NEW_PASSWORD, NEW_PASSWORD)

        assert _victim_password_is(db, OLD_PASSWORD)
        assert not _victim_password_is(db, NEW_PASSWORD)

    def test_approved_request_can_reset_password_once(self, db):
        request_id = prs.initiate_recovery_request(db, identifier="victim@school-a.demo")["request_id"]
        req = db.query(PasswordResetRequest).filter(PasswordResetRequest.id == request_id).first()
        req.status = "approved"
        req.approved_by = "u-approver"
        db.commit()

        out = prs.apply_recovery_password(db, request_id, NEW_PASSWORD, NEW_PASSWORD)
        assert out["success"] is True
        assert _victim_password_is(db, NEW_PASSWORD)

        # Single use: the same request id must not work a second time.
        with pytest.raises(ValueError):
            prs.apply_recovery_password(db, request_id, "Another!2026x", "Another!2026x")
        assert _victim_password_is(db, NEW_PASSWORD)
