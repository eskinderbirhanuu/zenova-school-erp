"""Finance team portal — real invoices and payments (not the licence ledger).

The portal used to show the licence ledger because no invoice table existed.
These tests pin the real tables, the team gate, and that Finance never sees a
licence key.
"""
from datetime import date, datetime, timezone, timedelta

import pytest
from fastapi.testclient import TestClient

from app.models.customer import Customer
from app.models.finance import Invoice, Payment
from app.models.license import License, LicenseStatus, LicenseType
from app.models.staff import StaffUser
from app.services import admin_auth

PASSWORD = "Team-Passw0rd!2026"
RAW_KEY = "ZNV-M-7AKXbQ92mQp1hZt4Lw2vC8nJ5rT6sY3dK0fG9aHx-1A2B3C4D"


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
def school(db_session):
    customer = Customer(
        name="LR-TEST Finance School",
        school_code="LR-TEST-FIN-1",
        domain="lr-test-fin-1.zenova.test",
        email="lr-test-fin@zenova.test",
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    return customer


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


def test_finance_creates_invoice_records_payment_and_reports_revenue(db_session, school, client_for):
    finance = _staff(db_session, "finance@zenova.app", "finance")
    client = client_for(finance)

    res = client.post("/api/v1/team/finance/invoices", json={
        "customer_id": school.id, "amount": 1000, "due_at": str(date.today() + timedelta(days=10)),
    })
    assert res.status_code == 201, res.text
    invoice = res.json()
    assert invoice["number"].startswith("INV-")
    assert invoice["status"] == "open"

    res = client.post(f"/api/v1/team/finance/invoices/{invoice['id']}/payments", json={
        "amount": 400, "method": "bank", "reference": "TRX-1",
    })
    assert res.status_code == 201, res.text
    assert res.json()["status"] == "partial"

    res = client.post(f"/api/v1/team/finance/invoices/{invoice['id']}/payments", json={"amount": 600})
    assert res.json()["status"] == "paid"

    summary = client.get("/api/v1/team/finance/summary").json()
    assert summary["revenue"]["billed"] == 1000.0
    assert summary["revenue"]["collected"] == 1000.0
    assert summary["revenue"]["outstanding"] == 0.0
    assert set(summary["renewals"]) == {"30", "60", "90"}
    assert db_session.query(Payment).count() == 2


def test_overdue_invoice_is_listed(db_session, school, client_for):
    finance = _staff(db_session, "finance2@zenova.app", "finance")
    client = client_for(finance)
    past = date.today() - timedelta(days=3)
    client.post("/api/v1/team/finance/invoices", json={
        "customer_id": school.id, "amount": 500, "due_at": str(past),
    })
    summary = client.get("/api/v1/team/finance/summary").json()
    assert len(summary["overdue"]) == 1


def test_csv_export_lists_the_invoice(db_session, school, client_for):
    finance = _staff(db_session, "finance3@zenova.app", "finance")
    client = client_for(finance)
    client.post("/api/v1/team/finance/invoices", json={
        "customer_id": school.id, "amount": 250, "due_at": str(date.today()),
    })
    res = client.get("/api/v1/team/finance/invoices/export")
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
    assert "LR-TEST Finance School" in res.text


@pytest.mark.parametrize("team", ["developer", "support", "sales", "operations", "printing"])
def test_other_teams_cannot_reach_finance_invoices(db_session, school, client_for, team):
    user = _staff(db_session, f"{team}-fin@zenova.app", team)
    client = client_for(user)
    assert client.get("/api/v1/team/finance/invoices").status_code == 403
    assert client.post("/api/v1/team/finance/invoices", json={
        "customer_id": school.id, "amount": 10, "due_at": str(date.today()),
    }).status_code == 403


def test_finance_never_sees_a_licence_key(db_session, school, client_for):
    db_session.add(License(
        customer_id=school.id, license_key=RAW_KEY, license_type=LicenseType.MAIN,
        status=LicenseStatus.ACTIVE, plan="standard", seats=50,
        expires_at=datetime.now(timezone.utc) + timedelta(days=20),
    ))
    db_session.commit()
    finance = _staff(db_session, "finance4@zenova.app", "finance")
    client = client_for(finance)

    for path in ("/api/v1/team/finance/summary", "/api/v1/team/finance/invoices"):
        assert RAW_KEY not in client.get(path).text
