"""Developer team — read-only health view (versions, degraded schools)."""
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.models.customer import Customer
from app.models.heartbeat import Heartbeat
from app.models.license import License, LicenseStatus, LicenseType
from app.models.staff import StaffUser
from app.services import admin_auth

PASSWORD = "Team-Passw0rd!2026"


def _staff(db, email, team):
    user = StaffUser(
        email=email, role="super_admin", team=team,
        password_hash=admin_auth.hash_password(PASSWORD),
        must_change_password=False, totp_enabled=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def client_for(db_session):
    from app.api.v1.endpoints import teams as teams_module
    from app.database import get_db
    from app.main import app

    saved = dict(app.dependency_overrides)

    def _make(user):
        app.dependency_overrides[teams_module.verify_token] = lambda: {
            "sub": "admin", "email": user.email, "uid": user.id,
        }
        app.dependency_overrides[get_db] = lambda: db_session
        return TestClient(app)

    yield _make
    app.dependency_overrides.clear()
    app.dependency_overrides.update(saved)


def test_developer_sees_versions_and_degraded_schools(db_session, client_for):
    school = Customer(
        name="LR-TEST Dev School", school_code="LR-TEST-DEV-1",
        domain="lr-test-dev-1.zenova.test", email="lr-test-dev@zenova.test", is_active=True,
    )
    db_session.add(school)
    db_session.commit()
    db_session.refresh(school)
    db_session.add(Heartbeat(
        customer_id=school.id, version="2.4.1", uptime=100.0, cpu_percent=5.0,
        memory_percent=20.0, disk_percent=50.0, db_status="ok", redis_status="down",
    ))
    db_session.add(License(
        customer_id=school.id, license_key="ZNV-DEV-SECRET-0001", license_type=LicenseType.MAIN,
        status=LicenseStatus.ACTIVE, plan="standard", seats=10,
        expires_at=datetime.utcnow() + timedelta(days=30),
    ))
    db_session.commit()

    dev = _staff(db_session, "developer@zenova.app", "developer")
    client = client_for(dev)
    body = client.get("/api/v1/team/developer/summary").json()

    assert body["read_only"] is True
    assert body["versions"].get("2.4.1") == 1
    assert len(body["degraded"]) == 1
    assert body["degraded"][0]["redis_status"] == "down"
    assert "ZNV-DEV-SECRET-0001" not in str(body)


@pytest.mark.parametrize("team", ["finance", "support", "sales", "operations", "printing"])
def test_other_teams_cannot_read_developer_summary(db_session, client_for, team):
    user = _staff(db_session, f"{team}-dev@zenova.app", team)
    client = client_for(user)
    assert client.get("/api/v1/team/developer/summary").status_code == 403
