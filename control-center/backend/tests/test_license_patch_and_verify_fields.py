"""Regression tests for the two-machine test gaps.

1. PATCH /api/v1/licenses/{id} must propagate seats/plan to the licence server.
2. validate-public must return school_code/school_name so the school installer
   creates its school row with the display name, not just the code.
"""
from datetime import datetime, timedelta, timezone

from app.models.audit_log import AuditLog
from app.api.v1.endpoints import licenses as licenses_ep


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _create_school(client, token, suffix="PATCH1"):
    r = client.post(
        "/api/v1/customers",
        headers=_auth(token),
        json={
            "name": "Propagation Test School",
            "domain": f"prop-{suffix.lower()}.zenova.et",
            "email": f"prop-{suffix.lower()}@zenova.et",
            "school_code": suffix,
        },
    )
    assert r.status_code == 200, r.text
    return r.json()


def _create_license(client, token, customer_id):
    future = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post(
        "/api/v1/licenses",
        headers=_auth(token),
        json={
            "customer_id": customer_id,
            "license_type": "main",
            "plan": "standard",
            "seats": 100,
            "expires_at": future,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_patch_seats_and_plan_propagate_to_license_server(client, admin_token):
    school = _create_school(client, admin_token, "PATCHA")
    lic = _create_license(client, admin_token, school["id"])

    r = client.patch(
        f"/api/v1/licenses/{lic['id']}",
        headers=_auth(admin_token),
        json={"seats": 77, "plan": "premium"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["seats"] == 77
    assert r.json()["plan"] == "premium"

    mocked = licenses_ep.update_license_on_server
    mocked.assert_awaited_once()
    args, kwargs = mocked.await_args
    assert args[0] == lic["license_key"]
    assert kwargs["max_users"] == 77
    assert kwargs["plan"] == "premium"


def test_patch_status_only_does_not_call_terms_propagation(client, admin_token):
    school = _create_school(client, admin_token, "PATCHB")
    lic = _create_license(client, admin_token, school["id"])

    r = client.patch(
        f"/api/v1/licenses/{lic['id']}",
        headers=_auth(admin_token),
        json={"notes": "operator note"},
    )
    assert r.status_code == 200, r.text
    assert not licenses_ep.update_license_on_server.await_count


def test_patch_propagation_failure_is_recorded_in_audit(client, admin_token, db_session, monkeypatch):
    from unittest.mock import AsyncMock

    monkeypatch.setattr(licenses_ep, "update_license_on_server", AsyncMock(return_value=None))
    school = _create_school(client, admin_token, "PATCHC")
    lic = _create_license(client, admin_token, school["id"])
    r = client.patch(
        f"/api/v1/licenses/{lic['id']}",
        headers=_auth(admin_token),
        json={"seats": 55},
    )
    assert r.status_code == 200

    rows = db_session.query(AuditLog).filter(AuditLog.action == "license.update").all()
    assert rows, "license.update audit row missing"
    assert "propagation FAILED" in rows[-1].detail


def test_validate_public_returns_school_code_and_name(client, admin_token):
    school = _create_school(client, admin_token, "PATCHD")
    future = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    r = client.post(
        "/api/v1/licenses/generate-key",
        headers=_auth(admin_token),
        json={
            "customer_id": school["id"],
            "license_type": "main",
            "plan": "standard",
            "seats": 120,
            "expires_at": future,
        },
    )
    assert r.status_code == 201, r.text
    key = r.json()["license_key"]

    r = client.post(
        "/api/v1/licenses/validate-public",
        json={"license_key": key, "school_id": "PATCHD", "domain": school["domain"]},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["valid"] is True
    assert body["school_code"] == "PATCHD"
    assert body["school_name"] == "Propagation Test School"
