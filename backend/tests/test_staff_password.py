"""Regression tests for the secure staff-password fix (BUG_REPORT #2).

The old endpoint fell back to the predictable default password "changeme123".
The fix generates a cryptographically secure temporary password, returns it
once to the creating DIRECTOR, and never echoes an explicitly supplied one.
"""
from unittest.mock import MagicMock, patch

from app.api.v1.endpoints.staff import create_staff
from app.schemas.staff import StaffCreate


def _make_user(school_id="school-1"):
    user = MagicMock()
    user.is_superuser = False
    user.school_id = school_id
    user.branch_id = None
    user.id = "director-1"
    return user


def _fake_result():
    profile = MagicMock()
    profile.id = "profile-1"
    profile.staff_id = "STF-0001"
    profile.user_id = "user-1"
    profile.department = None
    profile.employment_date = None
    user = MagicMock()
    user.full_name = "Test Staff"
    user.email = "staff@test.school"
    user.phone = "+251900000000"
    user.photo_url = None
    user.is_active = True
    user.created_at = __import__("datetime").datetime(2026, 10, 2)
    return {"profile": profile, "user": user}


def _run(password=None):
    data = StaffCreate(
        full_name="Test Staff",
        email="staff@test.school",
        phone="+251900000000",
        role_name="REGISTRAR",
        password=password,
    )
    with (
        patch("app.api.v1.endpoints.staff.staff_service.create_staff", return_value=_fake_result()) as svc,
        patch("app.api.v1.endpoints.staff.id_service.generate_id", return_value="STF-0001"),
    ):
        response = create_staff(data=data, db=MagicMock(), current_user=_make_user(), include_deleted=False)
    return response, svc


def test_missing_password_gets_a_secure_temporary_password():
    response, svc = _run()
    passed = svc.call_args.kwargs["password"]
    # Never the old predictable default; long enough to resist brute force.
    assert passed != "changeme123"
    assert len(passed) >= 16
    assert response.temporary_password == passed


def test_generated_passwords_are_unique_and_unpredictable():
    seen = set()
    for _ in range(5):
        response, svc = _run()
        seen.add(svc.call_args.kwargs["password"])
    assert len(seen) == 5


def test_explicit_password_is_not_echoed_in_response():
    response, svc = _run(password="s3cure-passphrase")
    assert svc.call_args.kwargs["password"] == "s3cure-passphrase"
    assert response.temporary_password is None
