"""License management endpoints."""
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.database import get_db
from app.schemas import (
    LicenseVerifyRequest, LicenseVerifyResponse,
    LicenseActivateRequest, LicenseActivateResponse,
    LicenseKeyGenerate, LicenseStateChangeRequest, LicenseRenewRequest,
    LicenseUpdateRequest,
)
from app.services.license_service import (
    create_license, verify_license, activate_license, list_school_licenses,
    suspend_license, revoke_license, renew_license, reactivate_license,
    update_license_terms,
)
from app.api.v1.endpoints.auth import get_current_admin, get_current_school
from app.api.v1.deps import rate_limit_school_verify

router = APIRouter()

HMAC_MAX_CLOCK_SKEW = timedelta(minutes=5)   # future tolerance (sender ahead)
HMAC_REPLAY_WINDOW = timedelta(minutes=10)   # past tolerance (captured request)


def _hmac_timestamp_in_bounds(timestamp: str) -> bool:
    """Whether a signed school-verify timestamp is inside the accepted window.

    ZEN-038: the previous predicate was
    ``abs(now - ts) > SKEW and (now - ts) > REPLAY_WINDOW``. For a timestamp in
    the future ``now - ts`` is negative, so the second clause was always false
    and a timestamp arbitrarily far ahead was accepted (and stayed replayable
    until the receiver's clock caught up). Check both bounds separately.
    """
    try:
        ts = datetime.fromisoformat(timestamp)
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
    except (ValueError, TypeError):
        return False
    now = datetime.now(timezone.utc)
    if ts > now + HMAC_MAX_CLOCK_SKEW:
        return False
    if ts < now - HMAC_REPLAY_WINDOW:
        return False
    return True


def _canonical_school_verify_body(data: "LicenseVerifyRequest") -> dict:
    """The exact dict both peers sign for a school-verify request.

    Signing the parsed field set (rather than the raw bytes) keeps the school
    server's client implementation trivial, so both ends must build this dict —
    no more, no less.
    """
    return {
        "key": data.key,
        "machine_fingerprint": data.machine_fingerprint,
        "tpm_sealed": data.tpm_sealed,
        "environment": data.environment,
        "school_code": data.school_code,
    }


def _verify_machine_hmac(request: Request, body: dict) -> bool:
    """HMAC-SHA256 over `timestamp|server_id|canonical_json(body)`.

    A paired school server verifies its licence on this path unattended (no
    interactive school login), using the same shared secret that authenticates
    heartbeats — HEARTBEAT_SECRET here, SYNC_SECRET on the school.
    """
    signature = request.headers.get("X-HMAC-Signature", "")
    server_id = request.headers.get("X-Server-ID", "")
    timestamp = request.headers.get("X-Timestamp", "")
    # A fresh school server has no server_id yet (the identity file is written by
    # the installer), but it does hold the shared secret. The signature proves
    # the secret, so an empty server id is accepted and signed as "".
    if not (signature and timestamp):
        return False
    if not _hmac_timestamp_in_bounds(timestamp):
        return False
    body_json = json.dumps(body, sort_keys=True, separators=(",", ":"))
    message = f"{timestamp}|{server_id}|{body_json}".encode()
    expected = hmac.new(settings.heartbeat_secret.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def _school_verify_caller(request: Request, data: "LicenseVerifyRequest") -> str:
    """Who is asking? A school token yields its school id; a paired machine
    yields an empty string (its authority comes from the shared secret)."""
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        return get_current_school(auth.split(" ", 1)[1])
    if _verify_machine_hmac(request, _canonical_school_verify_body(data)):
        return ""
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="School token or X-HMAC-Signature required",
    )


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
        plan=result.get("plan"),
        features=result.get("features"),
        school_code=result.get("school_code"),
        school_name=result.get("school_name"),
        message=result["message"],
    )


@router.post("/school-verify", response_model=LicenseVerifyResponse, dependencies=[Depends(rate_limit_school_verify)])
def school_verify(data: LicenseVerifyRequest, request: Request, db: Session = Depends(get_db)):
    """Verify a licence on behalf of a school server.

    Two ways in, both machine-facing:

    * a school token (role='school') — the school_code in the request must match
      the authenticated school; and
    * an HMAC signature from a paired school server, so an unattended school can
      verify its licence the same way it sends heartbeats.

    An HMAC-authenticated caller carries no school id, so the licence's own
    school_code binding is what rejects a key belonging to another school.
    """
    caller_school_id = _school_verify_caller(request, data)
    if caller_school_id and data.school_code and data.school_code != caller_school_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="school_code does not match authenticated school"
        )
    result = verify_license(
        db, data.key, data.machine_fingerprint,
        school_code=data.school_code, school_id=caller_school_id or None,
    )
    return LicenseVerifyResponse(
        valid=result["valid"],
        license_type=result.get("license_type"),
        status=result.get("status"),
        valid_until=result.get("valid_until"),
        max_users=result.get("max_users"),
        plan=result.get("plan"),
        features=result.get("features"),
        school_code=result.get("school_code"),
        school_name=result.get("school_name"),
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
    try:
        lic = create_license(
            db, data.school_id, data.license_type,
            data.valid_until, data.max_users, data.max_branches,
            data.school_code, data.school_name, data.plan, data.features,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    return {"key": lic.key, "id": lic.id, "license_type": lic.license_type,
            "status": lic.status, "plan": lic.plan, "features": lic.to_dict()["features"],
            "school_code": lic.school_code, "school_name": lic.school_name}


@router.get("/school/{school_id}")
def get_school_licenses(school_id: str, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    licenses = list_school_licenses(db, school_id)
    return {
        "school_id": school_id,
        "licenses": [l.to_dict() for l in licenses],
        "total": len(licenses),
    }


@router.post("/update")
def update(data: LicenseUpdateRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Update licence terms (seats, branches, plan, features) after issue (admin-only)."""
    if (data.max_users is None and data.max_branches is None
            and data.plan is None and data.features is None):
        raise HTTPException(status_code=422, detail="Supply at least one of max_users, max_branches, plan, features")
    return update_license_terms(
        db, data.key, max_users=data.max_users, max_branches=data.max_branches,
        plan=data.plan, features=data.features, actor=admin,
    )


@router.post("/suspend")
def suspend(data: LicenseStateChangeRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Suspend a license (admin-only; reversible)."""
    return suspend_license(db, data.key, actor=admin, reason=data.reason)


@router.post("/reactivate")
def reactivate(data: LicenseStateChangeRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Lift a suspension (admin-only). Revoked licences stay revoked."""
    return reactivate_license(db, data.key, actor=admin)


@router.post("/revoke")
def revoke(data: LicenseStateChangeRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Revoke a license (admin-only; permanent — the key never verifies again)."""
    return revoke_license(db, data.key, actor=admin, reason=data.reason)


@router.post("/renew")
def renew(data: LicenseRenewRequest, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    """Renew a license by extending its expiry (admin-only)."""
    return renew_license(db, data.key, data.valid_until, actor=admin)
