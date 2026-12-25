"""The operator's fleet view: presence, version, and licence per school.

The public heartbeat made a deployed school visible, but the pages an operator
actually reads still showed nothing actionable: "online" was counted from an
admin-only heartbeat table with a five-minute window (shorter than the school's
own hourly report), and the schools table had no licence state at all.

These tests pin the fleet view to the data the school itself reports.
"""
from datetime import datetime, timedelta, timezone

import pytest

from app.models.customer import Customer
from app.models.license import License, LicenseStatus
from app.services import license_status


def _utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


@pytest.fixture(autouse=True)
def _reset_public_rate_limit():
    from app.api.v1.endpoints import partners

    partners._heartbeat_hits.clear()
    yield
    partners._heartbeat_hits.clear()


def _create_school(client, admin_token, name, code, domain=None):
    resp = client.post(
        "/api/v1/customers",
        json={
            "name": name,
            "domain": domain or f"{code.lower()}.zenova.et",
            "email": f"admin@{code.lower()}.zenova.et",
            "school_code": code,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


def _add_license(db_session, customer_id, status=None, expires_in_days=365, is_active=True):
    lic = License(
        customer_id=customer_id,
        license_key=f"ZNV-FLEET-{customer_id}-{status.value if status else 'active'}-{expires_in_days}",
        license_type="main",
        plan="standard",
        seats=100,
        is_active=is_active,
        expires_at=_utcnow_naive() + timedelta(days=expires_in_days),
        status=status if status is not None else LicenseStatus.ACTIVE,
    )
    db_session.add(lic)
    db_session.commit()
    return lic.id


def _set_last_seen(db_session, customer_id, minutes_ago):
    row = db_session.query(Customer).filter_by(id=customer_id).one()
    row.last_seen_at = _utcnow_naive() - timedelta(minutes=minutes_ago)
    db_session.commit()


class TestLicenseStatusRule:
    """One rule, used by the fleet table, the heartbeat and mobile resolve."""

    def test_missing_licence_is_unknown(self):
        assert license_status.status_of(None) == "unknown"

    def test_inactive_licence_keeps_its_status(self):
        lic = License(is_active=False, status=LicenseStatus.SUSPENDED,
                      expires_at=_utcnow_naive() + timedelta(days=30))
        assert license_status.status_of(lic) == "suspended"

    def test_past_expiry_reads_expired_even_before_a_sweep(self):
        lic = License(is_active=True, status=LicenseStatus.ACTIVE,
                      expires_at=_utcnow_naive() - timedelta(days=1))
        assert license_status.status_of(lic) == "expired"

    def test_naive_and_aware_expiry_agree(self):
        naive = License(is_active=True, status=LicenseStatus.ACTIVE,
                        expires_at=_utcnow_naive() + timedelta(days=1))
        aware = License(is_active=True, status=LicenseStatus.ACTIVE,
                        expires_at=datetime.now(timezone.utc) + timedelta(days=1))
        assert license_status.status_of(naive) == license_status.status_of(aware) == "active"

    def test_only_serving_statuses_lock_the_client(self):
        assert license_status.is_locked("suspended") is True
        assert license_status.is_locked("revoked") is True
        assert license_status.is_locked("expired") is True
        # Issued-but-not-activated is an operator-side state, not a reason to
        # refuse a parent or teacher.
        assert license_status.is_locked("pending") is False
        assert license_status.is_locked("unknown") is False
        assert license_status.lock_message("active") is None


class TestSchoolsTableShowsFleetState:
    def test_list_carries_presence_and_licence(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Fleet Alpha", "FLTA1")
        _add_license(db_session, school["id"])
        _set_last_seen(db_session, school["id"], minutes_ago=12)

        body = client.get(
            "/api/v1/customers",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).json()
        row = next(item for item in body["items"] if item["id"] == school["id"])
        assert row["license_status"] == "active"
        assert row["last_seen_at"] is not None

    def test_last_seen_is_labelled_utc_on_the_wire(self, client, admin_token, db_session):
        """A naive timestamp would be read as local time, shifting every reading."""
        school = _create_school(client, admin_token, "Fleet Clock", "FLTC1")
        _set_last_seen(db_session, school["id"], minutes_ago=5)

        body = client.get(
            f"/api/v1/customers/{school['id']}",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).json()
        assert body["last_seen_at"].endswith("+00:00"), body["last_seen_at"]

    def test_licence_status_is_computed_per_school(self, client, admin_token, db_session):
        active = _create_school(client, admin_token, "Fleet Active", "FLTA2")
        revoked = _create_school(client, admin_token, "Fleet Revoked", "FLTR2")
        licensed = _create_school(client, admin_token, "Fleet Unlicensed", "FLTU2")
        _add_license(db_session, active["id"])
        _add_license(db_session, revoked["id"], status=LicenseStatus.REVOKED)

        body = client.get(
            "/api/v1/customers",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).json()
        by_id = {item["id"]: item for item in body["items"]}
        assert by_id[active["id"]]["license_status"] == "active"
        assert by_id[revoked["id"]]["license_status"] == "revoked"
        assert by_id[licensed["id"]]["license_status"] == "unknown"

    def test_expired_licence_is_visible_without_a_sweep(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Fleet Expired", "FLTE1")
        _add_license(db_session, school["id"], expires_in_days=-1)

        body = client.get(
            "/api/v1/customers",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).json()
        row = next(item for item in body["items"] if item["id"] == school["id"])
        assert row["license_status"] == "expired"

    def test_school_detail_matches_the_list(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Fleet Detail", "FLTD1")
        _add_license(db_session, school["id"], status=LicenseStatus.SUSPENDED)

        detail = client.get(
            f"/api/v1/customers/{school['id']}",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).json()
        assert detail["license_status"] == "suspended"

    def test_newest_licence_wins(self, client, admin_token, db_session):
        """A reissued licence replaces the old state in the operator's view."""
        school = _create_school(client, admin_token, "Fleet Reissued", "FLTR3")
        _add_license(db_session, school["id"], status=LicenseStatus.REVOKED)
        _add_license(db_session, school["id"])

        detail = client.get(
            f"/api/v1/customers/{school['id']}",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).json()
        assert detail["license_status"] == "active"


class TestFleetSchoolsDrilldown:
    """`GET /monitoring/schools` — the per-school drill-down the mobile staff
    dashboard renders: online flag, reported version, last heartbeat."""

    def _schools(self, client, admin_token):
        resp = client.get(
            "/api/v1/monitoring/schools",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200, resp.text
        return resp.json()

    def test_row_shape_carries_presence_version_and_code(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Drill Alpha", "DRAL1")
        _set_last_seen(db_session, school["id"], minutes_ago=12)

        body = self._schools(client, admin_token)
        row = next(item for item in body["schools"] if item["id"] == school["id"])
        assert row["name"] == "Drill Alpha"
        assert row["school_code"] == "DRAL1"
        assert row["online"] is True
        assert row["last_seen_at"].endswith("+00:00")
        assert row["is_active"] is True
        assert isinstance(body["online_window_minutes"], int) and body["online_window_minutes"] >= 60

    def test_online_flag_matches_the_dashboard_window(self, client, admin_token, db_session):
        fresh = _create_school(client, admin_token, "Drill Fresh", "DRFR1")
        stale = _create_school(client, admin_token, "Drill Stale", "DRST1")
        _set_last_seen(db_session, fresh["id"], minutes_ago=75)
        _set_last_seen(db_session, stale["id"], minutes_ago=180)

        by_id = {item["id"]: item for item in self._schools(client, admin_token)["schools"]}
        assert by_id[fresh["id"]]["online"] is True
        assert by_id[stale["id"]]["online"] is False

    def test_school_that_never_reported_is_offline_with_null_last_seen(self, client, admin_token):
        school = _create_school(client, admin_token, "Drill Silent", "DRSI1")

        row = {item["id"]: item for item in self._schools(client, admin_token)["schools"]}[school["id"]]
        assert row["online"] is False
        assert row["last_seen_at"] is None

    def test_heartbeat_updates_presence_and_version_in_the_list(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Drill Reporting", "DRRP1")
        resp = client.post(
            "/api/v1/public/schools/heartbeat",
            json={"school_code": "DRRP1", "version": "9.8.7", "server_id": "SRV-DRRP1"},
        )
        assert resp.status_code == 200, resp.text

        row = {item["id"]: item for item in self._schools(client, admin_token)["schools"]}[school["id"]]
        assert row["online"] is True
        assert row["version"] == "9.8.7"
        assert row["last_seen_at"] is not None


class TestOnlineWindowMatchesReportingCadence:
    def _dashboard(self, client, admin_token):
        return client.get(
            "/api/v1/monitoring/dashboard",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).json()

    def test_a_school_that_reported_hourly_ago_reads_online(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Cadence School", "CDN01")
        _set_last_seen(db_session, school["id"], minutes_ago=75)

        stats = self._dashboard(client, admin_token)
        assert stats["online_now"] == 1
        assert stats["online_window_minutes"] >= 60

    def test_a_school_silent_for_hours_reads_offline(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Silent School", "SIL01")
        _set_last_seen(db_session, school["id"], minutes_ago=180)

        assert self._dashboard(client, admin_token)["online_now"] == 0

    def test_a_school_that_never_reported_is_not_online(self, client, admin_token):
        _create_school(client, admin_token, "Never Reported", "NEV01")
        assert self._dashboard(client, admin_token)["online_now"] == 0

    def test_reporting_marks_the_school_online(self, client, admin_token, db_session):
        school = _create_school(client, admin_token, "Reporting School", "REP01")
        _add_license(db_session, school["id"])

        resp = client.post(
            "/api/v1/public/schools/heartbeat",
            json={"school_code": "REP01", "version": "9.9.9", "server_id": "SRV-REP01"},
        )
        assert resp.status_code == 200, resp.text

        stats = self._dashboard(client, admin_token)
        assert stats["online_now"] == 1
        row = next(
            item
            for item in client.get(
                "/api/v1/customers",
                headers={"Authorization": f"Bearer {admin_token}"},
            ).json()["items"]
            if item["id"] == school["id"]
        )
        assert row["version"] == "9.9.9"
        assert row["agent_server_id"] == "SRV-REP01"
        assert row["last_seen_at"] is not None
