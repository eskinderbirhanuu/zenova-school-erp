"""Comprehensive license validation and isolation tests."""
import pytest
from datetime import datetime, timedelta, timezone

from app.models.customer import Customer
from app.models.license import License, LicenseStatus, LicenseType
from unittest.mock import AsyncMock
import asyncio
import httpx

from app.services import license_server_service
from conftest import TestingSessionLocal, generate_mock_license_key


def test_license_expiration_endpoint(client, admin_token, setup_db):
    """Test that expired licenses are rejected via API."""
    auth_headers = {"Authorization": f"Bearer {admin_token}"}
    
    # Create a school
    school_res = client.post(
        "/api/v1/customers",
        headers=auth_headers,
        json={
            "name": "Expired License School",
            "domain": "expired-test.zenova.et",
            "email": "expired@zenova.et",
            "school_code": "EXP-001",
        },
    )
    assert school_res.status_code == 200
    school_id = school_res.json()["id"]
    
    # Create an expired license
    expired_date = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    license_res = client.post(
        "/api/v1/licenses",
        headers=auth_headers,
        json={
            "customer_id": school_id,
            "license_type": "main",
            "plan": "enterprise",
            "seats": 1000,
            "expires_at": expired_date,
            "notes": "Test expired license",
        },
    )
    assert license_res.status_code == 201
    license_key = license_res.json()["license_key"]
    
    # Validate the expired license - should be rejected
    val_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": str(school_id),
            "domain": "expired-test.zenova.et",
        },
    )
    assert val_res.status_code == 200
    assert val_res.json()["valid"] is False
    assert "expired" in val_res.json()["message"].lower()


def test_license_valid_future_date_endpoint(client, admin_token, setup_db):
    """Test that licenses valid in the future are accepted via API."""
    auth_headers = {"Authorization": f"Bearer {admin_token}"}
    
    school_res = client.post(
        "/api/v1/customers",
        headers=auth_headers,
        json={
            "name": "Future License School",
            "domain": "future-test.zenova.et",
            "email": "future@zenova.et",
            "school_code": "FUT-001",
        },
    )
    assert school_res.status_code == 200
    school_id = school_res.json()["id"]
    
    future_date = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    license_res = client.post(
        "/api/v1/licenses",
        headers=auth_headers,
        json={
            "customer_id": school_id,
            "license_type": "main",
            "plan": "enterprise",
            "seats": 1000,
            "expires_at": future_date,
            "notes": "Test future license",
        },
    )
    assert license_res.status_code == 201
    license_key = license_res.json()["license_key"]
    
    activated = client.post(
        f"/api/v1/licenses/{license_res.json()['id']}/activate", headers=auth_headers
    )
    assert activated.status_code == 200

    # Validate the future license - should be valid
    val_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": str(school_id),
            "domain": "future-test.zenova.et",
        },
    )
    assert val_res.status_code == 200
    assert val_res.json()["valid"] is True
    assert val_res.json()["plan"] == "enterprise"
    assert val_res.json()["seats"] == 1000


def test_license_suspended_rejected(client, admin_token, setup_db):
    """Test that suspended licenses are rejected via API."""
    auth_headers = {"Authorization": f"Bearer {admin_token}"}
    
    school_res = client.post(
        "/api/v1/customers",
        headers=auth_headers,
        json={
            "name": "Suspended License School",
            "domain": "suspended-test.zenova.et",
            "email": "suspended@zenova.et",
            "school_code": "SUS-001",
        },
    )
    assert school_res.status_code == 200
    school_id = school_res.json()["id"]
    
    future_date = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    license_res = client.post(
        "/api/v1/licenses",
        headers=auth_headers,
        json={
            "customer_id": school_id,
            "license_type": "main",
            "plan": "enterprise",
            "seats": 1000,
            "expires_at": future_date,
            "notes": "Test suspended license",
        },
    )
    assert license_res.status_code == 201
    license_id = license_res.json()["id"]
    license_key = license_res.json()["license_key"]
    
    # Suspend the license using PATCH
    suspend_res = client.patch(
        f"/api/v1/licenses/{license_id}",
        headers=auth_headers,
        json={"status": "suspended"},
    )
    assert suspend_res.status_code == 200
    
    # Validate the suspended license - should be rejected
    val_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": str(school_id),
            "domain": "suspended-test.zenova.et",
        },
    )
    assert val_res.status_code == 200
    assert val_res.json()["valid"] is False
    assert "suspend" in val_res.json()["message"].lower() or "deactivat" in val_res.json()["message"].lower()


def test_license_revoked_rejected(client, admin_token, setup_db):
    """Test that revoked licenses are rejected via API."""
    auth_headers = {"Authorization": f"Bearer {admin_token}"}
    
    school_res = client.post(
        "/api/v1/customers",
        headers=auth_headers,
        json={
            "name": "Revoked License School",
            "domain": "revoked-test.zenova.et",
            "email": "revoked@zenova.et",
            "school_code": "REV-001",
        },
    )
    assert school_res.status_code == 200
    school_id = school_res.json()["id"]
    
    future_date = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    license_res = client.post(
        "/api/v1/licenses",
        headers=auth_headers,
        json={
            "customer_id": school_id,
            "license_type": "main",
            "plan": "enterprise",
            "seats": 1000,
            "expires_at": future_date,
            "notes": "Test revoked license",
        },
    )
    assert license_res.status_code == 201
    license_id = license_res.json()["id"]
    license_key = license_res.json()["license_key"]
    
    # Revoke the license using PATCH
    revoke_res = client.patch(
        f"/api/v1/licenses/{license_id}",
        headers=auth_headers,
        json={"status": "revoked"},
    )
    assert revoke_res.status_code == 200
    
    # Validate the revoked license - should be rejected
    val_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": str(school_id),
            "domain": "revoked-test.zenova.et",
        },
    )
    assert val_res.status_code == 200
    assert val_res.json()["valid"] is False
    assert "revok" in val_res.json()["message"].lower() or "deactivat" in val_res.json()["message"].lower()


def test_suspended_and_revoked_messages_name_the_actual_state(client, admin_token, setup_db):
    """A suspended licence must not be reported as a plain 'deactivated' (audit F5)."""
    auth_headers = {"Authorization": f"Bearer {admin_token}"}

    school_res = client.post(
        "/api/v1/customers",
        headers=auth_headers,
        json={
            "name": "State Message School",
            "domain": "state-message.zenova.et",
            "email": "state@zenova.et",
            "school_code": "MSG-001",
        },
    )
    assert school_res.status_code == 200
    school_id = school_res.json()["id"]

    future_date = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    license_res = client.post(
        "/api/v1/licenses",
        headers=auth_headers,
        json={
            "customer_id": school_id,
            "license_type": "main",
            "plan": "enterprise",
            "seats": 100,
            "expires_at": future_date,
            "notes": "state message",
        },
    )
    assert license_res.status_code == 201
    license_id = license_res.json()["id"]
    license_key = license_res.json()["license_key"]

    for state in ("suspended", "revoked"):
        assert client.patch(
            f"/api/v1/licenses/{license_id}", headers=auth_headers, json={"status": state}
        ).status_code == 200
        body = client.post(
            "/api/v1/licenses/validate-public",
            json={
                "license_key": license_key,
                "school_id": str(school_id),
                "domain": "state-message.zenova.et",
            },
        ).json()
        assert body["valid"] is False
        assert state in body["message"].lower()
        assert body["status"] == state


def test_license_invalid_format_rejected(client, setup_db):
    """Test that invalid license key formats are rejected."""
    val_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": "NOT-A-VALID-LICENSE-KEY",
            "school_id": "1",
            "domain": "test.zenova.et",
        },
    )
    assert val_res.status_code == 200
    assert val_res.json()["valid"] is False
    assert "format" in val_res.json()["message"].lower()


def test_license_not_found_rejected(client, setup_db):
    """Test that non-existent licenses are rejected."""
    # Use a properly formatted v2 license key that doesn't exist
    valid_format_key = "ZNV-M-" + "A" * 43 + "-ABCDEF00"
    val_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": valid_format_key,
            "school_id": "1",
            "domain": "test.zenova.et",
        },
    )
    assert val_res.status_code == 200
    assert val_res.json()["valid"] is False
    # Should be either "not found" or "License key not found"
    message = val_res.json()["message"].lower()
    assert "not found" in message or "license" in message


def test_multi_school_license_isolation(client, admin_token, setup_db):
    """Test that licenses cannot be used by different schools."""
    auth_headers = {"Authorization": f"Bearer {admin_token}"}
    
    # Create two schools
    school1_res = client.post(
        "/api/v1/customers",
        headers=auth_headers,
        json={
            "name": "School 1",
            "domain": "school1-isolation.zenova.et",
            "email": "school1@zenova.et",
            "school_code": "ISO-001",
        },
    )
    school1_id = school1_res.json()["id"]
    
    school2_res = client.post(
        "/api/v1/customers",
        headers=auth_headers,
        json={
            "name": "School 2",
            "domain": "school2-isolation.zenova.et",
            "email": "school2@zenova.et",
            "school_code": "ISO-002",
        },
    )
    school2_id = school2_res.json()["id"]
    
    # Create a license for school 1
    future_date = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    license_res = client.post(
        "/api/v1/licenses",
        headers=auth_headers,
        json={
            "customer_id": school1_id,
            "license_type": "main",
            "plan": "enterprise",
            "seats": 1000,
            "expires_at": future_date,
            "notes": "School 1 license",
        },
    )
    license_key = license_res.json()["license_key"]
    
    activated = client.post(
        f"/api/v1/licenses/{license_res.json()['id']}/activate", headers=auth_headers
    )
    assert activated.status_code == 200

    # Try to validate with school 1 - should work
    val_res1 = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": str(school1_id),
            "domain": "school1-isolation.zenova.et",
        },
    )
    assert val_res1.status_code == 200
    assert val_res1.json()["valid"] is True
    
    # Try to validate with school 2 - should fail (different school)
    val_res2 = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": str(school2_id),
            "domain": "school2-isolation.zenova.et",
        },
    )
    assert val_res2.status_code == 200
    assert val_res2.json()["valid"] is False
    assert "does not belong" in val_res2.json()["message"].lower() or "not" in val_res2.json()["message"].lower()


@pytest.fixture
def local_license():
    with TestingSessionLocal() as db:
        customer = Customer(name="Authority Test", domain="authority.example", email="test@example.com", school_code="AUTH-001")
        db.add(customer)
        db.flush()
        lic = License(customer_id=customer.id, license_key=generate_mock_license_key(), status=LicenseStatus.ACTIVE, expires_at=datetime.now(timezone.utc) + timedelta(days=30))
        db.add(lic)
        db.commit()
        return lic.id, customer.id, lic.license_key


@pytest.mark.parametrize("state", ["pending", "suspended", "revoked", "expired", "past_date", "inactive", "school_inactive", "wrong_school", "missing"])
def test_local_rejection_precedes_authority(client, monkeypatch, local_license, state):
    license_id, customer_id, key = local_license
    with TestingSessionLocal() as db:
        lic = db.get(License, license_id)
        if state in LicenseStatus._value2member_map_:
            lic.status = LicenseStatus(state)
        elif state == "past_date":
            lic.expires_at = datetime.now(timezone.utc) - timedelta(days=1)
        elif state == "inactive":
            lic.is_active = False
        elif state == "school_inactive":
            db.get(Customer, customer_id).is_active = False
        elif state == "missing":
            db.delete(lic)
        db.commit()
    upstream = AsyncMock(return_value={"valid": True, "valid_until": None})
    monkeypatch.setattr("app.api.v1.endpoints.licenses.verify_license_on_server_public", upstream)
    response = client.post("/api/v1/licenses/validate-public", json={"license_key": key, "school_id": "999" if state == "wrong_school" else "AUTH-001", "domain": "authority.example"})
    assert response.status_code == 200
    assert response.json()["valid"] is False
    upstream.assert_not_awaited()
    with TestingSessionLocal() as db:
        lic = db.get(License, license_id)
        assert lic is None or lic.last_validated is None


@pytest.mark.parametrize("result,valid", [(None, True), ({"valid": True, "valid_until": None}, True), ({"valid": False, "message": "revoked"}, False)])
def test_authority_result_and_validation_timestamp(client, monkeypatch, local_license, result, valid):
    license_id, customer_id, key = local_license
    upstream = AsyncMock(return_value=result)
    monkeypatch.setattr("app.api.v1.endpoints.licenses.verify_license_on_server_public", upstream)
    response = client.post("/api/v1/licenses/validate-public", json={"license_key": key, "school_id": str(customer_id), "domain": "authority.example", "machine_fingerprint": "test-machine"})
    assert response.status_code == 200
    assert response.json()["valid"] is valid
    upstream.assert_awaited_once_with(license_key=key, machine_fingerprint="test-machine", school_code="AUTH-001")
    with TestingSessionLocal() as db:
        assert (db.get(License, license_id).last_validated is not None) is valid


@pytest.mark.parametrize("status,payload", [(200, {"valid": True}), (401, {}), (403, {}), (500, {}), (200, {}), (200, {"valid": "true"})])
def test_authority_client_uses_authenticated_contract(monkeypatch, status, payload):
    request = AsyncMock(return_value=httpx.Response(status, json=payload))
    monkeypatch.setattr(license_server_service, "_make_authenticated_request", request)
    result = asyncio.run(license_server_service.verify_license_on_server_public("test-key", school_code="AUTH-001"))
    assert result["valid"] is (status == 200 and payload.get("valid") is True)
    assert request.await_args.args == ("POST", f"{license_server_service.settings.license_server_url}/api/v1/license/verify")
    assert request.await_args.kwargs["json"]["school_code"] == "AUTH-001"


def test_authority_transport_failure_allows_local_fallback(monkeypatch):
    monkeypatch.setattr(license_server_service, "_make_authenticated_request", AsyncMock(side_effect=httpx.ConnectError("offline")))
    assert asyncio.run(license_server_service.verify_license_on_server_public("test-key")) is None


def test_authority_login_failure_is_not_local_fallback(monkeypatch):
    monkeypatch.setattr(license_server_service, "_make_authenticated_request", AsyncMock(return_value=None))
    assert asyncio.run(license_server_service.verify_license_on_server_public("test-key"))["valid"] is False

