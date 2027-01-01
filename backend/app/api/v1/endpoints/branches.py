from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.audit import log_audit
from app.core.pagination import build_paginated_response, paginate
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.branch import Branch
from app.models.user import User
from app.schemas.license import BranchResponse, BranchUpdateRequest, BranchWithLicenseRequest
from app.services import license_service

router = APIRouter(tags=["branches"])


@router.get("/branches")
def list_branches(
    school_id: str = Query(None),
    search: str = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Branch)
    if current_user.can_include_deleted():
        q = q.execution_options(include_deleted=True)
    if current_user.is_superuser and school_id:
        q = q.filter(Branch.school_id == school_id)
    elif not current_user.is_superuser:
        q = q.filter(Branch.school_id == current_user.school_id)
    if search:
        s = f"%{search}%"
        q = q.filter(Branch.name.ilike(s) | Branch.code.ilike(s))
    q = q.order_by(Branch.created_at.desc())
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    branches = paginated_q.all()
    return build_paginated_response(
        items=[
            {
                "id": b.id, "name": b.name, "code": b.code,
                "address": b.address, "phone": b.phone, "email": b.email,
                "logo_url": b.logo_url,
                "school_id": b.school_id, "is_active": b.is_active,
                "created_at": b.created_at.isoformat() if b.created_at else None,
            }
            for b in branches
        ],
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.post("/branches", response_model=BranchResponse, status_code=status.HTTP_201_CREATED)
def create_branch(
    data: BranchWithLicenseRequest,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SETTINGS_MANAGE),
):
    """Create a branch with branch license validation (ADMIN+ only)"""
    # Tenant scoping: body school_id honored only for SUPER_ADMIN.
    school_id = (data.school_id if current_user.is_superuser else None) or current_user.school_id
    if not school_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="school_id is required for super admin")

    try:
        branch = license_service.create_branch_with_license(
            db,
            school_id=school_id,
            name=data.name,
            code=data.code,
            license_key=data.license_key,
            address=data.address,
            phone=data.phone,
            principal=data.principal,
            logo_url=data.logo_url,
            director_full_name=data.director_full_name,
            director_phone=data.director_phone,
            director_email=str(data.director_email) if data.director_email else None,
            director_national_id=data.director_national_id,
            director_national_id_photo_url=data.director_national_id_photo_url,
        )
        return BranchResponse.model_validate(branch)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/branches/{branch_id}", response_model=BranchResponse)
def get_branch(
    branch_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Branch).filter(Branch.id == branch_id, Branch.school_id == current_user.school_id)
    if current_user.can_include_deleted():
        q = q.execution_options(include_deleted=True)
    branch = q.first()
    if not branch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found")
    return BranchResponse.model_validate(branch)


@router.patch("/branches/{branch_id}", response_model=BranchResponse)
def update_branch(
    branch_id: str,
    data: BranchUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SCHOOL_MANAGE),
):
    q = db.query(Branch).filter(Branch.id == branch_id, Branch.school_id == current_user.school_id)
    if current_user.can_include_deleted():
        q = q.execution_options(include_deleted=True)
    branch = q.first()
    if not branch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found")
    if data.name is not None:
        branch.name = data.name
    if data.code is not None:
        branch.code = data.code
    if data.address is not None:
        branch.address = data.address
    if data.phone is not None:
        branch.phone = data.phone
    if data.email is not None:
        branch.email = data.email
    if data.logo_url is not None:
        branch.logo_url = data.logo_url
    if data.is_active is not None:
        branch.is_active = data.is_active
    log_audit(db, current_user.id, "BRANCH_UPDATED", "branch", branch_id, f"Branch '{branch.name}' updated", school_id=current_user.school_id)
    db.commit()
    db.refresh(branch)
    return BranchResponse.model_validate(branch)


@router.delete("/branches/{branch_id}")
def delete_branch(
    branch_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SCHOOL_MANAGE),
):
    q = db.query(Branch).filter(Branch.id == branch_id, Branch.school_id == current_user.school_id).execution_options(include_deleted=True)
    branch = q.first()
    if not branch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found")
    branch.deleted_at = datetime.now(UTC)
    log_audit(db, current_user.id, "BRANCH_DELETED", "branch", branch_id, f"Branch '{branch.name}' deleted", school_id=current_user.school_id)
    db.commit()
    return {"message": "Branch deleted successfully"}
