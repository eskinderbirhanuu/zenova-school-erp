"""Regression tests: runtime cloud verification must send the school code.

Symptom: a school installed from the Control Center (LICENSE_SERVER_URL points
at the Control Center) passed installer verify, then every runtime cloud check
was rejected by ``/api/v1/licenses/validate-public`` with "License does not
belong to this school" because the runtime call sent no school_code/school_id.
The school silently fell back to offline grace and the licence server never
pinned the machine fingerprint.
"""
from types import SimpleNamespace
from unittest.mock import patch

from app.services import license_crypto as lc


class TestRuntimeVerifySendsSchoolCode:
    def test_cloud_verify_forwards_school_code_to_authority(self):
        captured = {}

        def _fake_remote(**kwargs):
            captured.update(kwargs)
            return {"valid": True, "message": "ok"}

        with patch("app.services.license_crypto.verify_license_remote", side_effect=_fake_remote):
            result = lc._verify_cloud_license(
                "ZNV-KEY", "stable-fp", environment="docker", school_code="TS1-001"
            )

        assert result["valid"] is True
        assert captured["school_code"] == "TS1-001"
        assert captured["school_id"] == "TS1-001"
        assert captured["machine_fingerprint"] == "stable-fp"

    def test_resolve_school_code_prefers_server_identity(self):
        db = SimpleNamespace(query=None)
        with patch(
            "app.core.server_identity.get_server_identity",
            return_value={"server_code": "x", "school_code": "TS1-001"},
        ):
            assert lc._resolve_school_code(db, SimpleNamespace(school_id="uuid")) == "TS1-001"

    def test_resolve_school_code_falls_back_to_none_without_identity(self):
        with patch("app.core.server_identity.get_server_identity", return_value=None):
            assert lc._resolve_school_code(None, SimpleNamespace(school_id=None)) is None

    def test_refresh_from_authority_sends_school_code(self):
        captured = {}

        def _fake_remote(**kwargs):
            captured.update(kwargs)
            return {"valid": False, "message": "no"}

        lic = SimpleNamespace(
            key="ZNV-KEY", runtime_environment="docker", school_id=None,
        )
        with patch("app.services.license_crypto.verify_license_remote", side_effect=_fake_remote), \
             patch("app.services.license_crypto._resolve_school_code", return_value="TS1-001"):
            assert lc.refresh_license_from_authority(SimpleNamespace(), lic) is False
        assert captured["school_code"] == "TS1-001"
        assert captured["school_id"] == "TS1-001"
