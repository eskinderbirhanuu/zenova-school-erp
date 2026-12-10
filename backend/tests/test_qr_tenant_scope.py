"""Regression tests for authenticated, school-scoped QR validation."""
from datetime import date
import inspect
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.params import Depends

from app.api.v1.deps import get_current_user
from app.api.v1.endpoints import qr as qr_endpoint
from app.api.v1.endpoints import scanner as scanner_endpoint
from app.schemas.qr import QRValidateResponse
from app.services import qr_service


def _user(school_id: str | None):
    user = MagicMock()
    user.id = "user-1"
    user.school_id = school_id
    return user


def test_qr_validation_route_requires_authenticated_user():
    dependency = inspect.signature(qr_endpoint.validate_qr).parameters["current_user"].default

    assert isinstance(dependency, Depends)
    assert dependency.dependency is get_current_user


def test_qr_validation_route_passes_callers_school_to_service():
    db = MagicMock()
    user = _user("school-1")
    payload = {"valid": False, "message": "QR code not found"}

    with patch.object(qr_endpoint.qr_service, "validate_qr", return_value=payload) as validate:
        result = qr_endpoint.validate_qr(uuid="qr-uuid", db=db, current_user=user)

    validate.assert_called_once_with(db, "qr-uuid", "school-1")
    assert isinstance(result, QRValidateResponse)
    assert result.valid is False


def test_qr_service_filters_by_school_and_returns_generic_not_found():
    db = MagicMock()
    query = MagicMock()
    query.filter.return_value = query
    query.first.return_value = None
    db.query.return_value = query

    result = qr_service.validate_qr(db, "foreign-qr-uuid", "school-1")

    assert result == {"valid": False, "message": "QR code not found"}
    conditions = tuple(map(str, query.filter.call_args.args))
    assert any("qr_codes.uuid" in condition for condition in conditions)
    assert any("qr_codes.school_id" in condition for condition in conditions)


def test_qr_service_fails_closed_without_school_context():
    db = MagicMock()

    result = qr_service.validate_qr(db, "qr-uuid", None)

    assert result == {"valid": False, "message": "QR code not found"}
    db.query.assert_not_called()


def test_attendance_scanner_scopes_qr_validation_to_callers_school():
    db = MagicMock()
    user = _user("school-1")
    request = scanner_endpoint.ScanAttendanceRequest(
        qr_uuid="foreign-qr-uuid", date=date(2026, 10, 24)
    )
    not_found = {"valid": False, "message": "QR code not found"}

    with patch.object(scanner_endpoint.qr_service, "validate_qr", return_value=not_found) as validate:
        with pytest.raises(HTTPException) as exc:
            scanner_endpoint.scan_qr_attendance(data=request, db=db, current_user=user)

    validate.assert_called_once_with(db, "foreign-qr-uuid", "school-1")
    assert exc.value.status_code == 400
