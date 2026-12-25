"""Every operator page must read the same licence status.

The licence server refuses a key whose `expires_at` has passed, and the schools
table already shows that as "expired". The licence list, the licence detail card
and the dashboard counts used to read the stored `status` column instead, so an
expired licence still said "active" and "Active Licenses" counted it.
"""
from datetime import datetime, timedelta, timezone

import pytest

from app.models.customer import Customer
from app.models.license import License, LicenseStatus


def _utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


@pytest.fixture()
def school(db_session):
    customer = Customer(
        name="Effective Alpha",
        domain="effective-alpha.zenova.et",
        email="admin@effective-alpha.zenova.et",
        school_code="EFFA1",
    )
    db_session.add(customer)
    db_session.commit()
    db_session.refresh(customer)
    return customer


def _add_license(db_session, customer_id, key, days, status=LicenseStatus.ACTIVE, is_active=True):
    lic = License(
        customer_id=customer_id,
        license_key=key,
        license_type="main",
        plan="standard",
        seats=100,
        status=status,
        is_active=is_active,
        expires_at=_utcnow_naive() + timedelta(days=days),
    )
    db_session.add(lic)
    db_session.commit()
    db_session.refresh(lic)
    return lic


def test_licence_list_reads_expired_past_the_clock(client, admin_token, db_session, school):
    """The stored row still says active; the effective status must not."""
    lic = _add_license(db_session, school.id, "ZNV-EFF-EXPIRED", days=-1)

    body = client.get(
        "/api/v1/licenses?limit=200",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    row = next(item for item in body["items"] if item["id"] == lic.id)
    assert row["status"] == "active"
    assert row["effective_status"] == "expired"


def test_licence_list_keeps_a_real_active_licence_active(client, admin_token, db_session, school):
    lic = _add_license(db_session, school.id, "ZNV-EFF-ACTIVE", days=30)

    body = client.get(
        "/api/v1/licenses?limit=200",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    row = next(item for item in body["items"] if item["id"] == lic.id)
    assert row["effective_status"] == "active"


def test_suspended_licence_keeps_its_own_status(client, admin_token, db_session, school):
    lic = _add_license(
        db_session, school.id, "ZNV-EFF-SUSPENDED", days=30,
        status=LicenseStatus.SUSPENDED, is_active=False,
    )

    body = client.get(
        f"/api/v1/licenses/{lic.id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    assert body["effective_status"] == "suspended"


def test_dashboard_active_count_excludes_expired_licences(client, admin_token, db_session, school):
    _add_license(db_session, school.id, "ZNV-EFF-DASH-ACTIVE", days=30)
    _add_license(db_session, school.id, "ZNV-EFF-DASH-EXPIRED", days=-1)
    _add_license(
        db_session, school.id, "ZNV-EFF-DASH-SUSPENDED", days=30,
        status=LicenseStatus.SUSPENDED, is_active=False,
    )

    stats = client.get(
        "/api/v1/monitoring/dashboard",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    assert stats["active_licenses"] == 1
    assert stats["total_customers"] == 1
