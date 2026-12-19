"""Public school reporting: the school → Control Center channel.

A deployed school server has no Control Center admin token, so the only way it
could appear in the operator's fleet view was by an admin typing its state in.
The public heartbeat endpoint closes that gap without opening a write primitive:
it updates a school the operator already registered and refuses to create one.

The resolve payload also carries licence state now, because a mobile client
should not present a login for a school whose licence is suspended or revoked.
"""
from datetime import datetime, timedelta

import pytest

from app.models.customer import Customer
from app.models.license import License, LicenseStatus


@pytest.fixture(autouse=True)
def _reset_public_rate_limit():
    """The public limiter is process-global; keep tests independent of order."""
    from app.api.v1.endpoints import partners

    partners._heartbeat_hits.clear()
    partners._HEARTBEAT_MAX_PER_WINDOW = 60
    yield
    partners._heartbeat_hits.clear()
    partners._HEARTBEAT_MAX_PER_WINDOW = 60


def _create_school(client, admin_token, name="Fleet School", code="FLT001", domain=None):
    suffix = name.lower().replace(" ", "-")
    resp = client.post(
        "/api/v1/customers",
        json={
            "name": name,
            "domain": domain or f"{code.lower()}.zenova.et",
            "email": f"admin@{suffix}.zenova.et",
            "school_code": code,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


def _add_license(db_session, customer_id, status=None, expires_in_days=365,
                 is_active=True):
    lic = License(
        customer_id=customer_id,
        license_key=f"ZNV-M-TEST{customer_id}-{int(datetime.now().timestamp())}",
        license_type="main",
        plan="standard",
        seats=100,
        is_active=is_active,
        expires_at=datetime.utcnow() + timedelta(days=expires_in_days),
        # The column default is PENDING (awaiting activation); an issued licence
        # that is in service is ACTIVE, which is what these tests describe.
        status=status if status is not None else LicenseStatus.ACTIVE,
    )
    db_session.add(lic)
    db_session.commit()
    return lic.id


def _heartbeat(client, **payload):
    return client.post("/api/v1/public/schools/heartbeat", json=payload)


class TestPublicSchoolHeartbeat:
    def test_unknown_school_is_reported_not_created(self, client, db_session):
        """Update-only: an unauthenticated caller must not create schools."""
        resp = _heartbeat(client, school_code="NOPE-999", version="1.0.0")
        assert resp.status_code == 200
        assert resp.json() == {"found": False, "error": "unknown school"}
        assert db_session.query(Customer).filter(Customer.school_code == "NOPE-999").first() is None

    def test_known_school_is_recorded(self, client, admin_token, db_session):
        from app.models.heartbeat import Heartbeat

        school = _create_school(client, admin_token)
        _add_license(db_session, school["id"])

        resp = _heartbeat(
            client,
            school_code="FLT001",
            version="2.4.0",
            server_id="SRV-FLEET01",
            db_status="ok",
            redis_status="ok",
        )
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert body["found"] is True
        assert body["license_status"] == "active"

        db_session.expire_all()
        school_row = db_session.query(Customer).filter_by(school_code="FLT001").one()
        assert school_row.version == "2.4.0"
        assert school_row.agent_server_id == "SRV-FLEET01"
        assert school_row.last_seen_at is not None
        beats = db_session.query(Heartbeat).filter(Heartbeat.customer_id == school["id"]).all()
        assert len(beats) == 1
        assert beats[0].version == "2.4.0"

    def test_school_code_match_is_case_insensitive(self, client, admin_token):
        _create_school(client, admin_token)
        assert _heartbeat(client, school_code="flt001").json()["found"] is True

    def test_domain_fallback_matches(self, client, admin_token):
        school = _create_school(client, admin_token, name="Domain School", code="DOM001",
                                domain="domain-school.zenova.et")
        assert school["domain"] == "domain-school.zenova.et"
        resp = _heartbeat(client, domain="DOMAIN-SCHOOL.ZENOVA.ET")
        assert resp.json()["found"] is True

    def test_resolve_accepts_the_school_code_too(self, client, admin_token):
        """A school whose domain does not start with its code must still resolve."""
        _create_school(client, admin_token, name="Code School", code="CDE777",
                       domain="code-school.zenova.et")
        body = client.post("/api/v1/public/schools/resolve", json={"code": "CDE777"}).json()
        assert body["found"] is True
        assert body["school"]["code"] == "code-school"

    def test_identifiers_are_required(self, client):
        resp = _heartbeat(client, version="1.0.0")
        assert resp.status_code == 422

    def test_suspended_licence_is_reported_to_the_school(self, client, admin_token, db_session):
        school = _create_school(client, admin_token)
        _add_license(db_session, school["id"], status=LicenseStatus.SUSPENDED)
        body = _heartbeat(client, school_code="FLT001").json()
        assert body["license_status"] == "suspended"
        assert body["control"]["suspend"] is True
        # Regression: the message interpolated the imported `status` module
        # (fastapi.status) instead of the licence state, producing
        # "License <module 'fastapi.status' ...> — contact ZENOVA".
        assert "suspended" in body["control"]["message"].lower()
        assert "module" not in body["control"]["message"].lower()

    def test_expired_licence_is_reported_as_expired(self, client, admin_token, db_session):
        school = _create_school(client, admin_token)
        _add_license(db_session, school["id"], expires_in_days=-1)
        body = _heartbeat(client, school_code="FLT001").json()
        assert body["license_status"] == "expired"

    def test_school_without_a_licence_row_is_unknown_not_invalid(self, client, admin_token):
        _create_school(client, admin_token)
        assert _heartbeat(client, school_code="FLT001").json()["license_status"] == "unknown"

    def test_rate_limit_protects_the_endpoint(self, client, admin_token):
        from app.api.v1.endpoints import partners

        _create_school(client, admin_token)
        with pytest.MonkeyPatch.context() as mp:
            mp.setattr(partners, "_HEARTBEAT_MAX_PER_WINDOW", 3)
            statuses = [
                _heartbeat(client, school_code="FLT001").status_code for _ in range(4)
            ]
        assert statuses[:3] == [200, 200, 200]
        assert statuses[3] == 429


class TestResolveCarriesLicenceState:
    def _resolve(self, client, code="FLT001"):
        return client.post("/api/v1/public/schools/resolve", json={"code": code}).json()

    def test_active_licence_is_not_locked(self, client, admin_token, db_session):
        school = _create_school(client, admin_token)
        _add_license(db_session, school["id"])
        body = self._resolve(client)
        assert body["found"] is True
        assert body["school"]["license_status"] == "active"
        assert body["school"]["locked"] is False
        assert body["school"]["lock_message"] is None

    def test_school_id_is_included(self, client, admin_token):
        school = _create_school(client, admin_token)
        assert self._resolve(client)["school"]["id"] == school["id"]

    def test_revoked_licence_locks_the_school(self, client, admin_token, db_session):
        school = _create_school(client, admin_token)
        _add_license(db_session, school["id"], status=LicenseStatus.REVOKED)
        school_payload = self._resolve(client)["school"]
        assert school_payload["locked"] is True
        assert "revoked" in school_payload["lock_message"].lower()

    def test_expired_licence_locks_the_school(self, client, admin_token, db_session):
        school = _create_school(client, admin_token)
        _add_license(db_session, school["id"], expires_in_days=-5)
        assert self._resolve(client)["school"]["locked"] is True

    def test_deactivated_school_still_does_not_resolve(self, client, admin_token):
        school = _create_school(client, admin_token)
        resp = client.put(
            f"/api/v1/customers/{school['id']}",
            json={"is_active": False},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200, resp.text
        assert self._resolve(client)["found"] is False
