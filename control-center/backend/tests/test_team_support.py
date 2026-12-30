"""Support team portal — real tickets, assignment and notes."""
import pytest
from fastapi.testclient import TestClient

from app.models.staff import StaffUser
from app.models.support import Ticket, TicketNote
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


def test_support_ticket_lifecycle(db_session, client_for):
    support = _staff(db_session, "support@zenova.app", "support")
    client = client_for(support)

    created = client.post("/api/v1/team/support/tickets", json={
        "subject": "School cannot activate licence", "body": "Says cannot verify",
        "priority": "high",
    })
    assert created.status_code == 201, created.text
    ticket = created.json()
    assert ticket["status"] == "open" and ticket["priority"] == "high"

    updated = client.patch(f"/api/v1/team/support/tickets/{ticket['id']}", json={
        "status": "in_progress", "assigned_to": "support@zenova.app",
    })
    assert updated.status_code == 200
    assert updated.json()["status"] == "in_progress"
    assert updated.json()["assigned_to"] == "support@zenova.app"

    noted = client.post(f"/api/v1/team/support/tickets/{ticket['id']}/notes", json={
        "body": "Called the school; waiting for the key",
    })
    assert noted.status_code == 201
    assert len(noted.json()["notes"]) == 1

    summary = client.get("/api/v1/team/support/summary").json()
    assert len(summary["tickets"]) == 1
    assert len(summary["open_tickets"]) == 1
    assert db_session.query(Ticket).count() == 1
    assert db_session.query(TicketNote).count() == 1


def test_ticket_requires_subject_and_known_priority(db_session, client_for):
    support = _staff(db_session, "support2@zenova.app", "support")
    client = client_for(support)
    assert client.post("/api/v1/team/support/tickets", json={"subject": "  "}).status_code == 422
    assert client.post("/api/v1/team/support/tickets", json={
        "subject": "x", "priority": "urgent",
    }).status_code == 422


@pytest.mark.parametrize("team", ["finance", "developer", "sales", "operations", "printing"])
def test_other_teams_cannot_reach_support_tickets(db_session, client_for, team):
    user = _staff(db_session, f"{team}-sup@zenova.app", team)
    client = client_for(user)
    assert client.get("/api/v1/team/support/tickets").status_code == 403
    assert client.post("/api/v1/team/support/tickets", json={"subject": "x"}).status_code == 403
