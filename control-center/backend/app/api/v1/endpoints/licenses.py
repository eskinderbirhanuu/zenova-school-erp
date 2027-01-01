import asyncio
import secrets
import hashlib
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import verify_token
from app.database import get_db
from app.models.license import License, LicenseType, LicenseStatus
from app.models.customer import Customer
from app.services.audit import (
    audit_context, count_audit_logs, list_audit_logs, record_audit,
)
from app.services import license_features
from app.services.license_keys import mask_license_key, mask_license_keys
from app.schemas.license import (
    LicenseCreate,
    LicenseResponse,
    LicenseListResponse,
    LicenseValidateRequest,
    LicenseValidateResponse,
    LicenseKeyGenerateRequest,
    LicenseKeyGenerateResponse,
    LicenseUpdate,
)
from app.services.license_server_service import (
    generate_license_on_server, verify_license_on_server, verify_license_on_server_public,
    suspend_license_on_server, revoke_license_on_server, renew_license_on_server,
    reactivate_license_on_server, update_license_on_server,
)
from app.config import settings

router = APIRouter()


def _masked(lic: License) -> LicenseResponse:
    """Read/update response for a license: the raw key is shown only once,
    by the endpoints that issue it. Stored/returned values stay masked here."""
    response = LicenseResponse.model_validate(lic)
    response.license_key = mask_license_key(lic.license_key)
    return response


def _as_utc(value):
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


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
    _admin: dict = Depends(verify_token),
):
    query = db.query(License)
    if customer_id:
        query = query.filter(License.customer_id == customer_id)
    total = query.count()
    licenses = query.order_by(License.created_at.desc(), License.id.desc()).offset(skip).limit(limit).all()
    return LicenseListResponse(items=[_masked(lic) for lic in licenses], total=total)


@router.get("/audit")
def license_audit(
    limit: int = 100, offset: int = 0,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    """Control Center administrative audit history (newest first)."""
    events = list_audit_logs(db, limit=limit, offset=offset)
    return {
        "events": [
            {
                "id": e.id,
                "actor": e.actor,
                "action": e.action,
                "entity_type": e.entity_type,
                "entity_id": e.entity_id,
                "detail": mask_license_keys(e.detail or ""),
                "ip": e.ip,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in events
        ],
        "total": count_audit_logs(db),
    }


@router.post("", response_model=LicenseResponse, status_code=201)
def create_license(
    data: LicenseCreate,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    actor, ip = audit_context(request, _admin)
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
                 detail=f"customer_id={data.customer_id} type={data.license_type.value}",
                 actor=actor, ip=ip)
    db.commit()
    return lic


@router.post("/generate-key", response_model=LicenseResponse, status_code=201)
def generate_license_key_endpoint(
    data: LicenseKeyGenerateRequest,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    """Generate a license key via external license server and create local record."""
    actor, ip = audit_context(request, _admin)
    customer = db.query(Customer).filter(Customer.id == data.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    features = (
        license_features.normalise_features(data.features)
        if data.features is not None
        else license_features.plan_features(data.plan)
    )
    # Call external license server to generate license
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
                 detail=f"customer_id={data.customer_id} type={data.license_type.value} (issued via license server)",
                 actor=actor, ip=ip)
    db.commit()
    return lic


@router.get("/{license_id}", response_model=LicenseResponse)
def get_license(
    license_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    return _masked(lic)


@router.patch("/{license_id}", response_model=LicenseResponse)
def update_license(
    license_id: int,
    data: LicenseUpdate,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    actor, ip = audit_context(request, _admin)

    raw_update = data.model_dump(exclude_unset=True)
    requested_fields = sorted(raw_update.keys())
    update_data = dict(raw_update)
    previous_status = lic.status
    now = datetime.now(timezone.utc)

    new_status = update_data.pop("status", None)
    if new_status is not None:
        new_status = LicenseStatus(new_status)

    target_expires = None
    if "expires_at" in update_data:
        raw_exp = update_data["expires_at"]
        if raw_exp is None:
            raise HTTPException(status_code=422, detail="expires_at must be an ISO-8601 datetime")
        parsed = datetime.fromisoformat(str(raw_exp).replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        target_expires = parsed.astimezone(timezone.utc)
        update_data["expires_at"] = target_expires.replace(tzinfo=None)

    # Validate lifecycle transitions before touching the row. Revocation is
    # permanent and expiry can never be moved into the past behind the
    # authority's back.
    if new_status is not None:
        if lic.status == LicenseStatus.REVOKED and new_status != LicenseStatus.REVOKED:
            raise HTTPException(
                status_code=409,
                detail="License has been revoked and cannot be changed to another status",
            )
        if new_status == LicenseStatus.ACTIVE:
            if lic.status == LicenseStatus.EXPIRED and target_expires is None:
                raise HTTPException(status_code=409, detail="License has expired; renew it instead")
            effective_expiry = target_expires or _as_utc(lic.expires_at)
            if effective_expiry is not None and effective_expiry <= now:
                raise HTTPException(status_code=409, detail="License has expired; renew it instead")

    if target_expires is not None:
        if lic.status == LicenseStatus.REVOKED:
            raise HTTPException(
                status_code=409,
                detail="License has been revoked; its expiry cannot be changed",
            )
        if target_expires <= now:
            raise HTTPException(status_code=422, detail="expires_at must be in the future")

    features_value = None
    if "features" in update_data:
        # The column stores JSON text; None clears back to legacy (all allowed).
        features_value = license_features.normalise_features(update_data["features"])
        update_data["features"] = license_features.dump_features(features_value)

    for key, val in update_data.items():
        setattr(lic, key, val)

    if new_status is not None:
        lic.status = new_status
        if new_status == LicenseStatus.ACTIVE:
            lic.is_active = True
            if lic.activated_at is None:
                lic.activated_at = now
        elif new_status == LicenseStatus.REVOKED:
            lic.is_active = False
            if lic.revoked_at is None:
                lic.revoked_at = now
        else:
            # suspended / expired / pending are not usable states.
            lic.is_active = False

    db.commit()
    db.refresh(lic)

    # Seats, plan, features and expiry live in the authority too: a change here
    # must reach the licence server, otherwise schools keep the old terms.
    propagated = True
    if any(k in update_data for k in ("seats", "plan", "features", "expires_at")):
        synced_terms = asyncio.run(update_license_on_server(
            lic.license_key,
            max_users=lic.seats if "seats" in update_data else None,
            plan=lic.plan if "plan" in update_data else None,
            features=features_value if "features" in update_data else None,
            valid_until=target_expires.isoformat() if target_expires is not None else None,
        ))
        propagated = propagated and bool(synced_terms)

    if new_status == LicenseStatus.SUSPENDED:
        propagated = propagated and bool(asyncio.run(suspend_license_on_server(lic.license_key)))
    elif new_status == LicenseStatus.ACTIVE and previous_status != LicenseStatus.ACTIVE:
        propagated = propagated and bool(asyncio.run(reactivate_license_on_server(lic.license_key)))
    elif new_status == LicenseStatus.REVOKED and previous_status != LicenseStatus.REVOKED:
        propagated = propagated and bool(asyncio.run(revoke_license_on_server(lic.license_key)))

    record_audit(
        db, "license.update", "license", lic.id,
        detail=("fields=" + ",".join(requested_fields)
                + ("" if propagated else " (license server propagation FAILED)")),
        actor=actor, ip=ip,
    )
    db.commit()
    return _masked(lic)


@router.post("/validate", response_model=LicenseValidateResponse)
def validate_license(
    req: LicenseValidateRequest,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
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
    if result is not None:
        # The authority's entitlement set wins over the local copy, so a
        # feature/plan/seat/expiry change made on the licence server reaches
        # the school AND persists locally for later reads.
        authority_features = result.get("features")
        if isinstance(authority_features, dict):
            normalised = {str(k): bool(v) for k, v in authority_features.items()}
            lic.features = license_features.dump_features(normalised)
            local.features = normalised
        plan = result.get("plan")
        if isinstance(plan, str) and plan.strip():
            lic.plan = plan.strip()
            local.plan = lic.plan
        seats = result.get("max_users")
        if isinstance(seats, int) and not isinstance(seats, bool) and seats >= 1:
            lic.seats = seats
            local.seats = seats
        valid_until = result.get("valid_until")
        if isinstance(valid_until, str) and valid_until.strip():
            try:
                parsed = datetime.fromisoformat(valid_until.replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                lic.expires_at = parsed.astimezone(timezone.utc).replace(tzinfo=None)
                local.expires_at = lic.expires_at.isoformat()
            except ValueError:
                pass
    db.commit()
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
        return LicenseValidateResponse(
            valid=False,
            message="License is deactivated",
            status=lic.status.value,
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


@router.post("/{license_id}/activate", response_model=LicenseResponse)
def activate_license(
    license_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    """Activate a license (set status to ACTIVE and set activated_at)."""
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    actor, ip = audit_context(request, _admin)
    if lic.status == LicenseStatus.REVOKED:
        raise HTTPException(status_code=409, detail="License has been revoked and cannot be reactivated")
    now = datetime.now(timezone.utc)
    if lic.status == LicenseStatus.EXPIRED or (_as_utc(lic.expires_at) is not None and _as_utc(lic.expires_at) <= now):
        raise HTTPException(status_code=409, detail="License has expired; renew it instead")

    previous_status = lic.status.value
    lic.status = LicenseStatus.ACTIVE
    lic.activated_at = now
    lic.is_active = True
    db.commit()
    db.refresh(lic)
    # Mirror suspend/revoke: the licence server is the validation authority, and
    # a suspension recorded there must be lifted there too. Otherwise the school
    # keeps being refused with "License has been suspended" after reactivation.
    synced = asyncio.run(reactivate_license_on_server(lic.license_key))
    record_audit(db, "license.activate", "license", lic.id,
                 detail=(f"status {previous_status} -> active"
                         + ("" if synced else " (license server propagation FAILED)")),
                 actor=actor, ip=ip)
    db.commit()
    return _masked(lic)


@router.post("/{license_id}/suspend", response_model=LicenseResponse)
def suspend_license(
    license_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    actor, ip = audit_context(request, _admin)
    if lic.status == LicenseStatus.REVOKED:
        raise HTTPException(status_code=409, detail="License has been revoked and cannot be suspended")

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
                         + ("" if synced else " (license server propagation FAILED)")),
                 actor=actor, ip=ip)
    db.commit()
    return _masked(lic)


@router.post("/{license_id}/revoke", response_model=LicenseResponse)
def revoke_license(
    license_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    actor, ip = audit_context(request, _admin)

    previous_status = lic.status.value
    lic.status = LicenseStatus.REVOKED
    lic.is_active = False
    if lic.revoked_at is None:
        lic.revoked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(lic)
    # Best-effort propagation: a revoked license must never verify VALID at the
    # license server (the validation authority).
    synced = asyncio.run(revoke_license_on_server(lic.license_key))
    record_audit(db, "license.revoke", "license", lic.id,
                 detail=(f"status {previous_status} -> revoked"
                         + ("" if synced else " (license server propagation FAILED)")),
                 actor=actor, ip=ip)
    db.commit()
    return _masked(lic)


@router.post("/{license_id}/renew", response_model=LicenseResponse)
def renew_license(
    license_id: int,
    data: LicenseUpdate,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    """Renew a license by extending its expiry (admin-only).

    Accepts {"expires_at": "..."} in the body. Reactivates an expired license.
    """
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    actor, ip = audit_context(request, _admin)
    if not data.expires_at:
        raise HTTPException(status_code=400, detail="expires_at is required for renewal")
    if lic.status == LicenseStatus.REVOKED:
        raise HTTPException(status_code=409, detail="License has been revoked and cannot be renewed")

    previous_status = lic.status.value
    new_expires = datetime.fromisoformat(data.expires_at.replace("Z", "+00:00"))
    if new_expires.tzinfo is None:
        new_expires = new_expires.replace(tzinfo=timezone.utc)
    new_expires = new_expires.astimezone(timezone.utc)
    if new_expires <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="expires_at must be in the future")
    lic.expires_at = new_expires.replace(tzinfo=None)
    if lic.status == LicenseStatus.EXPIRED:
        lic.status = LicenseStatus.ACTIVE
        lic.is_active = True
    db.commit()
    db.refresh(lic)
    synced = asyncio.run(renew_license_on_server(lic.license_key, lic.expires_at.isoformat()))
    record_audit(db, "license.renew", "license", lic.id,
                 detail=(f"expires_at={lic.expires_at.isoformat()} (was {previous_status})"
                         + ("" if synced else " (license server propagation FAILED)")),
                 actor=actor, ip=ip)
    db.commit()
    return _masked(lic)


@router.delete("/{license_id}")
def delete_license(
    license_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    """Delete a revoked/suspended/expired/pending license row (never an active one).

    Active licenses must be revoked first. Before deleting, the authority is
    asked to revoke the key (and confirm it is not valid) so a deleted row can
    never leave a live key at the license server.
    """
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    actor, ip = audit_context(request, _admin)
    if lic.status == LicenseStatus.ACTIVE or lic.is_active:
        raise HTTPException(
            status_code=409,
            detail="License is active. Revoke the license before deleting it.",
        )
    revoked = asyncio.run(revoke_license_on_server(lic.license_key))
    if not revoked:
        check = asyncio.run(verify_license_on_server(lic.license_key))
        if not isinstance(check, dict) or check.get("valid") is not False:
            raise HTTPException(
                status_code=409,
                detail=("Could not confirm the license is invalid at the license authority; "
                        "license was not deleted"),
            )
    lic_id = lic.id
    status_value = lic.status.value
    db.delete(lic)
    db.commit()
    record_audit(db, "license.delete", "license", lic_id,
                 detail=f"deleted license (was {status_value})", actor=actor, ip=ip)
    db.commit()
    return {"ok": True}


@router.post("/{license_id}/deactivate")
def deactivate_license(
    license_id: int,
    request: Request,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    """Legacy endpoint — sets is_active to False."""
    lic = db.query(License).filter(License.id == license_id).first()
    if not lic:
        raise HTTPException(status_code=404, detail="License not found")
    actor, ip = audit_context(request, _admin)
    lic.is_active = False
    db.commit()
    record_audit(db, "license.deactivate", "license", lic.id, detail="is_active -> false",
                 actor=actor, ip=ip)
    db.commit()
    return {"ok": True}
