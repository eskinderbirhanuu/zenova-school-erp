"""A Control Center school must be installable on a fresh school server.

The school is registered and licensed in the Control Center, then installed with
only its school code and licence key. A fresh server has neither a school row nor
a licence row, and the installer used to answer "School not found" / "License key
not found" — the two systems were not actually connected.

`_provision_from_authority` now asks the authority that issued the key for the
licence facts (type, expiry, seats, school name) and writes both rows, so the
normal install steps can run.
"""
from datetime import datetime
from unittest.mock import patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.v1.endpoints import installer
from app.database import Base
from app.models.license import License, LicenseStatus, LicenseType
from app.models.school import School

SCHOOL_CODE = "LICT9"
KEY = "ZNV-M-4R5deM1v5bZRqHdSdSDdxxm2bXJzLcpV79PbBg6VBMAV-8348078D"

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
}


def _remote(result):
    return patch.object(installer, "verify_license_remote", return_value=result)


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
        """The install step verifies locally straight afterwards — it must pass."""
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
        remote = {"valid": False, "message": "License has been suspended"}
        with _remote(remote):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert school is None
        assert message == "License has been suspended"
        assert db_session.query(School).count() == 0

    def test_an_unreachable_authority_says_so_instead_of_guessing(self, db_session):
        with _remote(None):
            school, message = installer._provision_from_authority(db_session, SCHOOL_CODE, KEY)

        assert school is None
        assert "unreachable" in message.lower()
        assert db_session.query(License).count() == 0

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
