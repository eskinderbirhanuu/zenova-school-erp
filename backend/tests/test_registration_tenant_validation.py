"""ZEN-006 — public `/auth/register` must not seed arbitrary tenants.

Before this fix the endpoint forwarded caller-supplied `school_id`/`branch_id`
verbatim: a valid-but-foreign school id created an unverified account inside
any existing tenant, and a bogus id reached the users.school_id FK and 500ed.
Now the school must exist and be active and — when a branch is given — that
branch must belong to the same school. Portal data access remains gated by the
parent-guardian / student-account linkage; these tests only pin the tenant
integrity validation itself.
"""
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from datetime import datetime, UTC

import pytest
from fastapi import HTTPException

CREATE_USER_PATH = "app.api.v1.endpoints.auth.auth_service.create_user"


def _request():
    request = MagicMock()
    request.client.host = "10.0.0.7"
    request.headers.get.return_value = "TestAgent/1"
    return request


def _make_school(id="sch-1", is_active=True):
    school = MagicMock()
    school.id = id
    school.is_active = is_active
    return school


def _make_branch(id="br-1", school_id="sch-1"):
    branch = MagicMock()
    branch.id = id
    branch.school_id = school_id
    return branch


def _make_user(school_id="sch-1"):
    """A pydantic-safe user object the endpoint serialises into UserResponse.

    register() builds its response from explicit attribute reads, so the mock
    must carry real values — a bare MagicMock fails str/bool validation.
    """
    return SimpleNamespace(
        id="u-1",
        email="newparent@zenova.app",
        full_name="Test Parent",
        phone=None,
        is_active=False,
        is_superuser=False,
        is_view_only=False,
        role_id=None,
        school_id=school_id,
        branch_id=None,
        created_at=datetime.now(UTC),
    )


def _db(school=None, branch=None, existing_user=None, has_school=False, has_branch=False):
    """Session whose query()s follow register() order: School (if school_id),
    Branch (if branch_id), User-by-email (duplicate check)."""
    db = MagicMock()

    school_q = MagicMock()
    school_q.filter.return_value.first.return_value = school
    branch_q = MagicMock()
    branch_q.filter.return_value.first.return_value = branch
    user_q = MagicMock()
    user_q.filter.return_value.first.return_value = existing_user

    queries = []
    if has_school:
        queries.append(school_q)
    if has_branch:
        queries.append(branch_q)
    queries.append(user_q)
    db.query.side_effect = queries
    return db


def _register(db, **overrides):
    from app.api.v1.endpoints.auth import register
    from app.schemas.auth import RegisterRequest

    data = RegisterRequest(
        email="newparent@zenova.app",
        password="Str0ng!Passphrase",
        full_name="Test Parent",
        school_id=overrides.pop("school_id", None),
        branch_id=overrides.pop("branch_id", None),
        **overrides,
    )
    return register(request=_request(), data=data, db=db, _ip="10.0.0.7")


    return fail


class TestRegistrationTenantValidation:
    def test_valid_school_is_accepted(self):
        db = _db(school=_make_school(), has_school=True)
        with patch(
            "app.core.security.validate_password_strength", return_value=(True, "")
        ), patch(
            "app.api.v1.endpoints.auth.auth_service.get_user_by_email", return_value=None
        ), patch(
            "app.api.v1.endpoints.auth.auth_service.create_user"
        ) as create_user, patch(
            "app.api.v1.endpoints.auth.auth_service.log_login_audit"
        ), patch(
            "app.api.v1.endpoints.auth.auth_service.get_user_role_name", return_value="PARENT"
        ), patch(
            "app.api.v1.endpoints.auth.get_client_ip", return_value="10.0.0.7"
        ), patch(
            "app.api.v1.endpoints.auth.get_user_agent", return_value="agent"
        ):
            create_user.return_value = _make_user()
            _register(db, school_id="sch-1")
            _, kwargs = create_user.call_args
            assert kwargs.get("school_id") == "sch-1"

    def test_unknown_school_is_rejected_without_creating_a_user(self):
        db = _db(school=None, has_school=True)
        with patch(
            "app.core.security.validate_password_strength", return_value=(True, "")
        ), patch(CREATE_USER_PATH, side_effect=AssertionError("create_user must not be called")):
            with pytest.raises(HTTPException) as exc:
                _register(db, school_id="nope")
        assert exc.value.status_code == 400
        assert "not found" in str(exc.value.detail).lower()

    def test_inactive_school_is_rejected(self):
        db = _db(school=_make_school(is_active=False), has_school=True)
        with patch(
            "app.core.security.validate_password_strength", return_value=(True, "")
        ), patch(CREATE_USER_PATH, side_effect=AssertionError("create_user must not be called")):
            with pytest.raises(HTTPException) as exc:
                _register(db, school_id="sch-1")
        assert exc.value.status_code == 400

    def test_branch_from_other_school_is_rejected(self):
        db = _db(school=_make_school("sch-1"), branch=_make_branch("br-1", school_id="sch-OTHER"), has_school=True, has_branch=True)
        with patch(
            "app.core.security.validate_password_strength", return_value=(True, "")
        ), patch(CREATE_USER_PATH, side_effect=AssertionError("create_user must not be called")):
            with pytest.raises(HTTPException) as exc:
                _register(db, school_id="sch-1", branch_id="br-1")
        assert exc.value.status_code == 400

    def test_branch_without_school_is_rejected(self):
        db = _db(school=None, branch=_make_branch(), has_branch=True)
        with patch(
            "app.core.security.validate_password_strength", return_value=(True, "")
        ), patch(CREATE_USER_PATH, side_effect=AssertionError("create_user must not be called")):
            with pytest.raises(HTTPException) as exc:
                _register(db, branch_id="br-1")
        assert exc.value.status_code == 400

    def test_no_school_at_all_still_registers(self):
        """No school_id at all keeps the pre-existing onboarding behaviour (the
        account is simply school-less and gains no portal data)."""
        db = _db(school=None, has_school=True)
        with patch(
            "app.core.security.validate_password_strength", return_value=(True, "")
        ), patch(
            "app.api.v1.endpoints.auth.auth_service.get_user_by_email", return_value=None
        ), patch(
            "app.api.v1.endpoints.auth.auth_service.create_user"
        ) as create_user, patch(
            "app.api.v1.endpoints.auth.auth_service.log_login_audit"
        ), patch(
            "app.api.v1.endpoints.auth.auth_service.get_user_role_name", return_value="PARENT"
        ), patch(
            "app.api.v1.endpoints.auth.get_client_ip", return_value="10.0.0.7"
        ), patch(
            "app.api.v1.endpoints.auth.get_user_agent", return_value="agent"
        ):
            create_user.return_value = _make_user(school_id=None)
            _register(db)
            _, kwargs = create_user.call_args
            assert kwargs.get("school_id") is None
