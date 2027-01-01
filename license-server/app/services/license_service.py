"""License key generation and verification (cloud side)."""
import secrets
import uuid
import hashlib
import json
import base64
from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy.orm import Session
from app.models.models import SchoolLicense, LicenseStatus, LicenseAuditEvent
from app.core.config import settings


def _utcnow() -> datetime:
    """Return naive UTC datetime (compatible with SQLite storage)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _licence_features(lic: SchoolLicense) -> Optional[dict]:
    """Feature entitlements of a licence row (None = legacy, all features on)."""
    raw = getattr(lic, "features", None)
    if not raw:
        return None
    try:
        value = json.loads(raw) if isinstance(raw, str) else raw
    except (ValueError, TypeError):
        return None
    return value if isinstance(value, dict) else None


def record_license_audit(db: Session, lic: SchoolLicense, action: str,
                         previous_status: Optional[str] = None,
                         new_status: Optional[str] = None,
                         actor: Optional[str] = None,
                         detail: Optional[str] = None) -> None:
    """Append an immutable state-transition record for a license."""
    db.add(LicenseAuditEvent(
        license_key=lic.key,
        license_id=lic.id,
        action=action,
        previous_status=previous_status,
        new_status=new_status,
        actor=actor,
        detail=detail,
    ))


# Base58 alphabet (no 0/O/I/l) — must match the school ERP's generator.
_BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def _base58_encode(data: bytes) -> str:
    n = int.from_bytes(data, "big")
    chars = []
    while n > 0:
        n, r = divmod(n, 58)
        chars.append(_BASE58_ALPHABET[r])
    for byte in data:
        if byte == 0:
            chars.append("1")
        else:
            break
    return "".join(reversed(chars))


def generate_license_key(school_id: str, license_type: str = "main") -> str:
    """Generate a 256-bit licence key in the shape the school ERP accepts.

    Format: ZNV-{TYPE}-{base58(32 bytes)}-{CRC32 of the base58 part}

    The ERP's `verify_license_key_format` accepts only SAL-…, the legacy
    64-bit ZNV-XXXX-XXXX-XXXX-XXXX, and this 256-bit shape. An earlier
    16-hex-digit body was rejected there with "Invalid license key format",
    so every key issued here was unusable at the school.

    `school_id` is kept in the signature for callers, but the key is not
    derived from it: keys are random, and the binding is the stored
    `school_code`, checked at verification time.
    """
    type_code = license_type[0].upper() if license_type else "M"
    if type_code not in ("M", "B", "O", "T"):
        type_code = "M"
    body = _base58_encode(secrets.token_bytes(32))
    return f"ZNV-{type_code}-{body}-{zlib_crc32(body)}"


def zlib_crc32(data: str) -> str:
    import zlib
    return format(zlib.crc32(data.encode()) & 0xFFFFFFFF, "08X")


def create_license(db: Session, school_id: str, license_type: str = "main",
                   valid_until: Optional[str] = None,
                   max_users: int = 100, max_branches: int = 1,
                   school_code: Optional[str] = None,
                   school_name: Optional[str] = None,
                   plan: Optional[str] = None,
                   features: Optional[dict] = None) -> SchoolLicense:
    key = generate_license_key(school_id, license_type)
    issued_at = _utcnow()
    if valid_until:
        # A typo must never become a silent one-year licence: the previous
        # fallback to issued_at + 365d turned an unparseable date into a valid
        # long-lived key. Reject it instead.
        try:
            until = datetime.fromisoformat(str(valid_until).replace("Z", "+00:00"))
        except (ValueError, TypeError):
            raise ValueError(f"Invalid valid_until datetime: {valid_until!r}") from None
        if until.tzinfo is not None:
            until = until.replace(tzinfo=None)
    else:
        until = issued_at + timedelta(days=365)

    # Invariant: a licence in the ACTIVE state always expires after it was
    # issued. A back-dated request is still recorded (so it can be renewed and
    # audited) but is born EXPIRED, so no code path can ever treat it as active.
    already_expired = until <= issued_at
    status = LicenseStatus.EXPIRED.value if already_expired else LicenseStatus.ACTIVE.value

    lic = SchoolLicense(
        school_id=school_id,
        school_code=(school_code or "").strip() or None,
        school_name=(school_name or "").strip() or None,
        key=key,
        license_type=license_type,
        status=status,
        valid_from=issued_at,
        valid_until=until,
        max_users=max_users,
        max_branches=max_branches,
        plan=(plan or "").strip() or None,
        features=json.dumps(features) if isinstance(features, dict) else None,
    )
    db.add(lic)
    db.flush()
    record_license_audit(db, lic, "issue", new_status=status, detail=f"type={license_type}")
    if already_expired:
        record_license_audit(db, lic, "expire", new_status=LicenseStatus.EXPIRED.value,
                             detail=f"issued with valid_until={until.isoformat()} not after issue date")
    db.commit()
    db.refresh(lic)
    return lic


def verify_license(db: Session, key: str, machine_fingerprint: Optional[str] = None,
                   school_code: Optional[str] = None,
                   school_id: Optional[str] = None) -> dict:
    lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
    if not lic:
        return {"valid": False, "message": "License key not found"}
    if school_id is not None and lic.school_id != school_id:
        return {"valid": False, "message": "License does not belong to this school"}

    # School-binding enforcement — a license bound to a school code must only
    # be accepted by that same school. Without this check, School A could
    # activate using School B's license.
    bound_code = (lic.school_code or "").strip()
    caller_code = (school_code or "").strip()
    if bound_code and caller_code and bound_code.lower() != caller_code.lower():
        return {"valid": False, "message": "License does not belong to this school"}

    if lic.status == LicenseStatus.SUSPENDED.value:
        return {"valid": False, "message": "License has been suspended"}

    if lic.status == LicenseStatus.REVOKED.value:
        return {"valid": False, "message": "License has been revoked"}

    if lic.status == LicenseStatus.EXPIRED.value:
        return {"valid": False, "message": "License has expired"}

    if lic.valid_until and lic.valid_until < _utcnow():
        previous = lic.status
        lic.status = LicenseStatus.EXPIRED.value
        record_license_audit(db, lic, "expire", previous_status=previous, new_status=LicenseStatus.EXPIRED.value)
        db.commit()
        return {"valid": False, "message": "License has expired"}

    # Update last verified timestamp
    lic.last_verified_at = _utcnow()
    if machine_fingerprint:
        if lic.machine_fingerprint and lic.machine_fingerprint != machine_fingerprint:
            return {"valid": False, "message": "Hardware fingerprint mismatch"}
        lic.machine_fingerprint = machine_fingerprint
    db.commit()

    return {
        "valid": True,
        "license_type": lic.license_type,
        "status": lic.status,
        "valid_until": lic.valid_until.isoformat() if lic.valid_until else None,
        "max_users": lic.max_users,
        "plan": lic.plan,
        "features": _licence_features(lic),
        "school_code": lic.school_code,
        "school_name": lic.school_name,
        "message": "License is valid",
    }


def activate_license(db: Session, key: str, machine_fingerprint: str) -> dict:
    lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
    if not lic:
        return {"activated": False, "message": "License key not found"}

    if lic.machine_fingerprint and lic.machine_fingerprint != machine_fingerprint:
        return {"activated": False, "message": "Already bound to different hardware"}

    lic.machine_fingerprint = machine_fingerprint
    lic.last_verified_at = _utcnow()
    record_license_audit(db, lic, "activate", previous_status=lic.status, new_status=lic.status)
    db.commit()
    return {"activated": True, "message": "License activated successfully"}


def update_license_terms(db: Session, key: str,
                         max_users: Optional[int] = None,
                         max_branches: Optional[int] = None,
                         plan: Optional[str] = None,
                         features: Optional[dict] = None,
                         valid_until: Optional[str] = None,
                         actor: Optional[str] = None) -> dict:
    """Update the licence terms (seats, branches, plan, features, expiry) after issue.

    The Control Center's PATCH /licenses/{id} used to change only its own row,
    so a seat, plan or expiry change never reached the authority or the schools.
    Only supplied fields are changed; at least one must be supplied. Status
    transitions stay on suspend/reactivate/revoke/renew.
    """
    lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
    if not lic:
        return {"ok": False, "message": "License key not found"}
    changed: dict = {}
    if max_users is not None:
        if max_users < 1:
            return {"ok": False, "message": "max_users must be at least 1"}
        if lic.max_users != max_users:
            lic.max_users = max_users
            changed["max_users"] = max_users
    if max_branches is not None:
        if max_branches < 1:
            return {"ok": False, "message": "max_branches must be at least 1"}
        if lic.max_branches != max_branches:
            lic.max_branches = max_branches
            changed["max_branches"] = max_branches
    if plan is not None:
        clean_plan = plan.strip()
        if not clean_plan:
            return {"ok": False, "message": "plan must not be empty"}
        if lic.plan != clean_plan:
            lic.plan = clean_plan
            changed["plan"] = clean_plan
    if features is not None:
        if not isinstance(features, dict):
            return {"ok": False, "message": "features must be an object"}
        clean_features = json.dumps(features, sort_keys=True)
        current = json.dumps(_licence_features(lic) or {}, sort_keys=True) if lic.features else None
        if current != clean_features:
            lic.features = clean_features
            changed["features"] = json.dumps(features, sort_keys=True)
    if valid_until is not None:
        try:
            until = datetime.fromisoformat(str(valid_until).replace("Z", "+00:00"))
        except (ValueError, TypeError):
            return {"ok": False, "message": "Invalid valid_until datetime"}
        if until.tzinfo is not None:
            until = until.replace(tzinfo=None)
        if until <= _utcnow():
            return {"ok": False, "message": "valid_until must be in the future"}
        if lic.valid_until != until:
            lic.valid_until = until
            changed["valid_until"] = until.isoformat()
    response = {
        "ok": True, "message": "No licence terms changed", "status": lic.status,
        "max_users": lic.max_users, "max_branches": lic.max_branches, "plan": lic.plan,
        "features": _licence_features(lic),
        "valid_until": lic.valid_until.isoformat() if lic.valid_until else None,
    }
    if not changed:
        return response
    record_license_audit(db, lic, "update", previous_status=lic.status, new_status=lic.status,
                         actor=actor, detail=", ".join(f"{k}={v}" for k, v in changed.items()))
    db.commit()
    response["message"] = "License terms updated"
    response["changed"] = changed
    return response


def suspend_license(db: Session, key: str, actor: Optional[str] = None,
                    reason: Optional[str] = None) -> dict:
    """Suspend a license (reversible with `reactivate_license`)."""
    lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
    if not lic:
        return {"ok": False, "message": "License key not found"}
    if lic.status == LicenseStatus.REVOKED.value:
        return {"ok": False, "message": "License has been revoked and cannot be suspended"}
    if lic.status == LicenseStatus.SUSPENDED.value:
        return {"ok": True, "message": "License is already suspended"}
    previous = lic.status
    lic.status = LicenseStatus.SUSPENDED.value
    record_license_audit(db, lic, "suspend", previous_status=previous,
                         new_status=LicenseStatus.SUSPENDED.value, actor=actor, detail=reason)
    db.commit()
    return {"ok": True, "message": "License suspended", "status": lic.status}


def reactivate_license(db: Session, key: str, actor: Optional[str] = None) -> dict:
    """Lift a suspension.

    Suspension was a one-way door: the Control Center could suspend a licence
    here, but activating it again only changed the Control Center's own row, so
    the school kept failing verification with "License has been suspended" while
    the operator saw "active". Revocation stays permanent by design; an expired
    licence must be renewed, not reactivated.
    """
    lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
    if not lic:
        return {"ok": False, "message": "License key not found"}
    if lic.status == LicenseStatus.REVOKED.value:
        return {"ok": False, "message": "License has been revoked and cannot be reactivated"}
    if lic.valid_until is not None and lic.valid_until <= _utcnow():
        return {"ok": False, "message": "License has expired — renew it instead"}
    if lic.status == LicenseStatus.ACTIVE.value:
        return {"ok": True, "message": "License is already active", "status": lic.status}
    previous = lic.status
    lic.status = LicenseStatus.ACTIVE.value
    record_license_audit(db, lic, "reactivate", previous_status=previous,
                         new_status=LicenseStatus.ACTIVE.value, actor=actor)
    db.commit()
    return {"ok": True, "message": "License reactivated", "status": lic.status}


def revoke_license(db: Session, key: str, actor: Optional[str] = None,
                   reason: Optional[str] = None) -> dict:
    """Revoke a license (permanent — the key must never verify again)."""
    lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
    if not lic:
        return {"ok": False, "message": "License key not found"}
    if lic.status == LicenseStatus.REVOKED.value:
        return {"ok": True, "message": "License is already revoked"}
    previous = lic.status
    lic.status = LicenseStatus.REVOKED.value
    record_license_audit(db, lic, "revoke", previous_status=previous,
                         new_status=LicenseStatus.REVOKED.value, actor=actor, detail=reason)
    db.commit()
    return {"ok": True, "message": "License revoked", "status": lic.status}


def renew_license(db: Session, key: str, valid_until: str,
                  actor: Optional[str] = None) -> dict:
    """Renew a license by extending its expiry (not valid for revoked licenses)."""
    lic = db.query(SchoolLicense).filter(SchoolLicense.key == key).first()
    if not lic:
        return {"ok": False, "message": "License key not found"}
    if lic.status == LicenseStatus.REVOKED.value:
        return {"ok": False, "message": "License has been revoked and cannot be renewed"}
    try:
        until = datetime.fromisoformat(valid_until.replace("Z", "+00:00"))
        if until.tzinfo is not None:
            until = until.replace(tzinfo=None)
    except (ValueError, TypeError):
        return {"ok": False, "message": "Invalid valid_until datetime"}
    # Renewing must move the expiry forward; a past date cannot make a licence
    # active again (the school would otherwise report "renewed" and still fail
    # verification on the next heartbeat).
    if until <= _utcnow():
        return {"ok": False, "message": "valid_until must be in the future"}
    previous = lic.status
    lic.valid_until = until
    if previous == LicenseStatus.EXPIRED.value:
        lic.status = LicenseStatus.ACTIVE.value
    record_license_audit(db, lic, "renew", previous_status=previous,
                         new_status=lic.status, actor=actor,
                         detail=f"valid_until={until.isoformat()}")
    db.commit()
    return {"ok": True, "message": "License renewed", "status": lic.status,
            "valid_until": until.isoformat()}


def get_license_audit(db: Session, key: Optional[str] = None,
                      limit: int = 100, offset: int = 0) -> list:
    query = db.query(LicenseAuditEvent)
    if key:
        query = query.filter(LicenseAuditEvent.license_key == key)
    return query.order_by(LicenseAuditEvent.created_at.desc()).offset(offset).limit(limit).all()


def list_school_licenses(db: Session, school_id: str) -> list:
    return db.query(SchoolLicense).filter(
        SchoolLicense.school_id == school_id
    ).order_by(SchoolLicense.created_at.desc()).all()
