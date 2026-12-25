"""P1 licence findings (PROVE IT): the Control Center must not show or store raw keys.

- Licence list / detail / lifecycle replies return a masked key.
- Issuing a licence still returns the full key once so it can be handed over.
- Audit log details never store a raw key; old rows are redacted on read.
"""
from datetime import datetime, timedelta, timezone

import pytest

from app.models.audit_log import AuditLog
from app.models.customer import Customer
from app.models.license import License, LicenseStatus
from app.services.audit import redact_license_keys


def _utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


@pytest.fixture()
def school(db_session):
    customer = Customer(
        name="Mask School",
        domain="mask-school.zenova.et",
        email="admin@mask-school.zenova.et",
        school_code="MASK1",
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    return customer


@pytest.fixture()
def licence(db_session, school):
    lic = License(
        customer_id=school.id,
        license_key="ZNV-M-RAWSECRETKEY0123456789ABCDEF-1234ABCD",
        license_type="main",
        plan="standard",
        seats=100,
        status=LicenseStatus.ACTIVE,
        is_active=True,
        expires_at=_utcnow_naive() + timedelta(days=30),
    )
    db_session.add(lic)
    db_session.commit()
    db_session.refresh(lic)
    return lic


RAW = "ZNV-M-RAWSECRETKEY0123456789ABCDEF-1234ABCD"


def test_redact_license_keys_masks_any_znov_key():
    text = "name=Mask School license_key=ZNV-M-ABC123DEF456-9999 type=main"
    redacted = redact_license_keys(text)
    assert "ZNV-M-ABC123DEF456-9999" not in redacted
    assert "name=Mask School" in redacted


def test_license_list_masks_the_key(client, admin_token, licence):
    res = client.get("/api/v1/licenses?limit=200", headers={"Authorization": f"Bearer {admin_token}"})
    assert res.status_code == 200
    row = next(item for item in res.json()["items"] if item["id"] == licence.id)
    assert RAW not in res.text
    assert row["license_key"] == "ZNV-…ABCD"


def test_license_detail_masks_the_key(client, admin_token, licence):
    res = client.get(f"/api/v1/licenses/{licence.id}", headers={"Authorization": f"Bearer {admin_token}"})
    assert res.status_code == 200
    assert res.json()["license_key"] == "ZNV-…ABCD"
    assert RAW not in res.text


def test_license_lifecycle_reply_masks_the_key(client, admin_token, licence):
    res = client.post(
        f"/api/v1/licenses/{licence.id}/suspend",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    assert res.json()["license_key"] == "ZNV-…ABCD"
    assert RAW not in res.text


def test_issue_still_returns_the_full_key_once(client, admin_token, school):
    res = client.post(
        "/api/v1/licenses",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "customer_id": school.id,
            "license_type": "main",
            "plan": "standard",
            "seats": 100,
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
            "notes": "issue once",
        },
    )
    assert res.status_code == 201
    key = res.json()["license_key"]
    assert key.startswith("ZNV-")
    # ... and reading it back is masked.
    detail = client.get(f"/api/v1/licenses/{res.json()['id']}", headers={"Authorization": f"Bearer {admin_token}"})
    assert key not in detail.text


def test_school_with_license_does_not_store_the_key_in_audit(client, admin_token, db_session):
    res = client.post(
        "/api/v1/customers/school-with-license",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "name": "Issued School",
            "domain": "issued-school.zenova.et",
            "email": "admin@issued-school.zenova.et",
            "school_code": "ISSUED1",
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        },
    )
    assert res.status_code == 200
    issued_key = res.json()["license_key"]
    assert issued_key.startswith("ZNV-")
    # Nested licence copy is masked; the top-level key is the one-time handover.
    assert res.json()["license"]["license_key"] != issued_key
    stored = db_session.query(AuditLog).filter(AuditLog.action == "school.create_with_license").all()
    assert stored
    for event in stored:
        assert issued_key not in (event.detail or "")
        assert "license_key=" not in (event.detail or "")


def test_audit_endpoint_redacts_old_rows_with_a_raw_key(client, admin_token, db_session):
    db_session.add(AuditLog(
        actor="admin",
        action="school.create_with_license",
        entity_type="school",
        entity_id="99",
        detail=f"name=Legacy School license_key={RAW} type=main",
        ip="",
    ))
    db_session.commit()
    res = client.get("/api/v1/licenses/audit?limit=200", headers={"Authorization": f"Bearer {admin_token}"})
    assert res.status_code == 200
    assert RAW not in res.text
    assert "ZNV-…REDACTED" in res.text
