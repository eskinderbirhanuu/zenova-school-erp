"""Tests for Control Center audit logging and license lifecycle endpoints.

Covers:
- License create/activate/suspend/revoke/deactivate are audited.
- GET /licenses/audit returns the audit history (newest first).
- School create/update/delete/school-with-license are audited.
- /health/services reports database, license server, and demo status.
"""
from datetime import datetime, timedelta, timezone

from app.models.audit_log import AuditLog
from conftest import TestingSessionLocal


def _audit_actions():
    db = TestingSessionLocal()
    try:
        return [a.action for a in db.query(AuditLog).order_by(AuditLog.id).all()]
    finally:
        db.close()


def _create_school(client, admin_token):
    r = client.post("/api/v1/customers", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "name": "Audit Test School",
        "email": "admin@audit-test.example.com",
        "domain": "audit-test.example.com",
        "school_code": "ATS-001",
    })
    assert r.status_code == 200, r.text
    return r.json()


def _create_license(client, admin_token, customer_id):
    expires = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/licenses", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "customer_id": customer_id,
        "license_type": "main",
        "expires_at": expires,
    })
    assert r.status_code == 201, r.text
    return r.json()


def test_school_create_is_audited(client, admin_token):
    school = _create_school(client, admin_token)
    assert "school.create" in _audit_actions()
    r = client.get("/api/v1/licenses/audit", headers={"Authorization": f"Bearer {admin_token}"})
    assert r.status_code == 200
    actions = [e["action"] for e in r.json()["events"]]
    assert "school.create" in actions


def test_school_update_and_delete_are_audited(client, admin_token):
    school = _create_school(client, admin_token)
    r = client.put(f"/api/v1/customers/{school['id']}", headers={"Authorization": f"Bearer {admin_token}"}, json={"name": "Renamed School"})
    assert r.status_code == 200
    r = client.delete(f"/api/v1/customers/{school['id']}", headers={"Authorization": f"Bearer {admin_token}"})
    assert r.status_code == 200
    actions = _audit_actions()
    assert "school.update" in actions
    assert "school.delete" in actions


def test_delete_school_with_licenses_blocked(client, admin_token):
    school = _create_school(client, admin_token)
    _create_license(client, admin_token, school["id"])
    r = client.delete(f"/api/v1/customers/{school['id']}", headers={"Authorization": f"Bearer {admin_token}"})
    assert r.status_code == 409
    assert "school.delete" not in _audit_actions()


def test_license_lifecycle_is_audited(client, admin_token):
    school = _create_school(client, admin_token)
    lic = _create_license(client, admin_token, school["id"])
    auth = {"Authorization": f"Bearer {admin_token}"}

    assert client.post(f"/api/v1/licenses/{lic['id']}/activate", headers=auth).status_code == 200
    assert client.post(f"/api/v1/licenses/{lic['id']}/suspend", headers=auth).status_code == 200
    assert client.post(f"/api/v1/licenses/{lic['id']}/revoke", headers=auth).status_code == 200

    actions = _audit_actions()
    assert "license.create" in actions
    assert "license.activate" in actions
    assert "license.suspend" in actions
    assert "license.revoke" in actions

    # Failed propagation to the license server is noted in the audit detail
    db = TestingSessionLocal()
    try:
        revoke_rows = [a for a in db.query(AuditLog).filter(AuditLog.action == "license.revoke").all()]
        assert revoke_rows, "revoke audit row missing"
        assert "propagation FAILED" in revoke_rows[0].detail
    finally:
        db.close()

    # GET /licenses/audit newest-first
    r = client.get("/api/v1/licenses/audit", headers=auth)
    events = r.json()["events"]
    assert events[0]["action"] == "license.revoke"


def test_license_renew_endpoint(client, admin_token):
    school = _create_school(client, admin_token)
    lic = _create_license(client, admin_token, school["id"])
    auth = {"Authorization": f"Bearer {admin_token}"}

    # Set to expired first
    r = client.patch(f"/api/v1/licenses/{lic['id']}", headers=auth,
                     json={"status": "expired"})
    assert r.status_code == 200

    new_expiry = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post(f"/api/v1/licenses/{lic['id']}/renew", headers=auth,
                    json={"expires_at": new_expiry})
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "active"

    actions = _audit_actions()
    assert "license.renew" in actions


def test_license_renew_requires_expires_at(client, admin_token):
    school = _create_school(client, admin_token)
    lic = _create_license(client, admin_token, school["id"])
    r = client.post(f"/api/v1/licenses/{lic['id']}/renew",
                    headers={"Authorization": f"Bearer {admin_token}"}, json={})
    assert r.status_code == 400


def test_health_services_endpoint(client, admin_token):
    r = client.get("/api/v1/health/services",
                   headers={"Authorization": f"Bearer {admin_token}"})
    assert r.status_code == 200
    body = r.json()
    assert body["database"] == "ok"
    # License server unreachable in tests (external HTTP disabled) — must be
    # reported as unreachable, never fabricated as reachable
    assert body["license_server"]["reachable"] is False
    assert "detail" in body["license_server"]
    assert "demo" in body


def test_health_services_requires_auth(client):
    assert client.get("/api/v1/health/services").status_code in (401, 403)


def test_school_with_license_is_audited(client, admin_token):
    expires = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post("/api/v1/customers/school-with-license", headers={"Authorization": f"Bearer {admin_token}"}, json={
        "name": "Atomic School",
        "email": "admin@atomic.example.com",
        "domain": "atomic.example.com",
        "school_code": "ATOMIC-001",
        "license_type": "main",
        "plan": "standard",
        "seats": 100,
        "expires_at": expires,
    })
    assert r.status_code == 200, r.text
    assert "school.create_with_license" in _audit_actions()
    assert "license.issue" in _audit_actions()


def test_audit_requires_auth(client):
    r = client.get("/api/v1/licenses/audit")
    assert r.status_code in (401, 403)
