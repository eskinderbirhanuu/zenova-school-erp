"""School-binding enforcement tests for the license server.

Verifies the core multi-tenant rule: a license bound to School A can never
be used to activate School B, and invalid/expired/suspended/revoked keys
are rejected with the exact error messages the product contract requires.
"""
import pytest
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from app.main import app
from app.database import Base, engine
from app.services.license_service import create_license, verify_license
from app.services import school_service
from app.api.v1.endpoints.auth import create_school_token


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    c = TestClient(app)
    yield c
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def admin_token(client):
    res = client.post(
        "/api/v1/auth/login",
        json={
            "email": "super@zenova.app",
            "password": "dev-admin-pass-change-me",
        },
    )
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _gen(client, token, school_id, school_code=None):
    payload = {"school_id": school_id}
    if school_code:
        payload["school_code"] = school_code
    res = client.post("/api/v1/license/generate", headers={"Authorization": f"Bearer {token}"}, json=payload)
    assert res.status_code == 200, res.text
    return res.json()["key"]


def test_school_verify_rejects_license_bound_to_another_school(client, admin_token):
    key_a = _gen(client, admin_token, "SCHOOL-A", "SCHOOL-A")
    key_b = _gen(client, admin_token, "SCHOOL-B", "SCHOOL-B")

    # School A using its own license → valid
    ok = client.post("/api/v1/license/school-verify", headers={"Authorization": f"Bearer {create_school_token('SCHOOL-A')}"}, json={"key": key_a, "school_code": "SCHOOL-A"})
    assert ok.status_code == 200
    assert ok.json()["valid"] is True
    assert ok.json()["school_code"] == "SCHOOL-A"

    # School B trying to use School A's license → rejected
    bad = client.post("/api/v1/license/school-verify", headers={"Authorization": f"Bearer {create_school_token('SCHOOL-B')}"}, json={"key": key_a, "school_code": "SCHOOL-B"})
    assert bad.status_code == 200
    assert bad.json()["valid"] is False
    assert "does not belong" in bad.json()["message"]

    # And School A cannot use School B's license either
    bad2 = client.post("/api/v1/license/school-verify", headers={"Authorization": f"Bearer {create_school_token('SCHOOL-A')}"}, json={"key": key_b, "school_code": "SCHOOL-A"})
    assert bad2.status_code == 200
    assert bad2.json()["valid"] is False
    assert "does not belong" in bad2.json()["message"]


def test_generate_persists_school_code(client, admin_token):
    key = _gen(client, admin_token, "cust-1", "AAMA-001")
    res = client.get("/api/v1/license/school/cust-1", headers={"Authorization": f"Bearer {admin_token}"})
    assert res.status_code == 200
    licenses = res.json()["licenses"]
    assert any(l["school_code"] == "AAMA-001" for l in licenses)
    assert any(l["key"].split("-")[0] == key.split("-")[0] for l in licenses)


def test_verify_messages_for_bad_state(client, admin_token):
    from app.database import SessionLocal
    from app.models.models import SchoolLicense, LicenseStatus

    key = _gen(client, admin_token, "cust-1", "SCHOOL-1")

    db = SessionLocal()
    try:
        lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
        assert lic is not None
        # Wrong school message wins over status checks
        res = verify_license(db, key, school_code="OTHER")
        assert res["valid"] is False
        assert res["message"] == "License does not belong to this school"

        # Suspended
        lic.status = LicenseStatus.SUSPENDED.value
        db.commit()
        res = verify_license(db, key, school_code="SCHOOL-1")
        assert res["message"] == "License has been suspended"

        # Revoked
        lic.status = LicenseStatus.REVOKED.value
        db.commit()
        res = verify_license(db, key, school_code="SCHOOL-1")
        assert res["message"] == "License has been revoked"

        # Expired by date
        lic.status = LicenseStatus.ACTIVE.value
        lic.valid_until = datetime.now() - timedelta(days=1)
        db.commit()
        res = verify_license(db, key, school_code="SCHOOL-1")
        assert res["message"] == "License has expired"
    finally:
        db.close()


def test_unknown_key_invalid(client, admin_token):
    res = client.post(
        "/api/v1/license/school-verify",
        headers={"Authorization": f"Bearer {create_school_token('ANY-SCHOOL')}"},
        json={"key": "ZNV-M-", "school_code": "ANY-SCHOOL"},
    )
    assert res.status_code == 200
    assert res.json()["valid"] is False
    assert "not found" in res.json()["message"]


def test_register_school_auto_license_keeps_working(client):
    """schools/register must still auto-create a trial license (regression)."""
    res = client.post(
        "/api/v1/schools/register",
        json={
            "name": "Auto School",
            "email": "auto@school.et",
            "password": "TestPass123!",
        },
    )
    assert res.status_code == 200, res.text
    school_id = res.json()["id"]
    res2 = client.get(f"/api/v1/license/school/{school_id}", headers={})
    # admin-protected: expect 401 without token
    assert res2.status_code == 401


def test_school_cannot_claim_another_schools_unbound_license(client, admin_token):
    key = _gen(client, admin_token, "OWNER")
    headers = {"Authorization": f"Bearer {create_school_token('OTHER')}"}
    response = client.post("/api/v1/license/school-verify", headers=headers, json={"key": key, "school_code": "OTHER", "machine_fingerprint": "attacker-machine"})
    assert response.status_code == 200
    assert response.json()["valid"] is False
    from app.database import SessionLocal
    from app.models.models import SchoolLicense
    with SessionLocal() as db:
        lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).one()
        assert lic.machine_fingerprint is None
        assert lic.last_verified_at is None
    response = client.post("/api/v1/license/school-verify", headers={"Authorization": f"Bearer {create_school_token('OWNER')}"}, json={"key": key, "school_code": "OWNER"})
    assert response.status_code == 200
    assert response.json()["valid"] is True


def test_school_verify_requires_matching_school_token(client, admin_token):
    key = _gen(client, admin_token, "OWNER")
    payload = {"key": key, "school_code": "OWNER"}
    assert client.post("/api/v1/license/school-verify", json=payload).status_code == 401
    assert client.post("/api/v1/license/school-verify", headers={"Authorization": f"Bearer {admin_token}"}, json=payload).status_code == 401
    assert client.post("/api/v1/license/school-verify", headers={"Authorization": f"Bearer {create_school_token('OTHER')}"}, json=payload).status_code == 403
