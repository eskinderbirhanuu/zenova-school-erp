import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_db, get_include_deleted
from app.core.permissions import Permission, require_permission
from app.models.role import Role
from app.models.user import User
from app.schemas.user import RoleResponse, UserPreferencesUpdate, UserResponse, UserUpdate

router = APIRouter()
ADMIN = [require_permission(Permission.SETTINGS_MANAGE)]
# UI audit F1-B: per-user appearance preferences (theme, surface) so the
# choice follows the account across devices. Stored as a JSON blob on
# users.preferences; only known keys with valid values are accepted.
VALID_THEMES = {"day", "night", "sky", "ocean", "mint", "forest", "glass", "aurora"}
VALID_SURFACES = {"flat", "glass", "clay", "neumorph", "skeuo"}
# Account directory is staff-sensitive: settings-manage (ADMIN) or staff-management
# capability (DIRECTOR's TEACHER_CREATE/STAFF_CREATE for its registrars page).
# The old any-of included STUDENT_VIEW, which exposed the full user list to TEACHER.
VIEW_USERS = [require_permission(Permission.SETTINGS_MANAGE, Permission.TEACHER_CREATE, Permission.STAFF_CREATE)]


def _read_preferences(u: User) -> dict:
    """Parse the stored preferences JSON blob defensively — corrupt or
    non-dict content reads as empty rather than 500-ing every request."""
    raw = getattr(u, "preferences", None)
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
    except (TypeError, ValueError):
        return {}
    return parsed if isinstance(parsed, dict) else {}


@router.get("/users/me/preferences")
def get_my_preferences(current_user: User = Depends(get_current_user)):
    """The signed-in user's stored appearance preferences (empty dict when
    nothing has been saved yet)."""
    return _read_preferences(current_user)


@router.put("/users/me/preferences")
def update_my_preferences(
    data: UserPreferencesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Merge appearance preferences for the signed-in user. Partial body:
    omitted keys keep their stored value; unknown keys are rejected by the
    schema."""
    update_data = data.model_dump(exclude_none=True)
    if "theme" in update_data and update_data["theme"] not in VALID_THEMES:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid theme; must be one of {sorted(VALID_THEMES)}",
        )
    if "surface" in update_data and update_data["surface"] not in VALID_SURFACES:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid surface; must be one of {sorted(VALID_SURFACES)}",
        )
    u = db.query(User).filter(User.id == current_user.id).first()
    if not u:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    prefs = _read_preferences(u)
    prefs.update(update_data)
    u.preferences = json.dumps(prefs)
    db.commit()
    return prefs


@router.get("/users", response_model=list[UserResponse], dependencies=VIEW_USERS)
def list_users(
    role: str = Query(None),
    search: str = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    include_deleted: bool = Depends(get_include_deleted),
):
    q = db.query(User)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if not current_user.is_superuser:
        q = q.filter(User.school_id == current_user.school_id)
    if role:
        q = q.join(Role).filter(Role.name == role.upper())
    if search:
        s = f"%{search}%"
        q = q.filter(User.full_name.ilike(s) | User.email.ilike(s))
    q = q.order_by(User.created_at.desc()).offset(skip).limit(limit)
    users = q.all()
    result = []
    for u in users:
        from app.core.permissions import get_user_permissions
        r = UserResponse(
            id=u.id, email=u.email, full_name=u.full_name, phone=u.phone,
            is_active=u.is_active, is_superuser=u.is_superuser, is_view_only=u.is_view_only,
            role_name=u.role.name if u.role else None,
            roles=u.get_role_names(),
            permissions=sorted(get_user_permissions(u)),
            school_id=u.school_id, branch_id=u.branch_id,
            created_at=u.created_at, last_login_at=u.last_login_at,
        )
        result.append(r)
    return result


@router.patch("/users/{user_id}", response_model=UserResponse, dependencies=ADMIN)
def update_user(
    user_id: str,
    data: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    include_deleted: bool = Depends(get_include_deleted),
):
    q = db.query(User).filter(User.id == user_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    u = q.first()
    if not u:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if not current_user.is_superuser and u.school_id != current_user.school_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot manage users outside your school")
    update_data = data.model_dump(exclude_none=True)

    # Validate role_id belongs to the same school (prevent role escalation within tenant)
    if "role_id" in update_data and update_data["role_id"] is not None:
        new_role = db.query(Role).filter(Role.id == update_data["role_id"]).first()
        if not new_role:
            raise HTTPException(status_code=400, detail="Invalid role_id")
        # Prevent escalation to SUPER_ADMIN within tenant
        if new_role.name == "SUPER_ADMIN":
            raise HTTPException(status_code=403, detail="Cannot assign SUPER_ADMIN role via this endpoint")
        # Cross-tenant guard — mirrors _require_role_managed on POST /users/{id}/roles:
        # a role from a different school can never be attached to this user via
        # the PATCH path either (global defaults, school_id NULL, are allowed).
        if not current_user.is_superuser:
            role_school = getattr(new_role, "school_id", None)
            tenant_school = u.school_id or current_user.school_id
            if role_school and str(role_school) != str(tenant_school):
                raise HTTPException(status_code=403, detail="Cannot assign a role from a different school")

    for key, val in update_data.items():
        setattr(u, key, val)
    db.commit()
    db.refresh(u)
    from app.core.permissions import get_user_permissions
    return UserResponse(
        id=u.id, email=u.email, full_name=u.full_name, phone=u.phone,
        is_active=u.is_active, is_superuser=u.is_superuser, is_view_only=u.is_view_only,
        role_name=u.role.name if u.role else None,
        roles=u.get_role_names(),
        permissions=sorted(get_user_permissions(u)),
        school_id=u.school_id, branch_id=u.branch_id,
        created_at=u.created_at, last_login_at=u.last_login_at,
    )


@router.get("/roles", response_model=list[RoleResponse], dependencies=VIEW_USERS)
def list_roles(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Tenant isolation: school-created (custom) roles are only visible inside
    # their school. Global defaults (school_id NULL) stay visible to everyone;
    # superusers manage every school and see the full list.
    q = db.query(Role).filter(Role.is_active == True)
    if not current_user.is_superuser:
        q = q.filter(or_(Role.school_id.is_(None), Role.school_id == current_user.school_id))
    roles = q.order_by(Role.name).all()
    return [RoleResponse(id=r.id, name=r.name, level=r.level, description=r.description, is_active=r.is_active) for r in roles]
