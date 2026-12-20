"""School-side enforcement of licence feature entitlements.

A licence with a feature set (base + QR, no NFC, no ID card) is valid but the
missing features stay OFF. A feature enabled later on the licence reaches the
school through the heartbeat (cache refresh) and the next verify.
"""
import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.models.license import License, LicenseStatus, LicenseType
from app.services import heartbeat_service as hb
from app.services.license_crypto import (
    restrict_flags_for_features,
    validate_license_at_startup,
)

BASE_QR = {"qr": True, "nfc": False, "id_card": False, "import": True}


def _license(**overrides) -> MagicMock:
    lic = MagicMock(spec=License)
    defaults = {
        "id": "lic-feat",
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


class TestRestrictFlags:
    def test_base_plan_blocks_nfc_and_id_card_but_allows_qr(self):
        flags = restrict_flags_for_features(BASE_QR)
        assert flags == {
            "restrict_nfc": True,
            "restrict_qr": False,
            "restrict_import": False,
            "restrict_id_card": True,
        }

    def test_missing_or_empty_features_is_legacy_all_allowed(self):
        for value in (None, {}, "not-a-dict"):
            flags = restrict_flags_for_features(value)
            assert flags == {
                "restrict_nfc": False,
                "restrict_qr": False,
                "restrict_import": False,
                "restrict_id_card": False,
            }

    def test_partial_feature_set_allows_unspecified_features(self):
        flags = restrict_flags_for_features({"nfc": False})
        assert flags["restrict_nfc"] is True
        assert flags["restrict_qr"] is False
        assert flags["restrict_id_card"] is False


class TestCloudVerifyFeatures:
    def test_valid_licence_with_plan_features_keeps_missing_features_off(self):
        lic = _license()
        db = _db(lic)
        remote = {"valid": True, "features": BASE_QR}

        with patch("app.services.license_crypto._can_reach_license_server", return_value=True), \
             patch("app.services.license_crypto.get_environment_fingerprint", return_value="fp"), \
             patch("app.services.license_crypto._verify_cloud_license", return_value=remote):
            result = validate_license_at_startup(db)

        assert result["valid"] is True
        assert result["restrict_nfc"] is True
        assert result["restrict_id_card"] is True
        assert result["restrict_qr"] is False
        assert result["restrict_import"] is False
        assert result["features"] == BASE_QR

    def test_valid_licence_without_features_allows_everything(self):
        lic = _license()
        db = _db(lic)
        remote = {"valid": True}

        with patch("app.services.license_crypto._can_reach_license_server", return_value=True), \
             patch("app.services.license_crypto.get_environment_fingerprint", return_value="fp"), \
             patch("app.services.license_crypto._verify_cloud_license", return_value=remote):
            result = validate_license_at_startup(db)

        assert result["valid"] is True
        assert result["restrict_nfc"] is False
        assert result["restrict_qr"] is False
        assert result["restrict_id_card"] is False
        assert result["restrict_import"] is False

    def test_enabling_nfc_on_the_licence_lifts_the_restriction(self):
        lic = _license()
        db = _db(lic)
        remote = {"valid": True, "features": {**BASE_QR, "nfc": True}}

        with patch("app.services.license_crypto._can_reach_license_server", return_value=True), \
             patch("app.services.license_crypto.get_environment_fingerprint", return_value="fp"), \
             patch("app.services.license_crypto._verify_cloud_license", return_value=remote):
            result = validate_license_at_startup(db)

        assert result["valid"] is True
        assert result["restrict_nfc"] is False
        assert result["restrict_id_card"] is True
        assert result["restrict_qr"] is False


class _FakeRedis:
    def __init__(self, cached=None):
        self.store = {"license:status": cached} if cached else {}
        self.deleted = []

    def get(self, key):
        return self.store.get(key)

    def setex(self, key, ttl, value):
        self.store[key] = value

    def delete(self, key):
        self.deleted.append(key)
        self.store.pop(key, None)


class _DB:
    def __init__(self, identity=None):
        self.identity = identity

    def query(self, model):
        return self

    def filter(self, *a, **k):
        return self

    def first(self):
        return self.identity

    def commit(self):
        pass


class TestHeartbeatFeatures:
    def test_changed_feature_set_clears_the_cached_licence_status(self):
        cached = json.dumps({"valid": True, "features": BASE_QR, "restrict_nfc": True})
        redis = _FakeRedis(cached)
        with patch.object(hb, "get_redis", return_value=redis):
            hb.apply_remote_control(_DB(), {"control": {"suspend": False}, "features": {**BASE_QR, "nfc": True}})
        assert redis.deleted == ["license:status"]

    def test_same_feature_set_keeps_the_cache(self):
        redis = _FakeRedis(json.dumps({"valid": True, "features": BASE_QR}))
        with patch.object(hb, "get_redis", return_value=redis):
            hb.apply_remote_control(_DB(), {"control": {"suspend": False}, "features": BASE_QR})
        assert redis.deleted == []

    def test_missing_cache_is_cleared_when_features_arrive(self):
        redis = _FakeRedis(None)
        with patch.object(hb, "get_redis", return_value=redis):
            hb.apply_remote_control(_DB(), {"control": {"suspend": False}, "features": BASE_QR})
        assert redis.deleted == ["license:status"]

    def test_suspend_still_locks_regardless_of_features(self):
        redis = _FakeRedis(None)
        with patch.object(hb, "get_redis", return_value=redis):
            hb.apply_remote_control(
                _DB(SimpleNamespace(remote_suspend=True)),
                {"control": {"suspend": True, "message": "License suspended — contact ZENOVA"}, "features": BASE_QR},
            )
        locked = json.loads(redis.store["license:status"])
        assert locked["valid"] is False
        assert locked["restrict_nfc"] is True
        assert locked["restrict_qr"] is True


class TestFeatureGate:
    """The API gate must enforce the licence's feature set, not only view-only.

    Found in the two-machine run: the standard plan (nfc=false) still let
    POST /api/v1/nfc/validate answer 200 on the activated school because
    require_licensed_feature only looked at `valid`.
    """

    @staticmethod
    def _run(status, feature="nfc"):
        import asyncio

        from app.core.auth_deps import require_licensed_feature

        with patch("app.services.license_crypto.get_cached_license_status", return_value=status):
            return asyncio.run(require_licensed_feature(feature)(SimpleNamespace(id="u1")))

    def test_valid_licence_without_the_feature_blocks_the_endpoint(self):
        import pytest

        from app.core.exceptions import ForbiddenException

        status = {"valid": True, "features": BASE_QR, "restrict_nfc": True, "restrict_qr": False}
        with pytest.raises(ForbiddenException) as exc:
            self._run(status, "nfc")
        assert "nfc" in str(exc.value.detail).lower()
        assert "plan" in str(exc.value.detail).lower()

    def test_valid_licence_with_the_feature_allows_the_endpoint(self):
        status = {"valid": True, "features": BASE_QR, "restrict_nfc": True, "restrict_qr": False}
        user = self._run(status, "qr")
        assert user.id == "u1"

    def test_offline_grace_keeps_working_despite_restrict_flags(self):
        # The offline-grace status carries `valid: True` and legacy restrict flags
        # but no `features` key: the school keeps working during the grace period.
        status = {
            "valid": True, "restrict_nfc": True, "restrict_qr": True,
            "restrict_import": True, "restrict_id_card": True,
            "message": "License valid offline (15 days remaining, docker)",
        }
        assert self._run(status, "nfc").id == "u1"

    def test_invalid_licence_still_answers_view_only_mode(self):
        import pytest

        from app.core.exceptions import ForbiddenException

        status = {"valid": False, "restrict_nfc": True, "message": "License has expired"}
        with pytest.raises(ForbiddenException) as exc:
            self._run(status, "nfc")
        assert "view only mode" in str(exc.value.detail).lower()

    def test_legacy_licence_without_features_allows_everything(self):
        status = {"valid": True, "features": {}, "restrict_nfc": False, "restrict_qr": False}
        assert self._run(status, "nfc").id == "u1"


class TestConfigFeatures:
    def test_base_plan_reports_nfc_and_qr_off_in_config(self):
        from app.api.v1.endpoints.features import get_features

        status = {"valid": True, "restrict_nfc": True, "restrict_qr": False}
        with patch("app.services.license_crypto.get_cached_license_status", return_value=status):
            features = get_features()
        assert features["nfc"] is False
        assert features["qr"] is True

    def test_enabled_plan_reports_both_on(self):
        from app.api.v1.endpoints.features import get_features

        status = {"valid": True, "restrict_nfc": False, "restrict_qr": False}
        with patch("app.services.license_crypto.get_cached_license_status", return_value=status):
            features = get_features()
        assert features["nfc"] is True
        assert features["qr"] is True
