"""License management endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas import (
    LicenseVerifyRequest, LicenseVerifyResponse,
    LicenseActivateRequest, LicenseActivateResponse,
    LicenseKeyGenerate, LicenseStateChangeRequest, LicenseRenewRequest,
)
from app.services.license_service import (
    create_license, verify_license, activate_license, list_school_licenses,
    suspend_license, revoke_license, renew_license,
)
from app.api.v1.endpoints.auth import get_current_admin, get_current_school
from app.api.v1.deps import rate_limit_school_verify

router = APIRouter()


@router.get("/ping")
def ping():
    return {"status": "ok"}


@router.post("/verify", response_model=LicenseVerifyResponse)
def verify(data: LicenseVerifyRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Admin-protected verify endpoint — used by control center."""
    result = verify_license(db, data.key, data.machine_fingerprint, school_code=data.school_code)
    return LicenseVerifyResponse(
        valid=result["valid"],
        license_type=result.get("license_type"),
        status=result.get("status"),
        valid_until=result.get("valid_until"),
        max_users=result.get("max_users"),
        school_code=result.get("school_code"),
        message=result["message"],
    )


@router.post("/school-verify", response_model=LicenseVerifyResponse, dependencies=[Depends(rate_limit_school_verify)])
def school_verify(data: LicenseVerifyRequest, db: Session = Depends(get_db), school_id: str = Depends(get_current_school)):
    """School-scoped verify endpoint — called by school servers with valid school token.

    The school token (role='school') ensures only registered schools can verify licenses.
    The school_code in the request must match the authenticated school's ID.
    """
    if data.school_code != school_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="school_code does not match authenticated school"
        )
    result = verify_license(
        db, data.key, data.machine_fingerprint,
        school_code=data.school_code, school_id=school_id,
    )
    return LicenseVerifyResponse(
        valid=result["valid"],
        license_type=result.get("license_type"),
        status=result.get("status"),
        valid_until=result.get("valid_until"),
        max_users=result.get("max_users"),
        school_code=result.get("school_code"),
        message=result["message"],
    )


@router.post("/activate", response_model=LicenseActivateResponse)
def activate(data: LicenseActivateRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    result = activate_license(db, data.key, data.machine_fingerprint)
    return LicenseActivateResponse(
        activated=result["activated"],
        message=result["message"],
    )


@router.post("/generate")
def generate(data: LicenseKeyGenerate, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    lic = create_license(
        db, data.school_id, data.license_type,
        data.valid_until, data.max_users, data.max_branches,
        data.school_code,
    )
    return {"key": lic.key, "id": lic.id, "license_type": lic.license_type, "school_code": lic.school_code}


@router.get("/school/{school_id}")
def get_school_licenses(school_id: str, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    licenses = list_school_licenses(db, school_id)
    return {
        "school_id": school_id,
        "licenses": [l.to_dict() for l in licenses],
        "total": len(licenses),
    }


@router.post("/suspend")
def suspend(data: LicenseStateChangeRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Suspend a license (admin-only; reversible)."""
    return suspend_license(db, data.key, actor=admin, reason=data.reason)


@router.post("/revoke")
def revoke(data: LicenseStateChangeRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Revoke a license (admin-only; permanent — the key never verifies again)."""
    return revoke_license(db, data.key, actor=admin, reason=data.reason)


@router.post("/renew")
def renew(data: LicenseRenewRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Renew a license by extending its expiry (admin-only)."""
    return renew_license(db, data.key, data.valid_until, actor=admin)
