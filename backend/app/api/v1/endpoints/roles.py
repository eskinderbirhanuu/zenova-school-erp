"""Multi-Role Assignment Management API.

Provides CRUD for user-role assignments and role switching.
"""
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_db
from app.core.exceptions import BadRequestException, ConflictException, NotFoundException
from app.core.permissions import (
    Permission,
    get_role_permissions,
    has_permission,
)
from app.models.role import Role
from app.models.user import User
from app.models.user_role import UserRole

router = APIRouter()

# Only superusers may assign roles whose privileges span all tenants / the
# corporate platform. Tenant admins (SETTINGS_MANAGE) can assign any school-local
# or global default role, but never these.
PRIVILEGED_ROLE_NAMES = frozenset({
    "SUPER_ADMIN",
    "ZENOVA_CORPORATE_ADMIN",
    "ZENOVA_CARD_OFFICER",
    "ZENOVA_SUPPORT",
})


def _require_role_managed(current_user: User, target_user: User, role: Role) -> None:
    """Enforce the authorization rules for role assignment / revocation.

    - Caller must hold SETTINGS_MANAGE (or be a superuser).
    - Caller may only manage users in their own school (superuser exempt).
    - The role being assigned must belong to the caller's school either as a
      global default (school_id NULL) or as a local role (school_id == caller's).
      Roles from a *different* school can never be assigned cross-tenant.
    - Privileged / corporate-platform roles may only be assigned by a superuser.
    """
    from app.core.exceptions import ForbiddenException

    if not current_user.is_superuser and not has_permission(current_user, Permission.SETTINGS_MANAGE):
        raise ForbiddenException("You do not have permission to manage role assignments")

    # Cross-tenant guard
    if not current_user.is_superuser:
        if getattr(target_user, "school_id", None) and current_user.school_id and \
                str(target_user.school_id) != str(current_user.school_id):
            raise ForbiddenException("Cannot manage users outside your school")
        role_school = getattr(role, "school_id", None)
        if role_school and current_user.school_id and str(role_school) != str(current_user.school_id):
            raise ForbiddenException("Cannot assign a role from a different school")

    if role.name in PRIVILEGED_ROLE_NAMES and not current_user.is_superuser:
        raise ForbiddenException(f"Cannot assign the '{role.name}' role")


# ─── GET /roles — list all roles ───────────────────────────────────
@router.get("/roles", response_model=list[dict])
def list_roles(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # The full role→permission matrix is RBAC configuration — staff only.
    if not current_user.is_superuser and \
            not has_permission(current_user, Permission.SETTINGS_MANAGE) and \
            not has_permission(current_user, Permission.AUDIT_VIEW):
        from app.core.exceptions import ForbiddenException
        raise ForbiddenException("You do not have permission to view roles")

    roles = db.query(Role).filter(Role.deleted_at.is_(None)).order_by(Role.name).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "description": r.description,
            "level": r.level,
            "is_active": r.is_active,
            "school_id": r.school_id,
            "permissions": get_role_permissions(r.name),
        }
        for r in roles
    ]


# ─── GET /users/{user_id}/roles — list user's roles ────────────────
@router.get("/users/{user_id}/roles", response_model=list[dict])
def list_user_roles(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user = db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()
    if not user:
        raise NotFoundException("User not found")

    # Role assignments reveal privilege structure — require management rights
    # (or allow a user to view their own assignments).
    if current_user.id != user_id and not has_permission(current_user, Permission.SETTINGS_MANAGE) and not current_user.is_superuser:
        from app.core.exceptions import ForbiddenException
        raise ForbiddenException("You do not have permission to view role assignments")
    # Same-school scope for non-superusers.
    if not current_user.is_superuser and \
            getattr(user, "school_id", None) and current_user.school_id and \
            str(user.school_id) != str(current_user.school_id):
        from app.core.exceptions import ForbiddenException
        raise ForbiddenException("Cannot view users outside your school")

    assignments = db.query(UserRole).filter(
        UserRole.user_id == user_id,
        UserRole.deleted_at.is_(None),
        UserRole.revoked_at.is_(None),
    ).all()

    result = []
    for ur in assignments:
        role = db.query(Role).filter(Role.id == ur.role_id).first()
        if role:
            result.append({
                "id": ur.id,
                "role_id": role.id,
                "role_name": role.name,
                "assigned_at": ur.assigned_at.isoformat() if ur.assigned_at else None,
                "reason": ur.reason,
            })
    return result


# ─── POST /users/{user_id}/roles — assign a role to user ──────────
@router.post("/users/{user_id}/roles", status_code=status.HTTP_201_CREATED)
def assign_role(
    user_id: str,
    role_id: str = Query(..., description="Role ID to assign"),
    reason: str = Query("", max_length=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user = db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()
    if not user:
        raise NotFoundException("User not found")

    role = db.query(Role).filter(Role.id == role_id, Role.deleted_at.is_(None)).first()
    if not role:
        raise NotFoundException("Role not found")

    # CRITICAL authorization gate — prevents self-assignment of privileged roles.
    _require_role_managed(current_user, user, role)

    existing = db.query(UserRole).filter(
        UserRole.user_id == user_id,
        UserRole.role_id == role_id,
        UserRole.deleted_at.is_(None),
        UserRole.revoked_at.is_(None),
    ).first()
    if existing:
        raise ConflictException("User already has this role assigned")

    assignment = UserRole(
        id=str(uuid.uuid4()),
        user_id=user_id,
        role_id=role_id,
        assigned_by=current_user.id,
        assigned_at=datetime.now(UTC),
        reason=reason or None,
    )
    db.add(assignment)

    from app.core.audit import log_audit
    log_audit(
        db=db,
        user_id=current_user.id,
        table_name="user_roles",
        record_id=assignment.id,
        action="ROLE_ASSIGNED",
        new_data={
            "user_id": user_id,
            "user_email": user.email,
            "role_name": role.name,
            "reason": reason,
        },
        school_id=user.school_id or current_user.school_id,
    )
    db.commit()

    return {
        "id": assignment.id,
        "user_id": user_id,
        "role_id": role_id,
        "role_name": role.name,
        "assigned_at": assignment.assigned_at.isoformat(),
        "message": f"Role '{role.name}' assigned to user '{user.full_name}'",
    }


# ─── DELETE /users/{user_id}/roles/{role_id} — remove role ────────
@router.delete("/users/{user_id}/roles/{role_id}")
def revoke_role(
    user_id: str,
    role_id: str,
    reason: str = Query("", max_length=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    assignment = db.query(UserRole).filter(
        UserRole.user_id == user_id,
        UserRole.role_id == role_id,
        UserRole.deleted_at.is_(None),
        UserRole.revoked_at.is_(None),
    ).first()
    if not assignment:
        raise NotFoundException("Role assignment not found")

    role = db.query(Role).filter(Role.id == role_id).first()
    user = db.query(User).filter(User.id == user_id).first()

    # CRITICAL authorization gate — a school admin must not revoke privileged
    # roles or manage users in another school. Checked BEFORE any mutation.
    if user is None or role is None:
        raise NotFoundException("User or role not found")
    _require_role_managed(current_user, user, role)

    assignment.revoked_at = datetime.now(UTC)
    assignment.deleted_at = datetime.now(UTC)
    assignment.reason = reason or assignment.reason

    from app.core.audit import log_audit
    log_audit(
        db=db,
        user_id=current_user.id,
        table_name="user_roles",
        record_id=assignment.id,
        action="ROLE_REVOKED",
        old_data={"user_id": user_id, "role_name": role.name if role else role_id},
        new_data={"reason": reason},
        school_id=user.school_id if user else current_user.school_id,
    )
    db.commit()

    return {"message": "Role revoked from user"}


# ─── POST /auth/switch-role — switch active role (frontend) ────────
@router.post("/auth/switch-role")
def switch_active_role(
    role_name: str = Query(..., description="Role to switch to"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user_roles = current_user.get_role_names()
    if role_name not in user_roles:
        raise BadRequestException(f"You do not have the '{role_name}' role")

    return {
        "role_name": role_name,
        "roles": user_roles,
        "permissions": sorted(get_role_permissions(role_name)),
    }


# ─── GET /users/{user_id}/permissions — get user's effective permissions ──
@router.get("/users/{user_id}/permissions", response_model=dict)
def get_user_effective_permissions(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.core.permissions import get_user_permissions

    user = db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()
    if not user:
        raise NotFoundException("User not found")

    # Effective permissions reveal the full privilege map — same scoping as
    # list_user_roles: management rights required, or the user may view their own.
    if current_user.id != user_id and not has_permission(current_user, Permission.SETTINGS_MANAGE) and not current_user.is_superuser:
        from app.core.exceptions import ForbiddenException
        raise ForbiddenException("You do not have permission to view user permissions")
    if not current_user.is_superuser and \
            getattr(user, "school_id", None) and current_user.school_id and \
            str(user.school_id) != str(current_user.school_id):
        from app.core.exceptions import ForbiddenException
        raise ForbiddenException("Cannot view users outside your school")

    perms = get_user_permissions(user)
    return {
        "user_id": user_id,
        "email": user.email,
        "roles": user.get_role_names(),
        "permissions": sorted(perms),
    }


# ─── GET /roles/{role_id}/permissions — get role permissions ──────────
@router.get("/roles/{role_id}/permissions")
def get_role_permissions_endpoint(
    role_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # The role→permission map is sensitive RBAC configuration — staff only.
    if not current_user.is_superuser and \
            not has_permission(current_user, Permission.SETTINGS_MANAGE) and \
            not has_permission(current_user, Permission.AUDIT_VIEW):
        from app.core.exceptions import ForbiddenException
        raise ForbiddenException("You do not have permission to view role permissions")

    role = db.query(Role).filter(Role.id == role_id, Role.deleted_at.is_(None)).first()
    if not role:
        raise NotFoundException("Role not found")

    return {
        "role_id": role_id,
        "role_name": role.name,
        "permissions": get_role_permissions(role.name),
    }
