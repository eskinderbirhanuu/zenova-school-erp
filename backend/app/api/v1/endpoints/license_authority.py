"""License authority endpoints — served by ZENOVA org (super-admin) servers so
school servers can verify their licenses against the org.

This mirrors the contract of the standalone license-server project
(`/api/v1/license/ping`, `/api/v1/license/school-verify`, `/api/v1/heartbeat`)
so that `ZENOVA_LICENSE_SERVER` can point at an org deployment.

Remote control: every heartbeat is persisted (`school_heartbeats`) and the
response carries control directives derived from the school's license status
(suspend/force_verify), so org actions (revoke/suspend/renew) reach the school
within one heartbeat interval instead of the 30-minute verify cache.
"""
import hmac
import hashlib
import logging
import re
import threading
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.heartbeat import SchoolHeartbeat
from app.core.heartbeat_auth import HEARTBEAT_MAX_SKEW_SECONDS, HEARTBEAT_NONCE_TTL_SECONDS, heartbeat_signature
from app.models.license import License, LicenseStatus
from app.models.school import School
from app.services import license_service
from app.services.license_crypto import get_short_fingerprint

logger = logging.getLogger(__name__)

router = APIRouter(tags=["license-authority"])

CONTROL_SUSPENDED = LicenseStatus.SUSPENDED.value
CONTROL_REVOKED = LicenseStatus.REVOKED.value


class SchoolVerifyRequest(BaseModel):
    key: str
    machine_fingerprint: str | None = None
    tpm_sealed: str | None = None
    environment: str | None = None


class SchoolVerifyResponse(BaseModel):
    valid: bool
    license_type: str | None = None
    status: str | None = None
    valid_until: str | None = None
    max_users: int | None = None
    message: str = ""


class HeartbeatPayload(BaseModel):
    server_id: str
    school_code: str = ""
    server_role: str | None = None
    version: str = "0"
    timestamp: str | None = None
    license_key: str = ""
    # Optional telemetry (newer school servers) — fleet monitor surfaces them;
    # older servers omit them and the CC shows "no telemetry" instead of guessing.
    cpu_percent: float | None = None
    backup_healthy: bool | None = None


class ControlDirective(BaseModel):
    suspend: bool = False
    force_verify: bool = False
    message: str = ""


class HeartbeatResponse(BaseModel):
    status: str
    received_at: str
    control: ControlDirective = ControlDirective()


def _build_control(db: Session, payload: HeartbeatPayload) -> ControlDirective:
    """Derive remote-control directives from the school's license state.

    Suspended/revoked/expired licenses (or deactivated schools) → suspend now,
    so the school locks within one heartbeat interval. force_verify is set when
    the cached verification may be stale (status changed recently).
    """
    control = ControlDirective()
    school = None
    if payload.school_code:
        school = db.query(School).filter(School.code == payload.school_code).first()
    elif payload.license_key:
        lic = db.query(License).filter(License.key == payload.license_key).first()
        if lic and lic.school_id:
            school = db.query(School).filter(School.id == lic.school_id).first()

    if school is not None and not school.is_active:
        control.suspend = True
        control.message = "School deactivated by ZENOVA. Contact support."
        return control

    lic = None
    if payload.license_key:
        lic = db.query(License).filter(License.key == payload.license_key).first()
    elif school is not None:
        lic = db.query(License).filter(License.school_id == school.id, License.deleted_at.is_(None)).first()

    if lic is not None and lic.status in (LicenseStatus.SUSPENDED, LicenseStatus.REVOKED):
        control.suspend = True
        control.force_verify = True
        control.message = (
            f"License {lic.status.value} by ZENOVA. Contact support."
            if lic.status == LicenseStatus.SUSPENDED
            else "License revoked by ZENOVA."
        )
    return control


@router.get("/license/ping")
def license_ping():
    """Health probe used by `_can_reach_license_server`."""
    return {"status": "ok"}


@router.post("/license/school-verify", response_model=SchoolVerifyResponse)
def license_school_verify(data: SchoolVerifyRequest, db: Session = Depends(get_db)):
    """Public verify endpoint — called by school servers (no admin token needed)."""
    result = license_service.verify_license(db, data.key)
    if not result["valid"]:
        return SchoolVerifyResponse(valid=False, message=result["message"])

    lic = db.query(License).filter(License.key == data.key).first()
    valid_until = None
    max_users = None
    if lic:
        valid_until = lic.valid_until.isoformat() if lic.valid_until else None
        max_users = lic.max_users

    return SchoolVerifyResponse(
        valid=True,
        license_type=result.get("license_type"),
        status=lic.status.value if lic and lic.status else None,
        valid_until=valid_until,
        max_users=max_users,
        message="License is valid",
    )


async def _heartbeat_raw_body(request: Request) -> bytes:
    """The exact request bytes. Starlette caches the body, so the JSON parse still works."""
    return await request.body()


_nonce_lock = threading.Lock()
_local_nonces: dict[str, float] = {}


def _consume_heartbeat_nonce(nonce: str) -> bool:
    """True when the nonce is new and is now recorded. False when it was already used.

    Shared across workers through Redis when available. Falls back to a per-process
    table, so a replay is caught on the same worker even if Redis is down.
    """
    key = f"heartbeat:nonce:{nonce}"
    try:
        from app.core.redis_client import get_redis
        r = get_redis()
        if r is not None:
            return bool(r.set(key, "1", nx=True, ex=HEARTBEAT_NONCE_TTL_SECONDS))
    except Exception:
        logger.warning("Heartbeat nonce store unavailable; using the per-process table")
    now = time.time()
    with _nonce_lock:
        for k in [k for k, exp in _local_nonces.items() if exp < now]:
            del _local_nonces[k]
        if nonce in _local_nonces:
            return False
        _local_nonces[nonce] = now + HEARTBEAT_NONCE_TTL_SECONDS
        return True


def _heartbeat_authentic(
    secret: str,
    payload: "HeartbeatPayload",
    raw_body,
    signature: str | None,
    timestamp: str | None,
    nonce: str | None,
) -> tuple[bool, str]:
    """SECURITY (A-12): an unsigned heartbeat is refused, even when no secret is set."""
    if not secret:
        return False, "no sync_secret configured"
    if not all(isinstance(v, str) and v for v in (signature, timestamp, nonce)):
        return False, "missing signature, timestamp or nonce"
    if not isinstance(raw_body, (bytes, bytearray)):
        return False, "request body unavailable"
    try:
        ts = int(timestamp)
    except ValueError:
        return False, "bad timestamp"
    if abs(time.time() - ts) > HEARTBEAT_MAX_SKEW_SECONDS:
        return False, "stale timestamp"
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,128}", nonce):
        return False, "bad nonce"
    expected = heartbeat_signature(
        secret, payload.school_code, payload.server_id, payload.license_key or "",
        timestamp, nonce, bytes(raw_body),
    )
    if not hmac.compare_digest(expected, signature):
        return False, "bad signature"
    # Only a correctly signed request may use up a nonce.
    if not _consume_heartbeat_nonce(nonce):
        return False, "replayed nonce"
    return True, ""


@router.post("/heartbeat", response_model=HeartbeatResponse)
def license_heartbeat(
    payload: HeartbeatPayload,
    request: Request,
    db: Session = Depends(get_db),
    x_server_id: str | None = Header(default=None),
    x_hmac_signature: str | None = Header(default=None),
    x_heartbeat_timestamp: str | None = Header(default=None),
    x_heartbeat_nonce: str | None = Header(default=None),
    raw_body: bytes = Depends(_heartbeat_raw_body),
):
    """Receive heartbeat from school servers.

    SECURITY (A-12): the request must be signed (v3, see app.core.heartbeat_auth). The
    signature covers the identity fields, timestamp, nonce and body hash. It is refused
    if the timestamp is more than 5 minutes from now, or if the nonce was already used.
    Unsigned heartbeats are refused, including when no secret is configured.
    Refused heartbeats are still recorded with status "rejected".

    Persists the heartbeat and returns control directives so org license actions
    are applied by the school promptly (≤1 heartbeat interval).
    """
    secret = settings.sync_secret or ""
    authentic, reason = _heartbeat_authentic(
        secret, payload, raw_body, x_hmac_signature, x_heartbeat_timestamp, x_heartbeat_nonce,
    )
    status = "ok" if authentic else "rejected"
    if not authentic:
        logger.warning(
            "Heartbeat rejected from %s (school=%s): %s",
            x_server_id or payload.server_id, payload.school_code, reason,
        )

    client_ip = request.client.host if request.client else None

    try:
        hb = SchoolHeartbeat(
            server_id=payload.server_id,
            school_code=payload.school_code or payload.server_id,
            server_role=payload.server_role,
            version=payload.version,
            license_key=payload.license_key or None,
            ip_address=client_ip,
            status=status,
            received_at=datetime.now(timezone.utc),
        )
        db.add(hb)
        db.flush()
        if payload.cpu_percent is not None or payload.backup_healthy is not None:
            from app.models.heartbeat import SchoolHeartbeatMetrics
            db.add(SchoolHeartbeatMetrics(
                heartbeat_id=hb.id,
                school_code=hb.school_code,
                cpu_percent=payload.cpu_percent,
                backup_healthy=payload.backup_healthy,
            ))
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Failed to persist heartbeat from %s", payload.server_id)

    # CC-side fleet alert on backup-health transitions (best-effort, never raises)
    if payload.backup_healthy is not None:
        try:
            from app.services.heartbeat_service import notify_backup_status_change
            notify_backup_status_change(db, hb.school_code, bool(payload.backup_healthy))
        except Exception:
            logger.debug("backup status alert skipped for %s", hb.school_code)

    control = ControlDirective() if status == "rejected" else _build_control(db, payload)

    logger.info(
        "Heartbeat from %s (role=%s, school=%s, version=%s, ip=%s, control=%s)",
        payload.server_id, payload.server_role, payload.school_code, payload.version,
        client_ip, control.model_dump(exclude_defaults=True),
    )
    return HeartbeatResponse(
        status=status,
        received_at=datetime.now(timezone.utc).isoformat(),
        control=control,
    )