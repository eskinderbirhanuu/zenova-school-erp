"""Licence-key reveal: team gate, password confirmation, audit, encrypted copy.

Phase 2 of the licence-remote work: after a key is issued it stays in the
Control Center, masked on every read path, revealable again by the right team
with a password confirmation, and copyable. These tests pin the gate.
"""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.models.audit_log import AuditLog
from app.models.license import License, LicenseStatus, LicenseType
from app.models.staff import StaffUser
from app.services import admin_auth

RAW_KEY = "ZNV-M-7AKXbQ92mQp1hZt4Lw2vC8nJ5rT6sY3dK0fG9aHx-1A2B3C4D"
PASSWORD = "Team-Passw0rd!2026"


def _staff(db, email, team):
    user = StaffUser(
        email=email,
        role="super_admin",
        team=team,
        password_hash=admin_auth.hash_password(PASSWORD),
        must_change_password=False,
        totp_enabled=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture
def licence(db_session):
    from app.models.customer import Customer

    customer = Customer(
        name="LR-TEST Reveal School",
        school_code="LR-TEST-REV-1",
        domain="lr-test-rev-1.zenova.test",
        email="lr-test-rev@zenova.test",
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)

    lic = License(
        customer_id=customer.id,
        license_key=RAW_KEY,
        license_type=LicenseType.MAIN,
        status=LicenseStatus.ACTIVE,
        plan="standard",
        seats=100,
        expires_at=datetime.now(timezone.utc) + timedelta(days=365),
    )
    db_session.add(lic)
    db_session.commit()
    db_session.refresh(lic)
    return lic


@pytest.fixture
def client_for(db_session):
    from app.api.v1.endpoints import licenses as licenses_module
    from app.database import get_db
    from app.main import app

    saved = dict(app.dependency_overrides)

    def _make(user):
        app.dependency_overrides[licenses_module.verify_token] = lambda: {
            "sub": "admin", "email": user.email, "uid": user.id,
        }
        app.dependency_overrides[get_db] = lambda: db_session
        return TestClient(app)

    yield _make
    app.dependency_overrides.clear()
    app.dependency_overrides.update(saved)


def _audit_actions(db):
    return [row.action for row in db.query(AuditLog).all()]


def test_owner_reveals_the_key_with_password_and_is_audited(db_session, licence, client_for):
    owner = _staff(db_session, "owner@zenova.app", None)
    client = client_for(owner)

    res = client.post(
        f"/api/v1/licenses/{licence.id}/reveal", json={"password": PASSWORD}
    )
    assert res.status_code == 200
    assert res.json()["license_key"] == RAW_KEY
    assert "license.key.reveal" in _audit_actions(db_session)


@pytest.mark.parametrize("team", ["support", "sales"])
def test_support_and_sales_may_reveal(db_session, licence, client_for, team):
    user = _staff(db_session, f"{team}@zenova.app", team)
    client = client_for(user)

    res = client.post(
        f"/api/v1/licenses/{licence.id}/reveal", json={"password": PASSWORD}
    )
    assert res.status_code == 200
    assert res.json()["license_key"] == RAW_KEY


@pytest.mark.parametrize("team", ["finance", "developer", "operations", "printing"])
def test_finance_and_other_teams_cannot_reveal(db_session, licence, client_for, team):
    user = _staff(db_session, f"{team}@zenova.app", team)
    client = client_for(user)

    res = client.post(
        f"/api/v1/licenses/{licence.id}/reveal", json={"password": PASSWORD}
    )
    assert res.status_code == 403
    assert RAW_KEY not in res.text
    assert "license.key.reveal_denied" in _audit_actions(db_session)


def test_wrong_password_is_refused_and_audited(db_session, licence, client_for):
    owner = _staff(db_session, "owner2@zenova.app", None)
    client = client_for(owner)

    res = client.post(
        f"/api/v1/licenses/{licence.id}/reveal", json={"password": "not-the-password"}
    )
    assert res.status_code == 401
    assert RAW_KEY not in res.text
    assert "license.key.reveal_denied" in _audit_actions(db_session)


def test_key_is_also_stored_encrypted(db_session, licence):
    from app.services.secret_box import decrypt_secret

    row = db_session.query(License).filter(License.id == licence.id).one()
    assert row.license_key_encrypted
    assert row.license_key_encrypted != RAW_KEY
    assert RAW_KEY not in row.license_key_encrypted
    assert decrypt_secret(row.license_key_encrypted) == RAW_KEY


def test_unknown_licence_is_404(db_session, licence, client_for):
    owner = _staff(db_session, "owner3@zenova.app", None)
    client = client_for(owner)
    res = client.post("/api/v1/licenses/999999/reveal", json={"password": PASSWORD})
    assert res.status_code == 404


def test_reissue_rotates_the_key_and_revokes_the_old_one(db_session, licence, client_for):
    from app.models.audit_log import AuditLog

    owner = _staff(db_session, "owner4@zenova.app", None)
    client = client_for(owner)

    res = client.post(f"/api/v1/licenses/{licence.id}/reissue")
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["license_key"] != RAW_KEY
    assert body["customer_id"] == licence.customer_id
    assert body["status"] == "active"

    old = db_session.query(License).filter(License.id == licence.id).one()
    assert old.status == LicenseStatus.REVOKED
    assert old.is_active is False
    assert old.revoked_at is not None

    actions = [row.action for row in db_session.query(AuditLog).all()]
    assert "license.reissue" in actions


def test_reissued_key_is_also_stored_encrypted(db_session, licence, client_for):
    from app.services.secret_box import decrypt_secret

    owner = _staff(db_session, "owner5@zenova.app", None)
    client = client_for(owner)
    new_id = client.post(f"/api/v1/licenses/{licence.id}/reissue").json()["id"]
    row = db_session.query(License).filter(License.id == new_id).one()
    assert row.license_key_encrypted
    assert decrypt_secret(row.license_key_encrypted) == row.license_key
