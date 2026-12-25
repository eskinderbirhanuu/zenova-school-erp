"""Regression tests for the P1 licence finding: status API leaked the raw key.

``GET /licenses/status/current`` must not return the raw licence key and must
report the live (not stale local) status after a remote suspend/revoke/expiry.
"""
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from app.models.license import LicenseStatus, LicenseType


def _record(**overrides):
    values = {
        "key": "ZNV-M-TEST-SECRET-KEY-ABCD",
        "license_type": LicenseType.MAIN,
        "status": LicenseStatus.ACTIVE,
        "valid_from": datetime.now(UTC) - timedelta(days=1),
        "valid_until": datetime.now(UTC) + timedelta(days=30),
        "max_users": 50,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


def _status(record, cached):
    from app.api.v1.endpoints import licenses as endpoints

    with patch.object(endpoints.license_service, "get_license_status", return_value=record), \
         patch("app.services.license_crypto.get_cached_license_status", return_value=cached):
        return endpoints.get_license_status(
            db=MagicMock(),
            current_user=SimpleNamespace(school_id="school-1"),
        )


def test_status_never_returns_the_raw_key():
    resp = _status(_record(), {"valid": True, "message": "License is valid (cloud verified)"})
    body = resp.model_dump()
    assert "key" not in body
    assert "ZNV-M-TEST-SECRET-KEY-ABCD" not in str(body)


def test_status_reports_active_when_valid():
    resp = _status(_record(), {"valid": True, "message": "License is valid (cloud verified)"})
    assert resp.status == "active"
    assert resp.valid is True
    assert resp.is_expired is False


@pytest.mark.parametrize(
    "cached_message, expected",
    [
        ("License revoked — contact ZENOVA", "revoked"),
        ("License suspended — contact ZENOVA", "suspended"),
        ("License expired — contact ZENOVA", "expired"),
    ],
)
def test_status_reports_live_state_not_the_stale_local_row(cached_message, expected):
    resp = _status(_record(), {"valid": False, "message": cached_message})
    assert resp.status == expected
    assert resp.valid is False
    assert resp.message == cached_message
