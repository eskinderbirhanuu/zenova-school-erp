"""Sales team portal — leads, pipeline and licence requests with approval."""
import pytest
from fastapi.testclient import TestClient

from app.models.sales import Lead, LicenceRequest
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
        app.overrides = None
        app.dependency_overrides[teams_module.verify_token] = lambda: {
            "sub": "admin", "email": user.email, "uid": user.id,
        }
        app.dependency_overrides[get_db] = lambda: db_session
        return TestClient(app)

    yield _make
    app.dependency_overrides.clear()
    app.dependency_overrides.update(saved)


def test_sales_creates_lead_moves_it_and_requests_a_licence(db_session, client_for):
    sales = _staff(db_session, "sales@zenova.app", "sales")
    client = client_for(sales)

    created = client.post("/api/v1/team/sales/leads", json={
        "school_name": "LR-TEST Sales Academy", "contact_email": "sales-lead@zenova.test",
    })
    assert created.status_code == 201, created.text
    lead = created.json()
    assert lead["stage"] == "lead"

    moved = client.patch(f"/api/v1/team/sales/leads/{lead['id']}", json={"stage": "trial"})
    assert moved.status_code == 200
    assert moved.json()["stage"] == "trial"

    req = client.post(f"/api/v1/team/sales/leads/{lead['id']}/licence-requests", json={
        "plan": "standard", "seats": 200, "months": 12,
    })
    assert req.status_code == 201
    assert req.json()["status"] == "pending"

    summary = client.get("/api/v1/team/sales/summary").json()
    assert len(summary["pipeline"]["trial"]) == 1
    assert len(summary["licence_requests"]) == 1
    assert db_session.query(Lead).count() == 1
    assert db_session.query(LicenceRequest).count() == 1


def test_sales_cannot_approve_its_own_request(db_session, client_for):
    sales = _staff(db_session, "sales2@zenova.app", "sales")
    client = client_for(sales)
    lead = client.post("/api/v1/team/sales/leads", json={"school_name": "LR-TEST X"}).json()
    req = client.post(f"/api/v1/team/sales/leads/{lead['id']}/licence-requests", json={}).json()
    assert client.patch(f"/api/v1/team/sales/licence-requests/{req['id']}", json={"approve": True}).status_code == 403


def test_owner_and_finance_can_approve_once(db_session, client_for):
    sales = _staff(db_session, "sales3@zenova.app", "sales")
    client = client_for(sales)
    lead = client.post("/api/v1/team/sales/leads", json={"school_name": "LR-TEST Y"}).json()
    req = client.post(f"/api/v1/team/sales/leads/{lead['id']}/licence-requests", json={}).json()

    finance = _staff(db_session, "finance-approve@zenova.app", "finance")
    fin_client = client_for(finance)
    ok = fin_client.patch(f"/api/v1/team/sales/licence-requests/{req['id']}", json={"approve": True, "note": "ok"})
    assert ok.status_code == 200
    assert ok.json()["status"] == "approved"
    assert ok.json()["decided_by"] == "finance-approve@zenova.app"

    again = fin_client.patch(f"/api/v1/team/sales/licence-requests/{req['id']}", json={"approve": False})
    assert again.status_code == 409


@pytest.mark.parametrize("team", ["developer", "support", "operations", "printing"])
def test_other_teams_cannot_reach_sales_leads(db_session, client_for, team):
    user = _staff(db_session, f"{team}-sales@zenova.app", team)
    client = client_for(user)
    assert client.get("/api/v1/team/sales/leads").status_code == 403
    assert client.post("/api/v1/team/sales/leads", json={"school_name": "x"}).status_code == 403
