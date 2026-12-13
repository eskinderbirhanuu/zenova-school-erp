"""Licence lifecycle scenarios found by running the real system.

Covers the cases that were never exercised end to end before:
  * an expired licence drops to view-only and reads still work,
  * a renewal recorded at the authority reaches the school,
  * a rolled-back clock does not revive an expired licence,
  * a cloned machine is detected through the hardware binding,
  * the licence's seat count stops one more account.
"""
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest

from app.models.license import License, LicenseStatus, LicenseType


def _license(**overrides) -> MagicMock:
    lic = MagicMock(spec=License)
    defaults = {
        "id": "lic-1",
        "key": "ZNV-M-abcdefghijklmnopqrstuvwxyz1234567890ABCD-1234ABCD",
        "license_type": LicenseType.MAIN,
        "status": LicenseStatus.ACTIVE,
        "school_id": "school-1",
        "valid_from": datetime.now(UTC) - timedelta(days=30),
        "valid_until": datetime.now(UTC) + timedelta(days=30),
        "max_users": 50,
        "machine_fingerprint": None,
        "hardware_id": None,
        "tpm_sealed_data": None,
        "runtime_environment": "docker",
        "offline_grace_start": None,
        "last_online_validation": datetime.now(UTC),
    }
    for key, value in {**defaults, **overrides}.items():
        setattr(lic, key, value)
    return lic


def _db(lic: MagicMock) -> MagicMock:
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = lic
    return db


class TestExpiredLicence:
    def test_expired_licence_is_view_only(self):
        from app.services.license_crypto import validate_license_at_startup

        lic = _license(valid_until=datetime.now(UTC) - timedelta(days=1))
        db = _db(lic)

        with patch("app.services.license_crypto.verify_license_remote", return_value=None):
            result = validate_license_at_startup(db)

        assert result["valid"] is False
        assert result["restrict_nfc"] and result["restrict_qr"] and result["restrict_import"]
        assert "expired" in result["message"].lower()
        assert lic.status == LicenseStatus.EXPIRED

    def test_renewed_licence_recovers_from_the_authority(self):
        """A renewal in the Control Center never reached the school's own row."""
        from app.services.license_crypto import validate_license_at_startup

        new_expiry = datetime.now(UTC) + timedelta(days=365)
        lic = _license(
            valid_until=datetime.now(UTC) - timedelta(days=2),
            status=LicenseStatus.EXPIRED,
        )
        db = _db(lic)
        remote = {"valid": True, "valid_until": new_expiry.isoformat(), "max_users": 800}

        with patch("app.services.license_crypto.verify_license_remote", return_value=remote):
            result = validate_license_at_startup(db)

        assert result["valid"] is True
        assert result["restrict_nfc"] is False
        assert "renewed" in result["message"].lower()
        assert lic.status == LicenseStatus.ACTIVE
        assert lic.max_users == 800
        assert lic.valid_until.day == new_expiry.day

    def test_a_row_already_marked_expired_can_be_renewed(self):
        """The old query only looked at ACTIVE rows, so a renewal never revived one."""
        from app.services.license_crypto import validate_license_at_startup

        lic = _license(
            valid_until=datetime.now(UTC) - timedelta(days=3),
            status=LicenseStatus.EXPIRED,
        )
        db = MagicMock()
        # No ACTIVE row; the EXPIRED one is what the validator must revive.
        db.query.return_value.filter.return_value.first.return_value = None
        db.query.return_value.filter.return_value.order_by.return_value.first.return_value = lic
        remote = {"valid": True, "valid_until": (datetime.now(UTC) + timedelta(days=300)).isoformat()}

        with patch("app.services.license_crypto.verify_license_remote", return_value=remote):
            result = validate_license_at_startup(db)

        assert result["valid"] is True
        assert lic.status == LicenseStatus.ACTIVE

    def test_authority_rejection_still_expires(self):
        from app.services.license_crypto import validate_license_at_startup

        lic = _license(valid_until=datetime.now(UTC) - timedelta(days=2))
        db = _db(lic)

        with patch(
            "app.services.license_crypto.verify_license_remote",
            return_value={"valid": False, "message": "License has expired"},
        ):
            result = validate_license_at_startup(db)

        assert result["valid"] is False
        assert lic.status == LicenseStatus.EXPIRED


class TestClockRollback:
    def test_clock_behind_last_check_is_detected(self):
        from app.services.license_crypto import clock_rollback_detected

        lic = _license(last_online_validation=datetime.now(UTC) + timedelta(days=3))

        assert clock_rollback_detected(lic) is True

    def test_small_clock_drift_is_tolerated(self):
        from app.services.license_crypto import clock_rollback_detected

        lic = _license(last_online_validation=datetime.now(UTC) + timedelta(hours=2))

        assert clock_rollback_detected(lic) is False

    def test_naive_timestamp_is_handled(self):
        from app.services.license_crypto import clock_rollback_detected

        lic = _license(last_online_validation=(datetime.now(UTC) + timedelta(days=5)).replace(tzinfo=None))

        assert clock_rollback_detected(lic) is True

    def test_startup_refuses_an_expired_licence_after_rollback(self):
        from app.services.license_crypto import validate_license_at_startup

        lic = _license(
            valid_until=datetime.now(UTC) - timedelta(days=400),
            last_online_validation=datetime.now(UTC) + timedelta(days=30),
        )
        db = _db(lic)

        result = validate_license_at_startup(db)

        assert result["valid"] is False
        assert "clock" in result["message"].lower()

    def test_startup_accepts_a_normal_clock(self):
        from app.services.license_crypto import validate_license_at_startup

        lic = _license(last_online_validation=datetime.now(UTC) - timedelta(hours=1))
        db = _db(lic)

        result = validate_license_at_startup(db)

        assert "clock" not in result["message"].lower()


class TestAuthorityFingerprint:
    def test_startup_sends_the_stable_environment_fingerprint(self):
        """The 8-component hash changes on every reboot, so the authority rejected
        a correct school with "Hardware fingerprint mismatch" after a restart."""
        from app.services.license_crypto import (
            encode_hardware_components,
            validate_license_at_startup,
        )

        lic = _license(
            machine_fingerprint="hash",
            hardware_id=encode_hardware_components({"machine_id": "mid"}),
        )
        db = _db(lic)
        captured = {}

        def _fake_cloud(key, fingerprint, **kwargs):
            captured["fingerprint"] = fingerprint
            return {"valid": True}

        with patch(
            "app.services.license_crypto._collect_fingerprint_components",
            return_value={"machine_id": "mid"},
        ), patch(
            "app.services.license_crypto._can_reach_license_server", return_value=True
        ), patch(
            "app.services.license_crypto.get_environment_fingerprint", return_value="stable-env-fp"
        ), patch(
            "app.services.license_crypto._verify_cloud_license", side_effect=_fake_cloud
        ):
            result = validate_license_at_startup(db)

        assert result["valid"] is True
        assert captured["fingerprint"] == "stable-env-fp"

    def test_legacy_fingerprint_is_retried_once(self):
        """An authority that pinned the old 8-component hash must not lock the school."""
        from app.services import license_crypto as lc

        seen = []

        def _fake_remote(**kwargs):
            seen.append(kwargs["machine_fingerprint"])
            if kwargs["machine_fingerprint"] == "legacy-fp":
                return {"valid": True, "valid_until": "2028-01-01T00:00:00"}
            return {"valid": False, "message": "Hardware fingerprint mismatch"}

        with patch("app.services.license_crypto.verify_license_remote", side_effect=_fake_remote), \
             patch("app.services.license_crypto.get_machine_fingerprint", return_value="legacy-fp"):
            result = lc._verify_cloud_license("KEY", "stable-fp", environment="docker")

        assert result["valid"] is True
        assert seen == ["stable-fp", "legacy-fp"]

    def test_a_real_policy_rejection_stays_rejected(self):
        from app.services import license_crypto as lc

        with patch(
            "app.services.license_crypto.verify_license_remote",
            return_value={"valid": False, "message": "License has been suspended"},
        ), patch("app.services.license_crypto.get_machine_fingerprint", return_value="legacy-fp"):
            result = lc._verify_cloud_license("KEY", "stable-fp", environment="docker")

        assert result["valid"] is False
        assert result["policy_rejected"] is True


class TestCloneDetection:
    def test_cloned_machine_is_locked(self):
        """A copied disk runs on different hardware -> licence-gated features lock."""
        from app.services.license_crypto import encode_hardware_components, validate_license_at_startup
        from app.models.device_change_request import DeviceChangeRequest

        stored = encode_hardware_components({"machine_id": "original-machine-id"})
        lic = _license(machine_fingerprint="hash", hardware_id=stored)
        db = _db(lic)

        with patch(
            "app.services.license_crypto._collect_fingerprint_components",
            return_value={"machine_id": "copied-to-another-machine"},
        ), patch("app.services.device_review_service._notify_super_admins"):
            result = validate_license_at_startup(db)

        assert result["valid"] is False
        assert result["restrict_nfc"] is True
        assert "hardware changed" in result["message"].lower()
        assert "device_change_request_id" in result
        db.add.assert_called()  # the request row is queued for review
        assert db.add.call_args_list  # sanity: a DeviceChangeRequest was added
        assert isinstance(db.add.call_args_list[0].args[0], DeviceChangeRequest)

    def test_matching_hardware_is_not_locked(self):
        from app.services.license_crypto import encode_hardware_components, validate_license_at_startup

        stored = encode_hardware_components({"machine_id": "same-machine-id"})
        lic = _license(machine_fingerprint="hash", hardware_id=stored)
        db = _db(lic)

        with patch(
            "app.services.license_crypto._collect_fingerprint_components",
            return_value={"machine_id": "same-machine-id"},
        ), patch("app.services.license_crypto._can_reach_license_server", return_value=False):
            result = validate_license_at_startup(db)

        assert result["valid"] is True


class TestNfcUnknownCard:
    def test_an_unknown_card_is_a_structured_rejection(self):
        """`POST /nfc/validate` answered 500 for a card that is not registered."""
        from app.schemas.nfc import NFCValidateResponse

        resp = NFCValidateResponse(**{"valid": False, "message": "NFC card not found"})

        assert resp.valid is False
        assert resp.status is None


class TestSeatLimit:
    def _db(self, licence, count):
        class _Query:
            def __init__(self, value):
                self.value = value

            def filter(self, *args, **kwargs):
                return self

            def order_by(self, *args, **kwargs):
                return self

            def first(self):
                return self.value

            def count(self):
                return self.value

        class _DB:
            def __init__(self):
                self.licence = licence
                self.count = count

            def query(self, model):
                from app.models.user import User

                return _Query(self.count if model is User else self.licence)

        return _DB()

    def test_full_licence_refuses_one_more_account(self):
        from app.core.exceptions import ConflictException
        from app.services.seat_limit import assert_seat_available

        with pytest.raises(ConflictException) as err:
            assert_seat_available(self._db(_license(max_users=3), 3), "school-1")

        assert "seat limit" in str(err.value).lower()

    def test_seat_left_is_allowed(self):
        from app.services.seat_limit import assert_seat_available

        assert_seat_available(self._db(_license(max_users=3), 2), "school-1")

    def test_licence_without_seat_count_is_unlimited(self):
        from app.services.seat_limit import assert_seat_available

        assert_seat_available(self._db(_license(max_users=None), 10_000), "school-1")

    def test_staff_creation_stops_at_the_limit(self):
        from app.core.exceptions import ConflictException
        from app.services import staff_service

        db = MagicMock()
        db.query.return_value.filter.return_value.first.side_effect = [None, MagicMock()]

        with patch(
            "app.services.seat_limit.assert_seat_available",
            side_effect=ConflictException("Seat limit reached: 50 of 50 accounts are in use."),
        ):
            with pytest.raises(ConflictException):
                staff_service.create_staff(
                    db=db, staff_id="STF-1", full_name="Seat Probe",
                    email="probe@school.example", phone="+251911000000",
                    role_name="REGISTRAR", password="Str0ng-Passw0rd!", school_id="school-1",
                )

        db.add.assert_not_called()

    def test_teacher_creation_stops_at_the_limit(self):
        from app.core.exceptions import ConflictException
        from app.services import teacher_service

        db = MagicMock()
        # (1) the email lookup finds nothing, (2) the TEACHER role exists.
        db.query.return_value.filter.return_value.first.side_effect = [None, MagicMock()]

        with patch(
            "app.services.seat_limit.assert_seat_available",
            side_effect=ConflictException("Seat limit reached"),
        ):
            with pytest.raises(ConflictException):
                teacher_service.create_teacher(
                    db=db, teacher_id="TCH-1", full_name="Seat Probe",
                    email="probe2@school.example", phone="+251911000001",
                    password="Str0ng-Passw0rd!", school_id="school-1",
                )

        db.add.assert_not_called()
