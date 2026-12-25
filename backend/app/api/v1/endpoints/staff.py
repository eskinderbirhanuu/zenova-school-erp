import logging
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_include_deleted
from app.core.permissions import Permission, require_permission, require_staff_viewer
from app.database import get_db
from app.models.user import User
from app.schemas.staff import (
    StaffCreate,
    StaffListResult,
    StaffResponse,
    StaffUpdate,
)
from app.services import id_service, staff_service

router = APIRouter(tags=["staff"])
logger = logging.getLogger("zenova.staff")

# The staff directory is a management surface: STUDENT and PARENT must use the
# scoped /student-portal and /parent-portal APIs. Before this guard any
# authenticated account could enumerate staff names, emails and phones (QA B12).


@router.post("/staff", response_model=StaffResponse, status_code=status.HTTP_201_CREATED)
def create_staff(
    data: StaffCreate,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STAFF_CREATE),
    include_deleted: bool = Depends(get_include_deleted),
):
    """Create a staff account (DIRECTOR only)"""
    # Tenant scoping: body school_id honored only for SUPER_ADMIN.
    school_id = (data.school_id if current_user.is_superuser else None) or current_user.school_id
    branch_id = (data.branch_id if current_user.is_superuser else None) or current_user.branch_id
    staff_id = id_service.generate_id(db, "staff", school_id)
    # Security: never fall back to a predictable default password. Generate a
    # cryptographically secure temporary password and return it once to the
    # creating DIRECTOR over TLS; the account is created with
    # must_change_password=True so it must be rotated at first login.
    generated_password = data.password is None
    password = data.password or secrets.token_urlsafe(12)

    try:
        result = staff_service.create_staff(
            db=db,
            staff_id=staff_id,
            full_name=data.full_name,
            email=data.email,
            phone=data.phone,
            role_name=data.role_name,
            password=password,
            department=data.department,
            employment_date=data.employment_date,
            photo_url=data.photo_url,
            school_id=school_id,
            branch_id=branch_id,
            created_by=current_user.id,
            include_deleted=include_deleted,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))

    temporary_password = password if generated_password else None

    return StaffResponse(
        id=result["profile"].id,
        staff_id=result["profile"].staff_id,
        user_id=result["profile"].user_id,
        full_name=result["user"].full_name,
        email=result["user"].email,
        phone=result["user"].phone,
        role_name=data.role_name,
        department=result["profile"].department,
        employment_date=result["profile"].employment_date,
        photo_url=result["user"].photo_url,
        is_active=result["user"].is_active,
        created_at=result["user"].created_at,
        temporary_password=temporary_password,
    )


@router.get("/staff", response_model=list[StaffListResult])
def list_staff(
    role_name: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = require_staff_viewer(),
    include_deleted: bool = Depends(get_include_deleted),
):
    staff = staff_service.list_staff(db, current_user.school_id, role_name, include_deleted=include_deleted)
    return [StaffListResult(**s) for s in staff]


@router.get("/staff/{id}", response_model=StaffResponse)
def get_staff(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = require_staff_viewer(),
    include_deleted: bool = Depends(get_include_deleted),
):
    result = staff_service.get_staff_by_id(db, id, current_user.school_id, include_deleted=include_deleted)
    if not result:
        raise HTTPException(404, "Staff not found")
    return StaffResponse(**result)


@router.put("/staff/{id}", response_model=StaffResponse)
def update_staff(
    id: str,
    data: StaffUpdate,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STAFF_CREATE),
    include_deleted: bool = Depends(get_include_deleted),
):
    result = staff_service.update_staff(db, id, current_user.school_id, data, current_user.id, include_deleted=include_deleted)
    return StaffResponse(**result)


@router.delete("/staff/{id}", status_code=status.HTTP_200_OK)
def deactivate_staff(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STAFF_CREATE),
    include_deleted: bool = Depends(get_include_deleted),
):
    return staff_service.deactivate_staff(db, id, current_user.school_id, current_user.id, include_deleted=include_deleted)
