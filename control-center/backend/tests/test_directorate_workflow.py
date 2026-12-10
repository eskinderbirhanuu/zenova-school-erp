import pytest
from datetime import datetime, timedelta, timezone


def test_complete_directorate_business_flow(client, admin_token):
    auth_headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Create School + Generate License via Directorate API
    school_payload = {
        "name": "Addis Ababa Model Academy",
        "domain": "aama.zenova.et",
        "email": "info@aama.edu.et",
        "phone": "+251911223344",
        "address": "Bole Subcity, Woreda 03",
        "school_code": "AAMA-001",
        "school_type": "main",
        "country": "Ethiopia",
        "city": "Addis Ababa",
        "license_type": "main",
        "plan": "enterprise",
        "seats": 1500,
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=365)).isoformat(),
        "notes": "Initial setup for AAMA",
    }

    create_res = client.post(
        "/api/v1/customers/school-with-license",
        headers=auth_headers,
        json=school_payload,
    )
    assert create_res.status_code == 200, create_res.text
    created_data = create_res.json()

    school_id = created_data["customer"]["id"]
    school_code = created_data["customer"]["school_code"]
    license_key = created_data["license_key"]

    assert created_data["customer"]["name"] == "Addis Ababa Model Academy"
    assert created_data["customer"]["school_code"] == "AAMA-001"
    assert license_key.startswith("ZNV-")

    # 2. Verify School persists in Directorate database
    get_school_res = client.get(f"/api/v1/customers/{school_id}", headers=auth_headers)
    assert get_school_res.status_code == 200
    assert get_school_res.json()["domain"] == "aama.zenova.et"

    # 3. Public License Validation (School ERP calls this) with ID as integer string
    val_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": str(school_id),
            "domain": "aama.zenova.et",
        },
    )
    assert val_res.status_code == 200
    val_data = val_res.json()
    assert val_data["valid"] is True
    assert val_data["plan"] == "enterprise"
    assert val_data["seats"] == 1500

    # 4. Public License Validation with school_code string
    val_code_res = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": school_code,
            "domain": "aama.zenova.et",
        },
    )
    assert val_code_res.status_code == 200
    assert val_code_res.json()["valid"] is True

    # 5. License validation fails for mismatched school_id
    bad_school_val = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": license_key,
            "school_id": "99999",
            "domain": "aama.zenova.et",
        },
    )
    assert bad_school_val.status_code == 200
    assert bad_school_val.json()["valid"] is False
    assert "does not belong" in bad_school_val.json()["message"]

    # 6. License validation fails for invalid format key
    bad_key_val = client.post(
        "/api/v1/licenses/validate-public",
        json={
            "license_key": "INVALID-KEY-123",
            "school_id": str(school_id),
            "domain": "aama.zenova.et",
        },
    )
    assert bad_key_val.status_code == 200
    assert bad_key_val.json()["valid"] is False
    assert "format" in bad_key_val.json()["message"].lower()


def test_license_revocation_and_suspension_flow(client, admin_token):
    auth_headers = {"Authorization": f"Bearer {admin_token}"}

    # Create school & license
    create_res = client.post(
        "/api/v1/customers/school-with-license",
        headers=auth_headers,
        json={
            "name": "Bahir Dar Secondary",
            "domain": "bds.zenova.et",
            "email": "bds@zenova.et",
            "school_code": "BDS-001",
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        },
    )
    assert create_res.status_code == 200
    data = create_res.json()
    school_id = data["customer"]["id"]
    license_id = data["license"]["id"]
    license_key = data["license_key"]

    # Suspend license
    suspend_res = client.post(f"/api/v1/licenses/{license_id}/suspend", headers=auth_headers)
    assert suspend_res.status_code == 200

    # Validate should now return valid=False
    val_sus = client.post(
        "/api/v1/licenses/validate-public",
        json={"license_key": license_key, "school_id": str(school_id), "domain": "bds.zenova.et"},
    )
    assert val_sus.status_code == 200
    assert val_sus.json()["valid"] is False
    assert "suspended" in val_sus.json()["message"].lower() or "deactivated" in val_sus.json()["message"].lower()

    # Re-activate license
    act_res = client.post(f"/api/v1/licenses/{license_id}/activate", headers=auth_headers)
    assert act_res.status_code == 200

    val_act = client.post(
        "/api/v1/licenses/validate-public",
        json={"license_key": license_key, "school_id": str(school_id), "domain": "bds.zenova.et"},
    )
    assert val_act.status_code == 200
    assert val_act.json()["valid"] is True

    # Revoke license
    revoke_res = client.post(f"/api/v1/licenses/{license_id}/revoke", headers=auth_headers)
    assert revoke_res.status_code == 200

    val_rev = client.post(
        "/api/v1/licenses/validate-public",
        json={"license_key": license_key, "school_id": str(school_id), "domain": "bds.zenova.et"},
    )
    assert val_rev.status_code == 200
    assert val_rev.json()["valid"] is False
    assert "revoked" in val_rev.json()["message"].lower() or "deactivated" in val_rev.json()["message"].lower()
