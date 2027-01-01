import asyncio
import secrets
import hashlib
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require_owner, verify_token
from app.database import get_db
from app.models.license import License, LicenseType, LicenseStatus
from app.models.customer import Customer
from app.services.audit import record_audit, redact_license_keys
from app.services import license_features
from app.schemas.license import (
    LicenseCreate,
    LicenseMaskedResponse,
    LicenseResponse,
    LicenseListResponse,
    LicenseValidateRequest,
    LicenseValidateResponse,
    LicenseKeyGenerateRequest,
    LicenseKeyGenerateResponse,
    LicenseKeyRevealRequest,
    LicenseKeyRevealResponse,
    LicenseUpdate,
)
from app.services.license_server_service import (
    generate_license_on_server, verify_license_on_server_public,
    suspend_license_on_server, revoke_license_on_server, renew_license_on_server,
    reactivate_license_on_server, update_license_on_server,
)
from app.config import settings

router = APIRouter()


def generate_secure_license_key() -> str:
    """Generate a cryptographically secure license key.

    Format: ZNV-{24 base58 chars}-{4 char checksum}
    Example: ZNV-7xK9mP2qR5wXAB12CD345678-8F3A
    """
    # Base58 alphabet (excludes similar-looking characters)
    alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

    # Generate 24 bytes of cryptographically secure random data
    random_bytes = secrets.token_bytes(24)

    # Encode to base58
    n = int.from_bytes(random_bytes, "big")
    chars = []
    while n > 0:
        n, r = divmod(n, 58)
        chars.append(alphabet[r])
    base58 = "".join(reversed(chars))

    # Pad to ensure consistent length
    base58 = base58.rjust(34, "1")

    # Generate CRC32 checksum (4 chars)
    checksum_data = f"ZNV-{base58}".encode()
    crc = hashlib.md5(checksum_data).hexdigest()[:4].upper()

    return f"ZNV-{base58[:24]}-{crc}"


def verify_license_key_format(license_key: str) -> bool:
    """Verify license key format.
    
    Accepts:
    - Control-center format: ZNV-{24 base58 chars}-{4 hex checksum}
    - License-server format: ZNV-{M|B|O|T}-{base58 43-44 chars}-{CRC32 8 chars}
    - License-server legacy: ZNV-{M|B|O|T}-{16 hex chars}-{8 hex chars CRC}
    """
    import re
    # Control-center format: ZNV-{24 base58 chars}-{4 hex checksum}
    cc_pattern = r"^ZNV-[A-Za-z0-9]{24}-[A-F0-9]{4}$"
    # License-server V2 format: ZNV-{M|B|O|T}-{base58 43-44 chars}-{CRC32 8 chars}
    ls_v2_pattern = r"^ZNV-[MBOT]-[1-9A-HJ-NP-Za-km-z]{43,44}-[A-F0-9]{8}$"
    # License-server legacy format: ZNV-{M|B|O|T}-{16 hex chars}-{8 hex chars CRC}
    ls_legacy_pattern = r"^ZNV-[MBOT]-[A-F0-9]{16}-[A-F0-9]{8}$"
    return (bool(re.match(cc_pattern, license_key)) or 
            bool(re.match(ls_v2_pattern, license_key)) or 
            bool(re.match(ls_legacy_pattern, license_key)))


@router.get("", response_model=LicenseListResponse)
def list_licenses(
    customer_id: int | None = None,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    query = db.query(License)
    if customer_id:
        query = query.filter(License.customer_id == customer_id)
    total = query.count()
    licenses = query.order_by(License.created_at.desc()).offset(skip).limit(limit).all()
    return LicenseListResponse(
        items=[LicenseMaskedResponse.model_validate(l) for l in licenses],
        total=total,
    )


@router.get("/audit")
def license_audit(
    limit: int = 100, offset: int = 0,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    """Control Center administrative audit history (newest first)."""
    from app.services.audit import list_audit_logs
    events = list_audit_logs(db, limit=limit, offset=offset)
    return {
        "events": [
            {
                "id": e.id,
                "actor": e.actor,
                "action": e.action,
                "entity_type": e.entity_type,
                "entity_id": e.entity_id,
                "detail": redact_license_keys(e.detail),
                "ip": e.ip,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in events
        ],
        "total": len(events),
    }


@router.post("", response_model=LicenseResponse, status_code=201)
def create_license(
    data: LicenseCreate,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    # Generate secure license key
    license_key = generate_secure_license_key()
    features = (
        license_features.normalise_features(data.features)
        if data.features is not None
        else license_features.plan_features(data.plan)
    )

    lic = License(
        customer_id=data.customer_id,
        license_key=license_key,
        license_type=data.license_type,
        plan=data.plan,
        features=license_features.dump_features(features),
        seats=data.seats,
        expires_at=datetime.fromisoformat(data.expires_at.replace("Z", "+00:00")),
        notes=data.notes,
        status=LicenseStatus.PENDING,
    )
    db.add(lic)
    db.commit()
    db.refresh(lic)
    record_audit(db, "license.create", "license", lic.id,
                 detail=f"customer_id={data.customer_id} type={data.license_type.value}")
    db.commit()
    return lic


@router.post("/generate-key", response_model=LicenseResponse, status_code=201)
def generate_license_key_endpoint(
    data: LicenseKeyGenerateRequest,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    """Generate a license key via external license server and create local record."""
    customer = db.query(Customer).filter(Customer.id == data.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    features = (
        license_features.normalise_features(data.features)
        if data.features is not None
        else license_features.plan_features(data.plan)
    )
    # Call external license server to generate license
    import asyncio
    result = asyncio.run(generate_license_on_server(
        school_id=str(data.customer_id),
        license_type=data.license_type.value if hasattr(data.license_type, 'value') else str(data.license_type),
        valid_until=data.expires_at,
        max_users=data.seats,
        max_branches=1,
        # Bind the key to this school and carry its name to the school installer.
        school_code=customer.school_code,
        school_name=customer.name,
        plan=data.plan,
        features=features,
    ))
    
    if not result:
        raise HTTPException(status_code=502, detail="Failed to generate license on license server")
    
    license_key = result["key"]
    
    lic = License(
        customer_id=data.customer_id,
        license_key=license_key,
        license_type=data.license_type,
        plan=data.plan,
        features=license_features.dump_features(features),
        seats=data.seats,
        expires_at=datetime.fromisoformat(data.expires_at.replace("Z", "+00:00")),
        notes=data.notes,
        status=LicenseStatus.ACTIVE,
        activated_at=datetime.now(timezone.utc),
        is_active=True,
    )
    db.add(lic)
    db.commit()
    db.refresh(lic)
    record_audit(db, "license.issue", "license", lic.id,
                 detail=f"customer_id={data.customer_id} type={data.license_type.value} (issued via license server)")
    db.commit()
    return lic


@router.get("/{license_id}", response_model=LicenseMaskedResponse)
def get_license(
    license_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    return LicenseMaskedResponse.model_validate(lic)


@router.patch("/{license_id}", response_model=LicenseMaskedResponse)
def update_license(
    license_id: int,
    data: LicenseUpdate,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")

    update_data = data.model_dump(exclude_unset=True)
    if "expires_at" in update_data and update_data["expires_at"]:
        update_data["expires_at"] = datetime.fromisoformat(
            update_data["expires_at"].replace("Z", "+00:00")
        )
    if "status" in update_data and update_data["status"]:
        update_data["status"] = LicenseStatus(update_data["status"])

    terms_changed = any(k in update_data for k in ("seats", "plan", "features"))
    features_value = None
    if "features" in update_data:
        # The column stores JSON text; None clears back to legacy (all allowed).
        features_value = license_features.normalise_features(update_data["features"])
        update_data["features"] = license_features.dump_features(features_value)
    for key, val in update_data.items():
        setattr(lic, key, val)
    db.commit()
    db.refresh(lic)

    # Seats, plan and features live in the authority too: a change here must
    # reach the licence server, otherwise schools keep the old limits/features.
    synced = None
    if terms_changed:
        synced = asyncio.run(update_license_on_server(
            lic.license_key,
            max_users=lic.seats if "seats" in update_data else None,
            plan=lic.plan if "plan" in update_data else None,
            features=features_value if "features" in update_data else None,
        ))
    record_audit(
        db, "license.update", "license", lic.id,
        detail=("fields=" + ",".join(sorted(update_data))
                + ("" if (not terms_changed or synced) else " (license server propagation FAILED)")),
    )
    db.commit()
    return LicenseMaskedResponse.model_validate(lic)


@router.post("/validate", response_model=LicenseValidateResponse)
def validate_license(
    req: LicenseValidateRequest,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    """Validate a license key for a school (admin-auth required)."""
    return _validate_local_license(req, db)


@router.post("/validate-public", response_model=LicenseValidateResponse)
def validate_license_public(req: LicenseValidateRequest, db: Session = Depends(get_db)):
    local = _validate_local_license(req, db, record=False)
    if not local.valid:
        return local

    lic = db.query(License).filter(License.license_key == req.license_key).one()
    customer = db.query(Customer).filter(Customer.id == lic.customer_id).one()
    result = asyncio.run(verify_license_on_server_public(
        license_key=req.license_key,
        machine_fingerprint=req.machine_fingerprint,
        school_code=customer.school_code,
    ))
    if result is not None and not result.get("valid"):
        return LicenseValidateResponse(valid=False, message=result.get("message") or "License invalid")

    lic.last_validated = datetime.now(timezone.utc)
    db.commit()
    if result is not None:
        # The authority's entitlement set wins over the local copy, so a
        # feature change made on the licence server reaches the school too.
        authority_features = result.get("features")
        if isinstance(authority_features, dict):
            local.features = {
                str(k): bool(v) for k, v in authority_features.items()
            }
    local.message = (
        "License is valid (verified by license server)"
        if result is not None else "License is valid (local fallback)"
    )
    return local


def _validate_local_license(req: LicenseValidateRequest, db: Session, record: bool = True):
    if not verify_license_key_format(req.license_key):
        return LicenseValidateResponse(valid=False, message="Invalid license key format")

    lic = db.query(License).filter(License.license_key == req.license_key).first()
    if not lic:
        return LicenseValidateResponse(valid=False, message="License key not found")

    # Accept school_id as string or int — the School ERP sends the customer_id as string
    try:
        customer = db.query(Customer).filter(Customer.id == int(req.school_id)).first()
    except (ValueError, TypeError):
        customer = db.query(Customer).filter(Customer.school_code == req.school_id).first()
    if not customer or lic.customer_id != customer.id:
        return LicenseValidateResponse(valid=False, message="License does not belong to this school")
    if not customer.is_active:
        return LicenseValidateResponse(valid=False, message="School is deactivated")

    if not lic.is_active:
        # Say what the row actually is: a suspended licence reads as "deactivated"
        # in a support call and hides whether it was suspended or revoked.
        state = (lic.status.value or "").lower() if lic.status else ""
        return LicenseValidateResponse(
            valid=False,
            message=f"License is {state}" if state else "License is deactivated",
            status=state,
        )

    now = datetime.now(timezone.utc)
    expires = lic.expires_at
    if expires.tzinfo is None:
        from datetime import timezone as tz
        expires = expires.replace(tzinfo=tz.utc)
    if now > expires:
        return LicenseValidateResponse(
            valid=False,
            message="License has expired",
            status=LicenseStatus.EXPIRED.value,
        )

    if lic.status != LicenseStatus.ACTIVE:
        return LicenseValidateResponse(
            valid=False, message=f"License is {lic.status.value}", status=lic.status.value
        )

    if record:
        lic.last_validated = datetime.now(timezone.utc)
        db.commit()

    return LicenseValidateResponse(
        valid=True,
        plan=lic.plan,
        features=license_features.parse_features(getattr(lic, "features", None)),
        seats=lic.seats,
        expires_at=lic.expires_at.isoformat(),
        license_type=lic.license_type.value,
        status=lic.status.value,
        message="License is valid (local fallback)",
        issued_at=lic.issued_at.isoformat(),
        activated_at=lic.activated_at.isoformat() if lic.activated_at else "",
        revoked_at=lic.revoked_at.isoformat() if lic.revoked_at else "",
        seats_used=0,
        school_code=(customer.school_code or ""),
        school_name=(customer.name or ""),
    )


@router.post("/{license_id}/activate", response_model=LicenseMaskedResponse)
def activate_license(
    license_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    """Activate a license (set status to ACTIVE and set activated_at)."""
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")

    previous_status = lic.status.value
    lic.status = LicenseStatus.ACTIVE
    lic.activated_at = datetime.now(timezone.utc)
    lic.is_active = True
    db.commit()
    db.refresh(lic)
    # Mirror suspend/revoke: the licence server is the validation authority, and
    # a suspension recorded there must be lifted there too. Otherwise the school
    # keeps being refused with "License has been suspended" after reactivation.
    synced = asyncio.run(reactivate_license_on_server(lic.license_key))
    record_audit(db, "license.activate", "license", lic.id,
                 detail=(f"status {previous_status} -> active"
                         + ("" if synced else " (license server propagation FAILED)")))
    db.commit()
    return LicenseMaskedResponse.model_validate(lic)


@router.post("/{license_id}/suspend", response_model=LicenseMaskedResponse)
def suspend_license(
    license_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")

    previous_status = lic.status.value
    lic.status = LicenseStatus.SUSPENDED
    lic.is_active = False
    db.commit()
    db.refresh(lic)
    # Best-effort propagation: the license server is the validation authority,
    # so a suspended license must stop verifying there too.
    synced = asyncio.run(suspend_license_on_server(lic.license_key))
    record_audit(db, "license.suspend", "license", lic.id,
                 detail=(f"status {previous_status} -> suspended"
                         + ("" if synced else " (license server propagation FAILED)")))
    db.commit()
    return LicenseMaskedResponse.model_validate(lic)


@router.post("/{license_id}/revoke", response_model=LicenseMaskedResponse)
def revoke_license(
    license_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")

    previous_status = lic.status.value
    lic.status = LicenseStatus.REVOKED
    lic.is_active = False
    lic.revoked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(lic)
    # Best-effort propagation: a revoked license must never verify VALID at the
    # license server (the validation authority).
    synced = asyncio.run(revoke_license_on_server(lic.license_key))
    record_audit(db, "license.revoke", "license", lic.id,
                 detail=(f"status {previous_status} -> revoked"
                         + ("" if synced else " (license server propagation FAILED)")))
    db.commit()
    return LicenseMaskedResponse.model_validate(lic)


@router.post("/{license_id}/renew", response_model=LicenseMaskedResponse)
def renew_license(
    license_id: int,
    data: LicenseUpdate,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    """Renew a license by extending its expiry (admin-only).

    Accepts {"expires_at": "..."} in the body. Reactivates an expired license.
    """
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    if not data.expires_at:
        raise HTTPException(status_code=400, detail="expires_at is required for renewal")

    previous_status = lic.status.value
    new_expires = datetime.fromisoformat(data.expires_at.replace("Z", "+00:00"))
    lic.expires_at = new_expires
    if lic.status == LicenseStatus.EXPIRED:
        lic.status = LicenseStatus.ACTIVE
        lic.is_active = True
    db.commit()
    db.refresh(lic)
    synced = asyncio.run(renew_license_on_server(lic.license_key, lic.expires_at.isoformat()))
    record_audit(db, "license.renew", "license", lic.id,
                 detail=(f"expires_at={lic.expires_at.isoformat()} (was {previous_status})"
                         + ("" if synced else " (license server propagation FAILED)")))
    db.commit()
    return LicenseMaskedResponse.model_validate(lic)


@router.post("/{license_id}/deactivate")
def deactivate_license(
    license_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    """Legacy endpoint — sets is_active to False."""
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    lic.is_active = False
    db.commit()
    record_audit(db, "license.deactivate", "license", lic.id, detail="is_active -> false")
    db.commit()
    return {"ok": True}

def _requester_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else ""


@router.post("/{license_id}/reveal", response_model=LicenseKeyRevealResponse)
def reveal_license_key(
    license_id: int,
    body: LicenseKeyRevealRequest,
    request: Request,
    db: Session = Depends(get_db),
    payload: dict = Depends(verify_token),
):
    """Show the raw licence key again.

    Every read path masks the key, so an operator who handed it over and lost
    it had no way to read it back. Reveal is:
      * team-gated — owner/admin, support and sales only; finance and developer
        are denied (their teams never get the permission key);
      * password-confirmed — the caller re-enters their own password (or the
        environment admin password), so a stolen bearer token is not enough;
      * audited — both the success and every denial are written to the audit
        log with the actor, team and IP.
    """
    import hmac as _hmac

    from app.api.v1.endpoints.auth import _staff_user
    from app.core.team_permissions import can_reveal_license_key, normalise_team
    from app.services import admin_auth

    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")

    user = _staff_user(db, payload)
    email = (user.email if user else None) or payload.get("email") or "admin"
    team = user.team if user else None
    ip = _requester_ip(request)

    if not can_reveal_license_key(team):
        record_audit(db, "license.key.reveal_denied", "license", lic.id,
                     detail=f"team={normalise_team(team) or 'owner'} not allowed",
                     actor=email, ip=ip)
        db.commit()
        raise HTTPException(status_code=403, detail="Your team cannot view licence keys")

    password_ok = False
    if user is not None and getattr(user, "password_hash", ""):
        password_ok = admin_auth.verify_password(body.password, user.password_hash)
    env_password = settings.super_admin_password or ""
    if not password_ok and env_password:
        password_ok = _hmac.compare_digest(body.password, env_password)

    if not password_ok:
        record_audit(db, "license.key.reveal_denied", "license", lic.id,
                     detail="password confirmation failed", actor=email, ip=ip)
        db.commit()
        raise HTTPException(status_code=401, detail="Password confirmation failed")

    record_audit(db, "license.key.reveal", "license", lic.id,
                 detail=f"customer_id={lic.customer_id}", actor=email, ip=ip)
    db.commit()
    return LicenseKeyRevealResponse(license_key=lic.license_key)


@router.post("/{license_id}/reissue", response_model=LicenseResponse, status_code=201)
def reissue_license_key(
    license_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_owner),
):
    """Rotate a licence key: mint a fresh key, invalidate the old one.

    The old key is revoked at the Control Center and at the licence authority
    (best effort) so it can never verify again; the new key inherits the
    customer, plan, seats and expiry of the old one. The new raw key is
    returned once (every later read path masks it) and the whole action is
    audited.
    """
    old = db.query(License).filter(License.id == license_id).first()
    if not old:
        raise HTTPException(status_code=404, detail="License not found")

    customer = db.query(Customer).filter(Customer.id == old.customer_id).first()
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found")

    features = license_features.parse_features(old.features)
    result = asyncio.run(generate_license_on_server(
        school_id=str(customer.id),
        license_type=old.license_type.value if hasattr(old.license_type, "value") else str(old.license_type),
        valid_until=old.expires_at.isoformat() if old.expires_at else "",
        max_users=old.seats,
        max_branches=1,
        school_code=customer.school_code,
        school_name=customer.name,
        plan=old.plan,
        features=features,
    ))
    if not result:
        raise HTTPException(status_code=502, detail="Failed to re-issue the licence on the licence server")

    new_lic = License(
        customer_id=old.customer_id,
        license_key=result["key"],
        license_type=old.license_type,
        plan=old.plan,
        features=old.features,
        seats=old.seats,
        expires_at=old.expires_at,
        notes=f"Re-issued from licence #{old.id}",
        status=LicenseStatus.ACTIVE,
        activated_at=datetime.now(timezone.utc),
        is_active=True,
    )
    db.add(new_lic)

    old.status = LicenseStatus.REVOKED
    old.is_active = False
    old.revoked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(new_lic)

    synced = asyncio.run(revoke_license_on_server(old.license_key))
    record_audit(db, "license.reissue", "license", new_lic.id,
                 detail=(f"rotated licence #{old.id} -> #{new_lic.id}"
                         + ("" if synced else " (licence server propagation FAILED)")))
    db.commit()
    return new_lic
