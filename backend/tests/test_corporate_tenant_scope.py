"""ZEN-018 / task T-17 — what actually isolates corporate data today.

The audit asks for a `school_id` tenant column on `corporate_departments` and
`corporate_employees`, filtered by the caller's school. Reading the code shows a
conflict that needs a product decision before any migration:

* both models are global — no tenant column, and every corporate service function
  takes no school scope;
* every corporate route is gated to the **platform** roles `ZENOVA_CORPORATE_ADMIN`
  and `SUPER_ADMIN` (``corporate.py: CORPORATE_ROLES``), and platform users have
  no `school_id`. "Filter every query by ``current_user.school_id``" would
  therefore hide every row from the only roles permitted to call the API;
* ``docs/KNOWN_LIMITATIONS.md`` §1 proposes backfilling to a designated "global"
  or "corporate" pseudo-school — a different model whose isolation is nominal
  unless more than one corporate entity exists.

So this file pins the control that genuinely exists today — role-based isolation,
with school-level roles refused — and records the absent column explicitly, so
implementing T-17 has to change these expectations deliberately instead of
quietly inverting who can see corporate data.
"""
import pytest

from app.api.v1.endpoints import corporate as corporate_endpoints
from app.core.exceptions import ForbiddenException
from app.models.corporate_department import CorporateDepartment
from app.models.corporate_employee import CorporateEmployee

SCHOOL_LEVEL_ROLES = ["ADMIN", "DIRECTOR", "REGISTRAR", "FINANCE", "TEACHER", "AUDITOR", "HR"]
PLATFORM_ROLES = ["ZENOVA_CORPORATE_ADMIN", "ZENOVA_CARD_OFFICER", "SUPER_ADMIN"]


def _role_check():
    """The `_check` closure inside `require_role(...)` used by CORPORATE_ROLES."""
    return corporate_endpoints.CORPORATE_ROLES[0].dependency


def _user_with_roles(*names):
    from unittest.mock import MagicMock

    user = MagicMock()
    user.get_role_names.return_value = set(names)
    return user


class TestEveryCorporateRouteIsRoleGated:
    def test_all_routes_carry_a_role_dependency(self):
        routes = list(corporate_endpoints.router.routes)
        assert routes, "corporate router exposes no routes"
        ungated = [
            f"{sorted(route.methods)} {route.path}"
            for route in routes
            if not any(
                getattr(dep.dependency, "__qualname__", "").startswith("require_role")
                for dep in route.dependencies
            )
        ]
        assert ungated == [], f"corporate routes without a role gate: {ungated}"

    def test_the_gate_is_a_dependency_not_a_permission_string(self):
        """Role-based, not permission-based: the corporate matrix also grants
        ZENOVA_CARD_OFFICER/CORPORATE_EMPLOYEE_VIEW, yet the routes stay restricted
        to the two roles that manage corporate accounts."""
        (gate,) = corporate_endpoints.CORPORATE_ROLES
        assert getattr(gate.dependency, "__qualname__", "").startswith("require_role")


class TestSchoolLevelRolesAreRefused:
    @pytest.mark.parametrize("role", SCHOOL_LEVEL_ROLES)
    def test_school_roles_get_403(self, role):
        check = _role_check()
        with pytest.raises(ForbiddenException) as excinfo:
            check(current_user=_user_with_roles(role))
        assert excinfo.value.status_code == 403

    @pytest.mark.parametrize("role", ["ZENOVA_CORPORATE_ADMIN", "SUPER_ADMIN"])
    def test_platform_roles_are_admitted(self, role):
        check = _role_check()
        user = _user_with_roles(role)
        assert check(current_user=user) is user

    def test_other_platform_roles_are_not_admitted_to_management(self):
        """`ZENOVA_CARD_OFFICER` and `ZENOVA_SUPPORT` hold only read permissions in
        the matrix — the route-level gate is intentionally narrower."""
        check = _role_check()
        for role in ("ZENOVA_CARD_OFFICER", "ZENOVA_SUPPORT"):
            with pytest.raises(ForbiddenException):
                check(current_user=_user_with_roles(role))


class TestTenantColumnIsStillAbsent:
    """Characterisation marker for the pending decision: when a tenant column is
    added, these assertions must be replaced by scoping tests — not deleted."""

    def test_models_have_no_tenant_column(self):
        assert not hasattr(CorporateDepartment, "school_id")
        assert not hasattr(CorporateEmployee, "school_id")

    def test_service_layer_takes_no_school_scope(self):
        import inspect

        from app.services import corporate_service

        for name in ("list_departments", "list_employees", "get_employee", "get_dashboard"):
            params = inspect.signature(getattr(corporate_service, name)).parameters
            assert "school_id" not in params, f"{name} unexpectedly school-scoped"
