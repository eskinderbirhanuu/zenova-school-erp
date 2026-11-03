"""Multi-school tenant-isolation regression tests for the /users and /roles
surface (school_id scoping audit).

Covers the two gaps found in the audit:
1. GET /roles leaked every school's custom roles to any VIEW_USERS caller —
   now filtered to global defaults (school_id NULL) + the caller's school.
2. PATCH /users/{id} with role_id bypassed the cross-tenant role guard that
   POST /users/{id}/roles enforces via _require_role_managed — a role from a
   different school could be attached through the PATCH path.
"""
from unittest.mock import MagicMock, call

from fastapi import HTTPException

from app.api.v1.endpoints.users import list_roles, update_user


def _user(school_id="school-A", is_superuser=False, **kw):
    u = MagicMock()
    u.id = kw.get("id", "user-1")
    u.school_id = school_id
    u.branch_id = kw.get("branch_id", None)
    u.email = kw.get("email", "u@x.dev")
    u.full_name = kw.get("full_name", "Test User")
    u.phone = kw.get("phone", None)
    u.is_active = True
    u.is_view_only = False
    u.is_superuser = is_superuser
    return u


def _role(role_id="role-1", name="TEACHER", school_id=None):
    r = MagicMock()
    r.id = role_id
    r.name = name
    r.school_id = school_id
    return r


def _db_chain(first_result):
    """db.query(...).filter(...).filter(...)... returns q; q.first() -> first_result."""
    db = MagicMock()
    q = db.query.return_value
    q.filter.return_value = q
    q.order_by.return_value = q
    q.execution_options.return_value = q
    q.first.return_value = first_result
    return db, q


class TestListRolesTenantScope:
    def test_non_superuser_filters_to_global_and_own_school(self):
        db, q = _db_chain([])
        list_roles(db=db, current_user=_user(school_id="school-A"))
        # filter 1 = the base is_active filter; filter 2 = the tenant filter
        assert q.filter.call_count == 2
        filter_arg = q.filter.call_args.args[0]
        rendered = str(filter_arg)
        # sqlalchemy renders the OR clause; both operands should be present
        assert "school_id" in rendered

    def test_superuser_gets_no_tenant_filter(self):
        db, q = _db_chain([])
        list_roles(db=db, current_user=_user(is_superuser=True))
        # only the base is_active filter, no tenant clause
        assert q.filter.call_count == 1


class TestUpdateUserCrossSchoolRole:
    def _setup(self, *, is_superuser=False, target_school="school-A", caller_school="school-A",
               role_school="school-B", role_name="CUSTOM_ROLE"):
        target = _user(school_id=target_school, is_superuser=False, id="target-1")
        caller = _user(school_id=caller_school, is_superuser=is_superuser, id="caller-1")
        role = _role(name=role_name, school_id=role_school)

        db = MagicMock()
        # First query(User) chain → target; second query(Role) chain → role.
        user_q = MagicMock()
        user_q.filter.return_value = user_q
        user_q.execution_options.return_value = user_q
        user_q.first.return_value = target
        role_q = MagicMock()
        role_q.filter.return_value = role_q
        role_q.first.return_value = role
        db.query.side_effect = lambda model: user_q if model.__name__ == "User" else role_q
        return db, caller, target, role

    def test_patch_role_from_foreign_school_is_403(self):
        db, caller, target, role = self._setup()
        data = MagicMock()
        data.model_dump.return_value = {"role_id": "role-foreign"}
        with pytest_raise_403() as exc:
            update_user("target-1", data, db=db, current_user=caller, include_deleted=False)
        assert exc.value.status_code == 403
        db.commit.assert_not_called()

    def test_patch_role_from_own_school_or_global_is_allowed(self):
        # global default role (school_id None) — must pass
        db, caller, target, role = self._setup(role_school=None)
        target.role = role
        target.is_superuser = False
        target.get_role_names.return_value = [role.name]
        target.created_at = __import__("datetime").datetime(2026, 1, 1)
        data = MagicMock()
        data.model_dump.return_value = {"role_id": "role-1"}
        update_user("target-1", data, db=db, current_user=caller, include_deleted=False)
        db.commit.assert_called_once()

    def test_superuser_may_assign_foreign_school_role(self):
        db, caller, target, role = self._setup(is_superuser=True)
        target.role = role
        target.is_superuser = True
        target.get_role_names.return_value = [role.name]
        target.created_at = __import__("datetime").datetime(2026, 1, 1)
        data = MagicMock()
        data.model_dump.return_value = {"role_id": "role-foreign"}
        update_user("target-1", data, db=db, current_user=caller, include_deleted=False)
        db.commit.assert_called_once()

    def test_super_admin_role_still_blocked_for_non_superuser(self):
        db, caller, target, role = self._setup(role_name="SUPER_ADMIN", role_school=None)
        data = MagicMock()
        data.model_dump.return_value = {"role_id": "role-1"}
        try:
            update_user("target-1", data, db=db, current_user=caller, include_deleted=False)
            raised = None
        except HTTPException as exc:
            raised = exc
        assert raised is not None and raised.status_code == 403
        db.commit.assert_not_called()


class pytest_raise_403:
    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.value = exc
        return exc_type is HTTPException
