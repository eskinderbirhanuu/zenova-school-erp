"""Fresh-install provisioning: authority verification + school/license creation.

Covers the paths that let a brand-new school server install from zero:
the browser installer asks the configured license authority (canonical
``license/school-verify`` first, Control Center contract second), and
``initialize-main`` provisions the missing School/License rows from the
authority's answer instead of demanding pre-seeded rows.
"""
import os

os.environ.setdefault("SECRET_KEY", "test-secret-key-at-least-32-characters-long")
os.environ.setdefault("ENVIRONMENT", "development")

from datetime import datetime, timezone
from unittest.mock import MagicMock

import pytest

from app.api.v1.endpoints import installer
from app.models.license import License, LicenseStatus, LicenseType
from app.models.role import Role
from app.models.school import School
from app.models.user import User
from app.schemas.installer import InitializeMainRequest, LicenseVerifyRequest

KEY = "ZNV-M-testkey-0001"
SCHOOL_CODE = "TS1-001"


# ── Fakes ──────────────────────────────────────────────────────


class FakeResponse:
    def __init__(self, status_code, payload):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload


class FakeClient:
    routes = {}
    calls = []

    def __init__(self, timeout=None):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def post(self, url, json=None, timeout=None):
        type(self).calls.append((url, json))
        outcome = type(self).routes[url]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


@pytest.fixture
def authority(monkeypatch):
    FakeClient.routes = {}
    FakeClient.calls = []
    monkeypatch.setattr(installer.httpx, "Client", FakeClient)
    monkeypatch.setattr(installer.settings, "license_server_url", "https://auth.example")
    return FakeClient


def make_db(school=None, license_=None):
    db = MagicMock()
    admin_role = MagicMock()
    admin_role.id = "role-admin"
    admin_role.name = "ADMIN"

    def query(model):
        q = MagicMock()
        if model is School:
            found = school
        elif model is License:
            found = license_
        elif model is Role:
            found = admin_role
        else:
            found = None
        q.filter.return_value.first.return_value = found
        return q

    db.query.side_effect = query
    return db


def added_instances(db, cls):
    return [c.args[0] for c in db.add.call_args_list if isinstance(c.args[0], cls)]


CANONICAL_URL = "https://auth.example/api/v1/license/school-verify"
CC_URL = "https://auth.example/api/v1/licenses/validate-public"


def canonical_payload(**overrides):
    payload = {
        "valid": True,
        "license_type": "main",
        "status": "active",
        "valid_until": "2030-01-01T00:00:00+00:00",
        "max_users": 500,
        "message": "License is valid",
    }
    payload.update(overrides)
    return payload


# ── _remote_verify_license ─────────────────────────────────────


class TestRemoteVerify:
    def test_canonical_contract_answers(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(200, canonical_payload())

        result = installer._remote_verify_license(KEY, SCHOOL_CODE)

        assert result["valid"] is True
        assert result["license_type"] == "main"
        assert result["valid_until"].startswith("2030")
        assert result["max_users"] == 500
        # Fingerprint must stay null: the license-server binds on first verify.
        sent = authority.calls[0][1]
        assert sent["key"] == KEY
        assert sent["machine_fingerprint"] is None

    def test_falls_back_to_control_center_contract(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(404, {"detail": "Not Found"})
        authority.routes[CC_URL] = FakeResponse(200, {
            "valid": True,
            "plan": "main",
            "seats": 250,
            "expires_at": "2031-06-01T00:00:00+00:00",
            "message": "License is valid",
        })

        result = installer._remote_verify_license(KEY, SCHOOL_CODE)

        assert result["valid"] is True
        assert result["license_type"] == "main"
        assert result["max_users"] == 250
        assert result["valid_until"].startswith("2031")

    def test_authoritative_rejection_is_returned_not_none(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(
            200, {"valid": False, "message": "License key not found"}
        )

        result = installer._remote_verify_license(KEY, SCHOOL_CODE)

        assert result is not None
        assert result["valid"] is False
        assert result["message"] == "License key not found"

    def test_transport_failure_returns_none(self, authority):
        authority.routes[CANONICAL_URL] = ConnectionError("connection refused")

        assert installer._remote_verify_license(KEY, SCHOOL_CODE) is None

    def test_no_authority_configured_makes_no_call(self, authority, monkeypatch):
        monkeypatch.setattr(installer.settings, "license_server_url", "http://localhost:8000")

        assert installer._remote_verify_license(KEY, SCHOOL_CODE) is None
        assert authority.calls == []


# ── _provision_from_authority ──────────────────────────────────


class TestProvisionFromAuthority:
    def test_creates_school_and_license_on_fresh_db(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(200, canonical_payload())
        db = make_db()

        school, message, http_status = installer._provision_from_authority(db, SCHOOL_CODE, KEY)

        assert school is not None
        assert http_status == 200
        created_schools = added_instances(db, School)
        created_licenses = added_instances(db, License)
        assert len(created_schools) == 1
        assert created_schools[0].code == SCHOOL_CODE
        # No school_name on the canonical contract — fall back to the code.
        assert created_schools[0].name == SCHOOL_CODE
        assert len(created_licenses) == 1
        lic = created_licenses[0]
        assert lic.key == KEY
        assert lic.license_type == LicenseType.MAIN
        assert lic.status == LicenseStatus.ACTIVE
        assert lic.school_id == created_schools[0].id
        assert lic.valid_until == datetime(2030, 1, 1, tzinfo=timezone.utc)
        assert lic.max_users == 500

    def test_unreachable_authority(self, authority):
        authority.routes[CANONICAL_URL] = ConnectionError("down")
        db = make_db()

        school, message, http_status = installer._provision_from_authority(db, SCHOOL_CODE, KEY)

        assert school is None
        assert http_status == 503
        assert "unreachable" in message.lower()
        assert db.add.call_count == 0

    def test_invalid_key_rejected(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(
            200, {"valid": False, "message": "License key not found"}
        )
        db = make_db()

        school, message, http_status = installer._provision_from_authority(db, SCHOOL_CODE, KEY)

        assert school is None
        assert http_status == 400
        assert message == "License key not found"

    def test_non_main_license_rejected(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(
            200, canonical_payload(license_type="branch")
        )
        db = make_db()

        school, message, http_status = installer._provision_from_authority(db, SCHOOL_CODE, KEY)

        assert school is None
        assert http_status == 400
        assert message == "Not a MAIN license"

    def test_license_for_another_school_rejected(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(
            200, canonical_payload(school_code="OTHER-999")
        )
        db = make_db()

        school, message, http_status = installer._provision_from_authority(db, SCHOOL_CODE, KEY)

        assert school is None
        assert http_status == 400
        assert message == "License does not belong to this school"

    def test_existing_suspended_license_row_refused(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(200, canonical_payload())
        lic = License(key=KEY, license_type=LicenseType.MAIN, status=LicenseStatus.SUSPENDED)
        db = make_db(license_=lic)

        school, message, http_status = installer._provision_from_authority(db, SCHOOL_CODE, KEY)

        assert school is None
        assert http_status == 400
        assert "suspended" in message.lower()


# ── installer_verify_license ───────────────────────────────────


class TestInstallerVerifyLicense:
    def test_remote_valid(self, authority):
        authority.routes[CANONICAL_URL] = FakeResponse(200, canonical_payload())
        db = make_db()

        resp = installer.installer_verify_license(
            LicenseVerifyRequest(license_key=KEY, school_id=SCHOOL_CODE), db
        )

        assert resp.valid is True
        assert resp.license_type == "main"
        assert resp.max_users == 500

    def test_unreachable_authority_says_so(self, authority):
        authority.routes[CANONICAL_URL] = ConnectionError("down")
        db = make_db()  # local table does not know the key either

        resp = installer.installer_verify_license(
            LicenseVerifyRequest(license_key="ZNV-AAAA-AAAA-AAAA-AAAA", school_id=SCHOOL_CODE), db
        )

        assert resp.valid is False
        assert "authority unreachable" in resp.message.lower()


# ── installer_init_main (fresh install end-to-end) ─────────────


class TestInitializeMainFreshInstall:
    def test_provisions_and_creates_admin(self, authority, monkeypatch):
        authority.routes[CANONICAL_URL] = FakeResponse(200, canonical_payload())
        db = make_db()

        monkeypatch.setattr(installer, "_ensure_roles", lambda db: None)
        monkeypatch.setattr(installer, "bind_license_to_hardware", lambda db, lic_id: None)
        monkeypatch.setattr(installer, "invalidate_license_cache", lambda: None)
        monkeypatch.setattr(installer, "set_school_watermark", lambda sid, name: None)
        monkeypatch.setattr(installer, "watermark_seed_data", lambda db, sid: None)
        monkeypatch.setattr(installer, "get_password_hash", lambda pw: "hashed")
        monkeypatch.setattr(installer.server_identity, "is_already_registered", lambda: False)
        monkeypatch.setattr(installer.server_identity, "generate_server_id", lambda: "SRV-TEST-1")
        monkeypatch.setattr(installer.server_identity, "save_server_identity", lambda *a, **k: None)

        result = installer.installer_init_main(
            InitializeMainRequest(
                fingerprint="installer-test",
                school_id=SCHOOL_CODE,
                main_license=KEY,
                admin_email="admin@school.example.com",
                admin_password="correct horse battery",
            ),
            db,
        )

        assert result.success is True
        created_schools = added_instances(db, School)
        assert len(created_schools) == 1
        assert result.school_id == created_schools[0].id
        assert created_schools[0].is_setup_complete is True
        created_users = added_instances(db, User)
        assert len(created_users) == 1
        assert created_users[0].email == "admin@school.example.com"
        assert created_users[0].school_id == created_schools[0].id
