"""License key generation and verification (cloud side)."""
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


def generate_license_key(school_id: str, license_type: str = "main") -> str:
    """Generate a deterministic license key.
    Format: ZNV-{TYPE}-{BASE58_HASH}-{CRC32}
    """
    raw = f"{school_id}:{license_type}:{uuid.uuid4().hex}:{_utcnow().isoformat()}"
    hash_part = hashlib.sha256(raw.encode()).hexdigest()[:16].upper()
    crc = zlib_crc32(hash_part)
    type_code = license_type[0].upper() if license_type else "M"
    return f"ZNV-{type_code}-{hash_part}-{crc}"


def zlib_crc32(data: str) -> str:
    import zlib
    return format(zlib.crc32(data.encode()) & 0xFFFFFFFF, "08X")


def create_license(db: Session, school_id: str, license_type: str = "main",
                   valid_until: Optional[str] = None,
                   max_users: int = 100, max_branches: int = 1,
                   school_code: Optional[str] = None) -> SchoolLicense:
    key = generate_license_key(school_id, license_type)
    until = None
    if valid_until:
        try:
            until = datetime.fromisoformat(valid_until)
            if until.tzinfo is not None:
                until = until.replace(tzinfo=None)
        except (ValueError, TypeError):
            until = _utcnow() + timedelta(days=365)
    else:
        until = _utcnow() + timedelta(days=365)

    lic = SchoolLicense(
        school_id=school_id,
        school_code=(school_code or "").strip() or None,
        key=key,
        license_type=license_type,
        status=LicenseStatus.ACTIVE.value,
        valid_from=_utcnow(),
        valid_until=until,
        max_users=max_users,
        max_branches=max_branches,
    )
    db.add(lic)
    db.flush()
    record_license_audit(db, lic, "issue", new_status=LicenseStatus.ACTIVE.value, detail=f"type={license_type}")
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
        "school_code": lic.school_code,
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


def suspend_license(db: Session, key: str, actor: Optional[str] = None,
                    reason: Optional[str] = None) -> dict:
    """Suspend a license (reversible — reactivate by re-activating the school flow)."""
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
