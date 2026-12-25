"""G-2 — the installer stored a client-side timestamp as the server identity.

The installer UI sent ``"installer-" + Date.now()`` as its ``fingerprint``
field and the endpoints wrote that string straight into
``server_identities.fingerprint_sha256`` (unique, NOT NULL). The live school
server therefore carried an identity row of ``installer-1798173743292``
instead of a hardware fingerprint.

Fixed by computing the fingerprint server-side (``server_identity.generate_fingerprint()``
— the same value ``/data/server_id.json`` carries). The client field stays in
the schemas for API compatibility but is never trusted.

These tests exercise the endpoints directly (thin functions over a session,
matching test_installer_input_validation.py) and assert *what was written*.
"""
from unittest.mock import MagicMock

import pytest

import app.api.v1.endpoints.installer as installer
import app.core.server_identity as server_identity
import app.services.license_service as license_service
from app.api.v1.endpoints.installer import (
    installer_init_main,
    installer_init_super_admin,
)
from app.models.license import License, LicenseType
from app.models.school import School
from app.models.server import ServerIdentity, ServerRole
from app.models.role import Role
from app.models.user import User
from app.schemas.installer import InitializeMainRequest, InitializeSuperAdminRequest

STRONG = "Str0ng!Passw0rd"
SERVER_FP = "a" * 64  # stand-in for generate_fingerprint()


@pytest.fixture
def isolated(monkeypatch):
    """Neutralise every side channel the endpoints touch."""
    monkeypatch.setattr(installer.settings, "master_setup_key", "master", raising=False)
    monkeypatch.setattr(installer, "_roles_seeded", True)
    monkeypatch.setattr(server_identity, "is_already_registered", lambda: False)
    monkeypatch.setattr(server_identity, "generate_fingerprint", lambda: SERVER_FP)
    monkeypatch.setattr(server_identity, "save_server_identity", lambda *a, **k: {})
    monkeypatch.setattr(installer, "bind_license_to_hardware", lambda *a, **k: None)
    monkeypatch.setattr(installer, "invalidate_license_cache", lambda: None)
    monkeypatch.setattr(installer, "set_school_watermark", lambda *a, **k: None)
    monkeypatch.setattr(installer, "watermark_seed_data", lambda *a, **k: None)
    monkeypatch.setattr(license_service, "verify_license", lambda db, key: {"valid": True})


def _db_with(school=None, lic=None, role=None):
    """A MagicMock session whose query() answers depend on the ORM model."""
    role = role or MagicMock(id="role-1")
    lic = lic if lic is not None else MagicMock(
        license_type=LicenseType.SUPER_ADMIN, machine_fingerprint=None, id="lic-1",
    )
    db = MagicMock()

    def query(model, *args, **kwargs):
        q = MagicMock()
        if model is License:
            q.filter.return_value.first.return_value = lic
        elif model is School:
            q.filter.return_value.first.return_value = school
        elif model is Role:
            q.filter.return_value.first.return_value = role
        elif model is User:
            q.filter.return_value.first.return_value = None  # employee-id uniqueness
        else:
            q.filter.return_value.first.return_value = None
        return q

    db.query.side_effect = query
    return db


def _stored_identity(db):
    identities = [
        call.args[0] for call in db.add.call_args_list
        if call.args and isinstance(call.args[0], ServerIdentity)
    ]
    assert identities, "no ServerIdentity was written"
    return identities[0]


class TestSuperAdminStoresServerComputedFingerprint:
    def test_identity_fingerprint_is_server_computed(self, isolated):
        db = _db_with()
        req = InitializeSuperAdminRequest(
            fingerprint="installer-1798173743292",  # the old client placeholder
            master_setup_key="master",
            super_admin_license="SAL-1111-2222-3333",
            email="root@zenova.app",
            password=STRONG,
        )
        installer_init_super_admin(req, db=db)
        identity = _stored_identity(db)
        assert identity.fingerprint_sha256 == SERVER_FP
        assert identity.fingerprint_sha256 != req.fingerprint
        assert identity.server_role == ServerRole.SUPER_ADMIN


class TestMainSchoolStoresServerComputedFingerprint:
    def test_identity_fingerprint_is_server_computed(self, isolated, monkeypatch):
        school = MagicMock(id="school-1", name="High School 1", code="HS1")
        lic = MagicMock(
            license_type=LicenseType.MAIN, machine_fingerprint=None, id="lic-1",
        )
        db = _db_with(school=school, lic=lic, role=MagicMock(id="admin-role"))
        monkeypatch.setattr(
            installer, "_provision_from_authority", lambda *a, **k: (school, None)
        )
        req = InitializeMainRequest(
            fingerprint="installer-9999999999999",
            school_id="HS1",
            main_license="ZNV-MAIN-KEY",
            admin_email="admin@hs1.zenova.app",
            admin_password=STRONG,
        )
        installer_init_main(req, db=db)
        identity = _stored_identity(db)
        assert identity.fingerprint_sha256 == SERVER_FP
        assert identity.fingerprint_sha256 != req.fingerprint
        assert identity.server_role == ServerRole.MAIN_SCHOOL
        assert identity.school_id == "school-1"
