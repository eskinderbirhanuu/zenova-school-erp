"""End-to-end test for the Control Center side of the school lifecycle.

The operator journey through the CC admin APIs only, in-process:

  register school -> issue licence -> activate -> suspend -> revoke

After every operator action we check the two outward-facing surfaces this
channel feeds:

  * ``POST /public/schools/heartbeat``  — what a school server sees on its
    next report (found / license_status)
  * ``POST /public/schools/resolve``    — what the mobile app sees
    (license_status / locked / lock_message)

The licence suspension must be the thing that locks the mobile app; the
lock message must carry the operator's reason. The mobile-side consumption
of this payload is pinned by ``backend/tests/test_school_control_channel_e2e.py``
(real CC process + real school report path) and
``mobile-app/src/services/schoolLock.test.ts``.
"""
import uuid

import pytest


@pytest.fixture(autouse=True)
def _reset_public_rate_limit():
    """The public limiter is process-global; keep tests independent of order."""
    from app.api.v1.endpoints import partners

    partners._heartbeat_hits.clear()
    partners._HEARTBEAT_MAX_PER_WINDOW = 60
    yield
    partners._heartbeat_hits.clear()
    partners._HEARTBEAT_MAX_PER_WINDOW = 60


def _school_code() -> str:
    return f"E2E-LC-{uuid.uuid4().hex[:6].upper()}"


def _register_school(client, admin_token, school_code):
    resp = client.post(
        "/api/v1/customers",
        json={
            "name": "Lifecycle Channel Academy",
            "domain": f"{school_code.lower()}.zenova.et",
            "email": f"admin@{school_code.lower()}.zenova.et",
            "school_code": school_code,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


def _issue_license(client, admin_token, customer_id, school_code):
    resp = client.post(
        "/api/v1/licenses",
        json={
            "customer_id": customer_id,
            "license_key": f"E2E-{school_code}-{uuid.uuid4().hex[:8].upper()}",
            "license_type": "main",
            "expires_at": "2099-01-01T00:00:00",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _operator_action(client, admin_token, license_id, action):
    resp = client.post(
        f"/api/v1/licenses/{license_id}/{action}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def _heartbeat(client, school_code):
    resp = client.post(
        "/api/v1/public/schools/heartbeat",
        json={
            "school_code": school_code,
            "server_id": "SRV-E2E-LIFECYCLE",
            "version": "2.4.0",
            "license_key": None,
            "status": "ok",
        },
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def _resolve(client, school_code):
    resp = client.post(
        "/api/v1/public/schools/resolve",
        json={"code": school_code},
    )
    assert resp.status_code == 200, resp.text
    payload = resp.json()
    if not payload.get("found"):
        return payload
    # The licence fields travel inside the resolved school object.
    return payload["school"]


class TestSchoolLifecycleThroughControlCenter:
    def test_issued_then_suspended_licence_controls_the_school(
        self, client, admin_token
    ):
        school_code = _school_code()

        # 1) Register the school and issue its licence (still pending).
        customer = _register_school(client, admin_token, school_code)
        license_record = _issue_license(
            client, admin_token, customer["id"], school_code
        )

        # A pending licence is not a lock: the school is being set up.
        mobile_payload = _resolve(client, school_code)
        assert mobile_payload["license_status"] == "pending"
        assert mobile_payload["locked"] is False

        # 2) Operator activates the licence -> school is in service.
        activated = _operator_action(client, admin_token, license_record["id"], "activate")
        assert activated["status"] == "active"
        mobile_payload = _resolve(client, school_code)
        assert mobile_payload["locked"] is False
        assert mobile_payload["license_status"] == "active"

        # 3) Operator suspends it -> the school's next heartbeat reports the
        #    suspension and mobile's resolve reports the lock.
        suspended = _operator_action(client, admin_token, license_record["id"], "suspend")
        assert suspended["status"] == "suspended"

        heartbeat = _heartbeat(client, school_code)
        assert heartbeat["found"] is True
        assert heartbeat["license_status"] == "suspended"

        mobile_payload = _resolve(client, school_code)
        assert mobile_payload["license_status"] == "suspended"
        assert mobile_payload["locked"] is True
        assert mobile_payload["lock_message"], "lock_message must be non-empty"

        # 4) Operator reactivates -> the school and mobile are released.
        _operator_action(client, admin_token, license_record["id"], "activate")
        assert _resolve(client, school_code)["locked"] is False

    def test_revoked_licence_locks_mobile_with_a_message(self, client, admin_token):
        school_code = _school_code()
        customer = _register_school(client, admin_token, school_code)
        license_record = _issue_license(
            client, admin_token, customer["id"], school_code
        )
        _operator_action(client, admin_token, license_record["id"], "activate")

        _operator_action(client, admin_token, license_record["id"], "revoke")

        mobile_payload = _resolve(client, school_code)
        assert mobile_payload["locked"] is True
        assert mobile_payload["lock_message"], "lock_message must be non-empty"

    def test_deactivating_the_school_hides_it_from_mobile(self, client, admin_token):
        school_code = _school_code()
        customer = _register_school(client, admin_token, school_code)

        resp = client.put(
            f"/api/v1/customers/{customer['id']}",
            json={"is_active": False},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200, resp.text

        # An inactive customer must not resolve for mobile clients.
        assert _resolve(client, school_code)["found"] is False  # payload keeps found at top level

    def test_unknown_school_code_does_not_resolve(self, client):
        payload = _resolve(client, "E2E-NEVER-REGISTERED")
        assert payload["found"] is False
