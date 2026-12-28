"""Empty-DB installer verification & provisioning tests over HMAC authority.

Covers the full school activation flow on a brand-new empty school database:

* ``installer_verify_license`` asks the authority over SYNC_SECRET HMAC without
  skipping localhost/loopback URLs, without falling back to the local DB, and
  without sending ``machine_fingerprint`` (so previewing never binds remotely).
* ``installer_init_main`` validates preconditions locally first, then sends the
  real stable hardware fingerprint to the authority, creates School + License +
  ServerIdentity + ADMIN user atomically in one transaction only after the
  authority confirms, and remembers the responding authority URL.
* Every failure (missing URL, missing SYNC_SECRET, unreachable, TLS, auth 401,
  unknown key, wrong school, expired, suspended, revoked, non-MAIN, already
  bound) returns a clear message/status and writes zero DB rows.
"""
from datetime import datetime
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.v1.endpoints import installer
from app.database import Base
from app.models.license import License, LicenseStatus, LicenseType
from app.models.role import Role
from app.models.school import School
from app.models.server import ServerIdentity
from app.models.user import User
from app.schemas.installer import InitializeMainRequest

SCHOOL_CODE = "LICT9"
KEY = "ZNV-M-4R5deM1v5bZRqHdSdSDdxxm2bXJzLcpV79PbBg6VBMAV-8348078D"
STRONG_PW = "Str0ng!Passw0rd"
REAL_FP = "a" * 64

VALID_REMOTE = {
    "valid": True,
    "license_type": "main",
    "status": "active",
    "valid_until": "2027-12-31T23:59:59",
    "max_users": 50,
    "school_code": SCHOOL_CODE,
    "school_name": "Licence Test Academy",
    "message": "License is valid",
    "contract": "license/school-verify",
    "authority_url": "https://www.control.zenova.test",
    "transport_error": False,
}


def _remote(result):
    return patch.object(installer, "verify_license_remote_detailed", return_value=result)


@pytest.fixture()
def db_session():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def _main_req(**overrides) -> InitializeMainRequest:
    data = {
        "fingerprint": "installer-client-ignored",
        "school_id": SCHOOL_CODE,
        "main_license": KEY,
        "admin_email": "admin@lict9.edu",
        "admin_password": STRONG_PW,
    }
    data.update(overrides)
    return InitializeMainRequest(**data)


class TestProvisionFromAuthority:
    def test_creates_the_school_and_licence_from_the_authority(self, db_session):
        with _remote(VALID_REMOTE):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert message == ""
        assert school is not None
        assert school.code == SCHOOL_CODE
        assert school.name == "Licence Test Academy"
        assert school.is_setup_complete is False

        lic = db_session.query(License).filter(License.key == KEY).one()
        assert lic.license_type == LicenseType.MAIN
        assert lic.status == LicenseStatus.ACTIVE
        assert lic.school_id == school.id
        assert lic.max_users == 50
        assert lic.valid_until == datetime(2027, 12, 31, 23, 59, 59)

    def test_the_provisioned_licence_passes_the_local_check(self, db_session):
        from app.services import license_service

        with _remote(VALID_REMOTE):
            installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert license_service.verify_license(db_session, KEY)["valid"] is True

    def test_a_branch_licence_is_not_installed_as_a_main_school(self, db_session):
        remote = {**VALID_REMOTE, "license_type": "branch"}
        with _remote(remote):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert school is None
        assert "MAIN" in message
        assert db_session.query(School).count() == 0
        assert db_session.query(License).count() == 0

    def test_a_key_bound_to_another_school_is_rejected(self, db_session):
        remote = {**VALID_REMOTE, "school_code": "OTHER1"}
        with _remote(remote):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert school is None
        assert "does not belong" in message
        assert db_session.query(License).count() == 0

    def test_an_invalid_key_reports_the_authority_message(self, db_session):
        remote = {
            "valid": False,
            "error_code": "suspended",
            "transport_error": False,
            "message": "License has been suspended",
        }
        with _remote(remote):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert school is None
        assert message == "License has been suspended"
        assert db_session.query(School).count() == 0

    def test_an_unreachable_authority_says_so_instead_of_guessing(self, db_session):
        remote = {
            "valid": False,
            "error_code": "unreachable",
            "transport_error": True,
            "message": "Could not reach license authority at https://www.control.zenova.test.",
        }
        with _remote(remote):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert school is None
        assert "could not reach" in message.lower()
        assert db_session.query(School).count() == 0

    def test_an_existing_school_is_reused_not_duplicated(self, db_session):
        existing = School(id="school-1", name="Existing School", code=SCHOOL_CODE)
        db_session.add(existing)
        db_session.commit()

        with _remote(VALID_REMOTE):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert message == ""
        assert school.id == "school-1"
        assert school.name == "Existing School"
        assert db_session.query(School).count() == 1
        lic = db_session.query(License).filter(License.key == KEY).one()
        assert lic.school_id == "school-1"

    def test_stale_local_license_is_refreshed_from_authority(self, db_session):
        school = School(id="school-1", name="Existing School", code=SCHOOL_CODE)
        db_session.add(school)
        db_session.add(
            License(
                key=KEY,
                license_type=LicenseType.MAIN,
                status=LicenseStatus.EXPIRED,
                school_id=school.id,
                valid_from=datetime(2025, 1, 1),
                valid_until=datetime(2025, 12, 31),
                max_users=10,
            )
        )
        db_session.commit()

        with _remote(VALID_REMOTE):
            out_school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert out_school is not None and message == ""
        lic = db_session.query(License).filter(License.key == KEY).one()
        assert lic.status == LicenseStatus.ACTIVE
        assert lic.max_users == 50
        assert lic.valid_until == datetime(2027, 12, 31, 23, 59, 59)

    def test_existing_local_license_for_different_school_is_rejected(self, db_session):
        other = School(id="other-1", name="Other School", code="OTHER")
        db_session.add(other)
        db_session.add(
            License(
                key=KEY,
                license_type=LicenseType.MAIN,
                status=LicenseStatus.ACTIVE,
                school_id=other.id,
                valid_from=datetime(2025, 1, 1),
            )
        )
        db_session.commit()

        with _remote(VALID_REMOTE):
            out_school, message, http_status, _url = installer._verify_and_provision_from_authority(
                db_session, SCHOOL_CODE, KEY
            )

        assert out_school is None
        assert http_status == 409
        assert "does not belong" in message

    def test_provisioning_twice_does_not_create_a_second_licence(self, db_session):
        with _remote(VALID_REMOTE):
            installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)
            installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert db_session.query(School).count() == 1
        assert db_session.query(License).count() == 1

    def test_a_missing_expiry_leaves_the_local_expiry_empty(self, db_session):
        remote = {**VALID_REMOTE, "valid_until": None}
        with _remote(remote):
            installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        lic = db_session.query(License).filter(License.key == KEY).one()
        assert lic.valid_until is None
        assert lic.created_at is not None
        assert lic.valid_from is not None


class TestVerifyLicenseEndpoint:
    def test_calls_authority_even_for_localhost_and_omits_machine_fingerprint(self):
        with (
            patch("app.config.settings.license_server_url", "http://127.0.0.1:8002"),
            _remote(VALID_REMOTE) as mock_remote,
        ):
            resp = installer.installer_verify_license(
                installer.LicenseVerifyRequest(license_key=KEY, school_id=SCHOOL_CODE)
            )

        assert resp.valid is True
        assert resp.school_name == "Licence Test Academy"
        assert resp.max_users == 50
        kwargs = mock_remote.call_args.kwargs
        assert kwargs["license_key"] == KEY
        assert kwargs["school_code"] == SCHOOL_CODE
        assert "machine_fingerprint" not in kwargs

    @pytest.mark.parametrize(
        "error_code,expected_status,message",
        [
            ("missing_authority_url", 503, "License authority URL is not configured."),
            ("missing_sync_secret", 503, "SYNC_SECRET is not configured."),
            ("unreachable", 502, "Could not reach license authority at http://127.0.0.1:8002."),
            ("tls_error", 502, "TLS certificate verification failed."),
            ("auth_failed", 502, "License authority rejected authentication (HTTP 401)."),
            ("endpoint_not_found", 502, "License verification endpoint not found (HTTP 404)."),
            ("server_error", 502, "License authority returned HTTP 500."),
        ],
    )
    def test_transport_and_config_errors_raise_http_instead_of_local_fallback(
        self, error_code, expected_status, message
    ):
        remote = {
            "valid": False,
            "error_code": error_code,
            "transport_error": error_code != "auth_failed",
            "message": message,
        }
        with _remote(remote):
            with pytest.raises(HTTPException) as exc:
                installer.installer_verify_license(
                    installer.LicenseVerifyRequest(license_key=KEY, school_id=SCHOOL_CODE)
                )

        assert exc.value.status_code == expected_status
        assert exc.value.detail == message

    @pytest.mark.parametrize(
        "error_code,message",
        [
            ("unknown_key", "License key not found"),
            ("wrong_school", "License does not belong to this school"),
            ("expired", "License has expired"),
            ("suspended", "License has been suspended"),
            ("revoked", "License has been revoked"),
            ("already_bound", "License is already bound to another server (hardware fingerprint mismatch)."),
        ],
    )
    def test_policy_rejections_return_valid_false_with_exact_reason(self, error_code, message):
        remote = {
            "valid": False,
            "error_code": error_code,
            "transport_error": False,
            "message": message,
        }
        with _remote(remote):
            resp = installer.installer_verify_license(
                installer.LicenseVerifyRequest(license_key=KEY, school_id=SCHOOL_CODE)
            )

        assert resp.valid is False
        assert resp.message == message


class TestInitializeMainFullFlowEmptyDb:
    def test_full_flow_provisions_and_binds_using_real_hardware_fingerprint(self, db_session):
        remembered = []
        saved_identity = []
        with (
            patch.object(installer.server_identity, "is_already_registered", return_value=False),
            patch.object(installer.server_identity, "generate_server_id", return_value="SRV-TEST-0001"),
            patch.object(
                installer.server_identity,
                "save_server_identity",
                side_effect=lambda *args, **kw: saved_identity.append(args),
            ),
            patch.object(installer, "get_active_environment", return_value="docker"),
            patch.object(installer, "get_environment_fingerprint", return_value=REAL_FP),
            patch.object(installer, "bind_license_to_hardware") as mock_bind,
            patch.object(installer, "invalidate_license_cache") as mock_invalidate,
            patch.object(installer, "set_school_watermark") as mock_watermark,
            patch.object(installer, "watermark_seed_data"),
            patch("app.config.settings.control_center_url", ""),
            patch(
                "app.services.control_center_service.remember_control_center",
                side_effect=remembered.append,
            ),
            _remote(VALID_REMOTE) as mock_remote,
        ):
            # Step 1: preview verification (does not bind on authority)
            preview = installer.installer_verify_license(
                installer.LicenseVerifyRequest(license_key=KEY, school_id=SCHOOL_CODE)
            )
            assert preview.valid is True
            assert "machine_fingerprint" not in mock_remote.call_args.kwargs

            # Step 2: activation on empty DB (binds using real hardware fingerprint)
            resp = installer.installer_init_main(_main_req(), db=db_session)

        assert resp.success is True
        assert resp.server_id == "SRV-TEST-0001"
        assert resp.admin_email == "admin@lict9.edu"

        # Authority received the real fingerprint (never client's "installer-*" string).
        init_kwargs = mock_remote.call_args_list[1].kwargs
        assert init_kwargs["machine_fingerprint"] == REAL_FP
        assert init_kwargs["school_code"] == SCHOOL_CODE
        assert init_kwargs["environment"] == "docker"

        # DB contains School, License, ServerIdentity, and ADMIN User.
        school = db_session.query(School).one()
        assert school.code == SCHOOL_CODE
        assert school.name == "Licence Test Academy"
        assert school.is_setup_complete is True
        assert school.main_license_key == KEY

        lic = db_session.query(License).one()
        assert lic.school_id == school.id
        assert lic.status == LicenseStatus.ACTIVE

        identity = db_session.query(ServerIdentity).one()
        assert identity.server_id == "SRV-TEST-0001"
        assert identity.fingerprint_sha256 == REAL_FP

        admin = db_session.query(User).one()
        assert admin.email == "admin@lict9.edu"
        assert admin.school_id == school.id
        assert db_session.query(Role).filter(Role.id == admin.role_id).one().name == "ADMIN"

        # bind_license_to_hardware runs inside the same transaction (commit=False).
        mock_bind.assert_called_once_with(db_session, lic.id, commit=False)
        assert saved_identity == [("SRV-TEST-0001", "MAIN_SCHOOL", school.id)]
        mock_invalidate.assert_called_once()
        mock_watermark.assert_called_once_with(school.id, "Licence Test Academy")
        assert remembered == ["https://www.control.zenova.test"]

    @pytest.mark.parametrize(
        "remote_override,expected_status,expected_text",
        [
            (
                {
                    "valid": False,
                    "error_code": "missing_authority_url",
                    "transport_error": True,
                    "message": "License authority URL is not configured.",
                },
                503,
                "not configured",
            ),
            (
                {
                    "valid": False,
                    "error_code": "missing_sync_secret",
                    "transport_error": True,
                    "message": "SYNC_SECRET is not configured on this school server.",
                },
                503,
                "sync_secret",
            ),
            (
                {
                    "valid": False,
                    "error_code": "unreachable",
                    "transport_error": True,
                    "message": "Could not reach license authority at https://www.control.zenova.test.",
                },
                502,
                "could not reach",
            ),
            (
                {
                    "valid": False,
                    "error_code": "auth_failed",
                    "transport_error": False,
                    "message": "License authority rejected authentication (HTTP 401).",
                },
                502,
                "authentication",
            ),
            (
                {
                    "valid": False,
                    "error_code": "unknown_key",
                    "transport_error": False,
                    "message": "License key not found",
                },
                400,
                "not found",
            ),
            (
                {
                    "valid": False,
                    "error_code": "wrong_school",
                    "transport_error": False,
                    "message": "License does not belong to this school",
                },
                400,
                "does not belong",
            ),
            (
                {
                    "valid": False,
                    "error_code": "expired",
                    "transport_error": False,
                    "message": "License has expired",
                },
                400,
                "expired",
            ),
            (
                {
                    "valid": False,
                    "error_code": "already_bound",
                    "transport_error": False,
                    "message": "License is already bound to another server (hardware fingerprint mismatch).",
                },
                409,
                "already bound",
            ),
            (
                {**VALID_REMOTE, "license_type": "branch"},
                400,
                "main",
            ),
        ],
    )
    def test_rejected_activation_writes_no_rows(
        self, db_session, remote_override, expected_status, expected_text
    ):
        with (
            patch.object(installer.server_identity, "is_already_registered", return_value=False),
            patch.object(installer.server_identity, "save_server_identity") as mock_save,
            patch.object(installer, "get_active_environment", return_value="docker"),
            patch.object(installer, "get_environment_fingerprint", return_value=REAL_FP),
            _remote(remote_override),
        ):
            with pytest.raises(HTTPException) as exc:
                installer.installer_init_main(_main_req(), db=db_session)

        assert exc.value.status_code == expected_status
        assert expected_text in exc.value.detail.lower()
        assert db_session.query(School).count() == 0
        assert db_session.query(License).count() == 0
        assert db_session.query(ServerIdentity).count() == 0
        assert db_session.query(User).count() == 0
        mock_save.assert_not_called()

    def test_weak_password_fails_before_calling_authority(self, db_session):
        with (
            patch.object(installer.server_identity, "is_already_registered", return_value=False),
            _remote(VALID_REMOTE) as mock_remote,
        ):
            with pytest.raises(HTTPException) as exc:
                installer.installer_init_main(_main_req(admin_password="weak"), db=db_session)

        assert exc.value.status_code == 400
        mock_remote.assert_not_called()
        assert db_session.query(School).count() == 0

    def test_already_registered_server_fails_before_calling_authority(self, db_session):
        with (
            patch.object(installer.server_identity, "is_already_registered", return_value=True),
            _remote(VALID_REMOTE) as mock_remote,
        ):
            with pytest.raises(HTTPException) as exc:
                installer.installer_init_main(_main_req(), db=db_session)

        assert exc.value.status_code == 409
        mock_remote.assert_not_called()
