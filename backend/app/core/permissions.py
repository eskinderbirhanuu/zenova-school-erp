
from fastapi import Depends

from app.core.auth_deps import get_current_user
from app.core.exceptions import ForbiddenException, ServiceUnavailableException
from app.core.server_identity import get_server_identity
from app.models.user import User


class Permission:
    STUDENT_CREATE = "students.create"
    STUDENT_EDIT = "students.edit"
    STUDENT_DELETE = "students.delete"
    STUDENT_VIEW = "students.view"
    PARENT_CREATE = "parents.create"
    PARENT_EDIT = "parents.edit"
    TEACHER_CREATE = "teachers.create"
    STAFF_CREATE = "staff.create"
    FINANCE_ENTRY = "finance.journal.create"
    FINANCE_REPORTS = "finance.reports.view"
    HR_MANAGE = "hr.manage"
    INVENTORY_MANAGE = "inventory.manage"
    LIBRARY_MANAGE = "library.manage"
    CAFETERIA_POS = "cafeteria.pos"
    ATTENDANCE_MARK = "attendance.mark"
    AUDIT_VIEW = "audit.view"
    SETTINGS_MANAGE = "settings.manage"
    LICENSE_MANAGE = "licenses.manage"
    SCHOOL_MANAGE = "schools.manage"
    DEVICE_REVIEW = "licenses.device_review"

    # ZENOVA Corporate Permissions
    CORPORATE_EMPLOYEE_VIEW = "corporate.employee.view"
    CORPORATE_EMPLOYEE_CREATE = "corporate.employee.create"
    CORPORATE_EMPLOYEE_EDIT = "corporate.employee.edit"
    CORPORATE_DEPARTMENT_VIEW = "corporate.department.view"
    CORPORATE_DEPARTMENT_MANAGE = "corporate.department.manage"

    # Card Printing Permissions
    GRADE_ENTER = "grades.enter"
    CARD_PRINT = "card.print"
    CARD_PRINT_ASSIGN = "card.assign"
    CARD_PRINT_REPRINT = "card.reprint"

    # ZENOVA Corporate Finance
    CORPORATE_FINANCE_VIEW = "corporate.finance.view"
    CORPORATE_SETTINGS_MANAGE = "corporate.settings.manage"
    CORPORATE_DEPLOY = "corporate.deploy"
    INFRASTRUCTURE_VIEW = "infrastructure.view"


# Backward-compat alias
RolePermission = Permission


_ROLE_PERMISSION_VALUES = [
    v for v in vars(Permission).values()
    if isinstance(v, str) and "." in v
]

# Roles entitled to view the school-wide student roster (list/search endpoints).
# PARENT/STUDENT must use the scoped /parent-portal and /student-portal APIs.
STAFF_STUDENT_VIEWER_ROLES = {
    "SUPER_ADMIN", "ADMIN", "DIRECTOR", "REGISTRAR", "TEACHER", "FINANCE",
    "HR", "INVENTORY", "LIBRARY", "CAFETERIA", "AUDITOR",
    "ZENOVA_CARD_OFFICER", "ZENOVA_CORPORATE_ADMIN", "ZENOVA_SUPPORT",
}
# FINANCE is included: invoicing/payment forms need student name/ID lookup.
# PARENT and STUDENT are deliberately excluded — they use /parent-portal and
# /student-portal which return only their own linked records.

ROLE_PERMISSIONS = {
    "SUPER_ADMIN": _ROLE_PERMISSION_VALUES,
    "ADMIN": [
        Permission.STUDENT_CREATE, Permission.STUDENT_EDIT, Permission.STUDENT_VIEW,
        Permission.PARENT_CREATE, Permission.PARENT_EDIT,
        Permission.TEACHER_CREATE, Permission.STAFF_CREATE,
        Permission.FINANCE_ENTRY, Permission.FINANCE_REPORTS,
        Permission.HR_MANAGE, Permission.INVENTORY_MANAGE,
        Permission.LIBRARY_MANAGE, Permission.CAFETERIA_POS,
        Permission.AUDIT_VIEW, Permission.SETTINGS_MANAGE,
        Permission.INFRASTRUCTURE_VIEW,
        Permission.ATTENDANCE_MARK,
        Permission.CARD_PRINT, Permission.CARD_PRINT_ASSIGN,
        Permission.CORPORATE_EMPLOYEE_VIEW, Permission.CORPORATE_DEPARTMENT_VIEW,
        Permission.CORPORATE_DEPARTMENT_MANAGE, Permission.CORPORATE_FINANCE_VIEW,
    ],
    "DIRECTOR": [
        Permission.STUDENT_VIEW, Permission.STUDENT_CREATE,
        Permission.PARENT_CREATE, Permission.PARENT_EDIT,
        Permission.TEACHER_CREATE, Permission.STAFF_CREATE,
        Permission.FINANCE_REPORTS, Permission.AUDIT_VIEW,
        Permission.CARD_PRINT_ASSIGN,
        Permission.CORPORATE_EMPLOYEE_VIEW, Permission.CORPORATE_DEPARTMENT_VIEW,
    ],
    "REGISTRAR": [
        Permission.STUDENT_CREATE, Permission.STUDENT_EDIT, Permission.STUDENT_VIEW,
        Permission.PARENT_CREATE, Permission.PARENT_EDIT,
        Permission.AUDIT_VIEW,
    ],
    "TEACHER": [Permission.STUDENT_VIEW, Permission.GRADE_ENTER, Permission.ATTENDANCE_MARK],
    "FINANCE": [Permission.FINANCE_ENTRY, Permission.FINANCE_REPORTS],
    "HR": [Permission.HR_MANAGE, Permission.ATTENDANCE_MARK],
    "INVENTORY": [Permission.INVENTORY_MANAGE],
    "LIBRARY": [Permission.LIBRARY_MANAGE],
    "CAFETERIA": [Permission.CAFETERIA_POS],
    "AUDITOR": [Permission.AUDIT_VIEW],
    "ZENOVA_CARD_OFFICER": [
        Permission.CARD_PRINT, Permission.CARD_PRINT_ASSIGN, Permission.CARD_PRINT_REPRINT,
        Permission.STUDENT_VIEW, Permission.STAFF_CREATE,
        Permission.CORPORATE_EMPLOYEE_VIEW,
    ],
    "ZENOVA_CORPORATE_ADMIN": [
        Permission.CORPORATE_EMPLOYEE_VIEW, Permission.CORPORATE_EMPLOYEE_CREATE,
        Permission.CORPORATE_EMPLOYEE_EDIT, Permission.CORPORATE_DEPARTMENT_VIEW,
        Permission.CORPORATE_DEPARTMENT_MANAGE, Permission.CORPORATE_FINANCE_VIEW,
        Permission.CORPORATE_SETTINGS_MANAGE, Permission.CORPORATE_DEPLOY,
        Permission.AUDIT_VIEW,
        # The corporate NAV exposes card lifecycle pages (Card Designer, Card
        # Printing, Bulk Assign, Scan Monitor) — the permissions must follow.
        Permission.CARD_PRINT, Permission.CARD_PRINT_ASSIGN, Permission.CARD_PRINT_REPRINT,
    ],
    "ZENOVA_SUPPORT": [
        Permission.AUDIT_VIEW, Permission.STUDENT_VIEW,
        Permission.CORPORATE_EMPLOYEE_VIEW, Permission.CORPORATE_DEPARTMENT_VIEW,
    ],
}

# ─── Multi-Role Permission Engine ────────────────────────────────


def get_role_permissions_from_db(role_name: str) -> list[str] | None:
    """Fetch permissions from role_permissions table with Redis caching.
    
    Uses Redis to cache role permissions for 5 minutes to avoid
    creating a new DB connection on every permission check.

    Returns None if no DB-backed permissions exist for this role,
    indicating the caller should fall back to ROLE_PERMISSIONS dict.
    """
    import json
    cache_key = f"role_perms:{role_name}"

    # Try Redis cache first
    try:
        from app.core.redis_client import get_redis
        redis = get_redis()
        cached = redis.get(cache_key)
        if cached is not None:
            if cached == "__NONE__":
                return None
            return json.loads(cached)
    except Exception:
        pass  # Redis unavailable, fall through to DB

    # Fetch from database
    try:
        from app.database import SessionLocal
        from app.models.role import Role
        from app.models.role_permission import RolePermission
        db = SessionLocal()
        try:
            role = db.query(Role).filter(Role.name == role_name, Role.deleted_at.is_(None)).first()
            if not role:
                _cache_role_permissions(cache_key, None)
                return None
            rps = db.query(RolePermission).filter(
                RolePermission.role_id == role.id,
                RolePermission.is_granted == True,
                RolePermission.deleted_at.is_(None),
            ).all()
            if not rps:
                _cache_role_permissions(cache_key, None)
                return None
            perms = [rp.permission_key for rp in rps]
            _cache_role_permissions(cache_key, perms)
            return perms
        finally:
            db.close()
    except Exception:
        return None


def _cache_role_permissions(cache_key: str, perms: list[str] | None):
    """Cache role permissions in Redis with 5-minute TTL."""
    import json
    try:
        from app.core.redis_client import get_redis
        redis = get_redis()
        if perms is None:
            redis.setex(cache_key, 300, "__NONE__")
        else:
            redis.setex(cache_key, 300, json.dumps(perms))
    except Exception:
        pass  # Redis unavailable, skip caching


def invalidate_role_permissions_cache(role_name: str):
    """Invalidate cached permissions for a role (call after role/permission changes)."""
    try:
        from app.core.redis_client import get_redis
        redis = get_redis()
        redis.delete(f"role_perms:{role_name}")
    except Exception:
        pass


def get_role_permissions(role_name: str) -> list[str]:
    """Get permissions for a role.

    Checks role_permissions DB table first; falls back to ROLE_PERMISSIONS dict.
    """
    db_perms = get_role_permissions_from_db(role_name)
    if db_perms is not None:
        return db_perms
    return ROLE_PERMISSIONS.get(role_name, [])


def get_user_permissions(user: User) -> set[str]:
    """Get the union of all permissions from all roles assigned to a user."""
    if user.is_superuser:
        return set(_ROLE_PERMISSION_VALUES)

    result = set()
    for role_name in user.get_role_names():
        perms = get_role_permissions(role_name)
        result.update(perms)
    return result


def has_permission(user: User, permission: str) -> bool:
    if user.is_view_only:
        # View-only outranks superuser: the flag means "this session must not
        # change anything" (outside the school network, or a licensed-feature
        # downgrade), and checking is_superuser first made SUPER_ADMIN immune to
        # it — the restriction silently did nothing for the most powerful account.
        # Read-only permissions stay available per the constitution.
        if permission.endswith((".view", ".read", ".list")):
            return True
        return False
    if user.is_superuser:
        return True
    user_perms = get_user_permissions(user)
    return permission in user_perms


def has_any_role(user: User, *role_names: str) -> bool:
    """Check if user has any of the given roles."""
    user_roles = set(user.get_role_names())
    return bool(user_roles & set(role_names))


def has_all_roles(user: User, *role_names: str) -> bool:
    """Check if user has all of the given roles."""
    user_roles = set(user.get_role_names())
    return set(role_names).issubset(user_roles)


def require_permission(*permissions: str):
    """Require the current user to have at least one of the given permissions.

    Can be used as a parameter injection (``current_user: User = Depends(...)``)
    or as a router dependency (``dependencies=[...]``).
    """
    def _check(current_user: User = Depends(get_current_user)):
        if not permissions:
            return current_user
        for perm in permissions:
            if has_permission(current_user, perm):
                return current_user
        raise ForbiddenException(f"Missing one of: {', '.join(permissions)}")
    return Depends(_check)


def require_staff_viewer():
    """Dependency: any staff role entitled to view student records.

    PARENT/STUDENT accounts must use the scoped /parent-portal and
    /student-portal endpoints instead of the school-wide roster.
    """
    def _check(current_user: User = Depends(get_current_user)):
        if current_user.is_superuser:
            return current_user
        role_name = getattr(getattr(current_user, "role", None), "name", None)
        if role_name in STAFF_STUDENT_VIEWER_ROLES:
            return current_user
        if has_permission(current_user, Permission.STUDENT_VIEW):
            return current_user
        raise ForbiddenException("Not permitted to view the student roster")
    return Depends(_check)


def require_role(*role_names: str):
    """Require the current user to have at least one of the given roles."""
    def _check(current_user: User = Depends(get_current_user)):
        if has_any_role(current_user, *role_names):
            return current_user
        raise ForbiddenException(f"Requires one of roles: {', '.join(role_names)}")
    return Depends(_check)


def require_server_role(*allowed_roles: str):
    """Require this deployment to be one of the given server roles.

    Checks the on-disk ``server_id.json`` to determine the current
    deployment's role.  Raises 503 if the server hasn't been initialized
    yet, 403 if the role doesn't match.
    """
    identity = get_server_identity()
    if identity is None:
        raise ServiceUnavailableException("Server not initialized — run the installer first")
    if identity["server_role"] not in allowed_roles:
        raise ForbiddenException(f"Server role '{identity['server_role']}' not allowed (requires {', '.join(allowed_roles)})")
