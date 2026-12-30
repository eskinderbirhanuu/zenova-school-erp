"""Printing queue and Operations incidents — real tables, team gates."""
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.models.customer import Customer
from app.models.operations import Incident, PrintJob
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
def school(db_session):
    customer = Customer(
        name="LR-TEST Print School",
        school_code="LR-TEST-PRN-1",
        domain="lr-test-prn-1.zenova.test",
        email="lr-test-prn@zenova.test",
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


def test_print_queue_lifecycle_and_reprint(db_session, school, client_for):
    printing = _staff(db_session, "printing@zenova.app", "printing")
    client = client_for(printing)

    created = client.post("/api/v1/team/printing/jobs", json={
        "item": "Student ID cards", "quantity": 120, "customer_id": school.id,
    })
    assert created.status_code == 201, created.text
    job = created.json()
    assert job["status"] == "queued"
    assert job["school"] == "LR-TEST Print School"

    started = client.patch(f"/api/v1/team/printing/jobs/{job['id']}", json={"status": "printing"})
    assert started.status_code == 200 and started.json()["status"] == "printing"
    done = client.patch(f"/api/v1/team/printing/jobs/{job['id']}", json={"status": "done"})
    assert done.json()["status"] == "done"

    reprint = client.post(f"/api/v1/team/printing/jobs/{job['id']}/reprint")
    assert reprint.status_code == 201
    assert reprint.json()["reprint_of"] == job["id"]

    summary = client.get("/api/v1/team/printing/summary").json()
    assert len(summary["queue"]) == 1
    assert len(summary["done"]) == 1
    assert db_session.query(PrintJob).count() == 2


def test_print_batch_manifest_lists_queued_jobs(db_session, school, client_for):
    printing = _staff(db_session, "printing2@zenova.app", "printing")
    client = client_for(printing)
    client.post("/api/v1/team/printing/jobs", json={"item": "Certificates", "quantity": 5})
    res = client.get("/api/v1/team/printing/jobs/batch")
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
    assert "Certificates" in res.text


def test_print_job_validation(db_session, client_for):
    printing = _staff(db_session, "printing3@zenova.app", "printing")
    client = client_for(printing)
    assert client.post("/api/v1/team/printing/jobs", json={"item": " ", "quantity": 1}).status_code == 422
    assert client.post("/api/v1/team/printing/jobs", json={"item": "x", "quantity": 0}).status_code == 422


def test_incident_lifecycle(db_session, school, client_for):
    ops = _staff(db_session, "ops@zenova.app", "operations")
    client = client_for(ops)

    created = client.post("/api/v1/team/operations/incidents", json={
        "title": "Heartbeat missing for 2h", "severity": "high", "customer_id": school.id,
    })
    assert created.status_code == 201, created.text
    incident = created.json()
    assert incident["status"] == "open"

    investigating = client.patch(f"/api/v1/team/operations/incidents/{incident['id']}", json={
        "status": "investigating", "notes": "looking at the tunnel",
    })
    assert investigating.status_code == 200
    assert investigating.json()["status"] == "investigating"

    resolved = client.patch(f"/api/v1/team/operations/incidents/{incident['id']}", json={"status": "resolved"})
    assert resolved.json()["status"] == "resolved"
    assert resolved.json()["resolved_at"]

    summary = client.get("/api/v1/team/operations/summary").json()
    assert len(summary["incidents"]) == 1
    assert summary["open_incidents"] == []
    assert db_session.query(Incident).count() == 1


def test_incident_validation(db_session, client_for):
    ops = _staff(db_session, "ops2@zenova.app", "operations")
    client = client_for(ops)
    assert client.post("/api/v1/team/operations/incidents", json={"title": " ", "severity": "low"}).status_code == 422
    assert client.post("/api/v1/team/operations/incidents", json={"title": "x", "severity": "catastrophic"}).status_code == 422


@pytest.mark.parametrize("path", ["/api/v1/team/printing/jobs", "/api/v1/team/operations/incidents"])
@pytest.mark.parametrize("team", ["finance", "support", "sales", "developer"])
def test_other_teams_cannot_reach_printing_or_operations(db_session, client_for, team, path):
    user = _staff(db_session, f"{team}-po@zenova.app", team)
    client = client_for(user)
    assert client.get(path).status_code == 403
