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
import hashlib
import hmac
import json
import logging
from datetime import UTC, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import is_placeholder_sync_secret, settings
from app.database import get_db
from app.models.heartbeat import SchoolHeartbeat
from app.models.license import License, LicenseStatus
from app.models.school import School
from app.services import license_service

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


HEARTBEAT_MAX_CLOCK_SKEW = timedelta(minutes=5)   # future tolerance (sender ahead)
HEARTBEAT_REPLAY_WINDOW = timedelta(minutes=10)   # past tolerance (captured request)


def _heartbeat_seen_before(payload: HeartbeatPayload, signature: str) -> bool:
    """Whether this exact signed heartbeat was already accepted (VER-002).

    A captured request is byte-identical, so ``server_id``, ``timestamp`` and
    the signature digest together identify a replay without any request body
    knowledge. The marker lives only for the replay window; distinct genuine
    heartbeats carry fresh timestamps/signatures and are never blocked.

    Fail-open: if Redis is unreachable, duplicates may pass (they only create
    duplicate telemetry rows — `_build_control` reads license state from the
    DB, never from the payload, so replays cannot change authorization).
    """
    digest = hashlib.sha256(
        f"{payload.server_id}|{payload.timestamp}|{signature}".encode()
    ).hexdigest()
    key = f"hb-replay:{payload.server_id}:{digest}"
    ttl = int(HEARTBEAT_REPLAY_WINDOW.total_seconds())
    try:
        from app.core.redis_client import get_redis
        redis = get_redis()
        if redis is None:
            return False
        stored = redis.set(key, 1, nx=True, ex=ttl)
        if stored is False:
            logger.warning(
                "Heartbeat replay blocked (repeat of an accepted signature) "
                "from %s",
                payload.server_id,
            )
        return stored is False
    except Exception as exc:
        logger.warning("Heartbeat replay cache unavailable; allowing request: %s", exc)
        return False


def _timestamp_within_bounds(ts_value: str) -> bool:
    """Whether a signed heartbeat timestamp is inside the accepted window.

    ZEN-038: the previous predicate was
    ``abs(now - ts) > SKEW and (now - ts) > REPLAY_WINDOW``. For a timestamp in
    the future ``now - ts`` is negative, so the second clause was always false
    and a timestamp arbitrarily far ahead was accepted (and stayed replayable
    until the receiver's clock caught up). The two bounds are now checked
    separately and unconditionally.
    """
    try:
        ts = datetime.fromisoformat(ts_value)
    except (ValueError, TypeError):
        return False
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=UTC)
    now = datetime.now(UTC)
    if ts > now + HEARTBEAT_MAX_CLOCK_SKEW:
        return False
    if ts < now - HEARTBEAT_REPLAY_WINDOW:
        return False
    return True


def _verify_hmac(secret: str, payload: HeartbeatPayload, x_server_id: str | None,
                 x_hmac_signature: str | None) -> bool:
    """Verify heartbeat authenticity.

    Current scheme (preferred): the signature covers
    ``timestamp|server_id|canonical_json(body)`` and the timestamp must lie
    inside the accepted window (see ``_timestamp_within_bounds``).

    Legacy scheme: ``HMAC(school_code)`` binds none of the request fields, so it
    is disabled by default (ZEN-037). It is honoured only when the deployment
    explicitly sets ``HEARTBEAT_ALLOW_LEGACY_HMAC=true`` — and even then the
    server-id equality and timestamp bounds still apply. Use it only to migrate
    a mixed-version fleet, never as a permanent mode.
    """
    if not x_hmac_signature:
        return False

    # These checks apply to BOTH schemes: the request's identity and freshness
    # must hold regardless of how the signature was produced.
    if not x_server_id or x_server_id != payload.server_id:
        return False
    ts_value = payload.timestamp or ""
    if not _timestamp_within_bounds(ts_value):
        return False

    # ── Legacy scheme: HMAC(school_code) — explicit opt-in only ──
    # `is True` (not truthiness) so a mocked/None settings object cannot enable it.
    if getattr(settings, "heartbeat_allow_legacy_hmac", False) is True:
        legacy_expected = hmac.new(
            secret.encode(), payload.school_code.encode(), hashlib.sha256
        ).hexdigest()
        if hmac.compare_digest(legacy_expected, x_hmac_signature):
            logger.warning(
                "Heartbeat from %s uses the LEGACY school_code-only HMAC. The "
                "signature does not bind server_id/timestamp/body — migrate this "
                "school server to the timestamped scheme and disable "
                "HEARTBEAT_ALLOW_LEGACY_HMAC.",
                x_server_id or payload.server_id,
            )
            return True

    # ── Current scheme: timestamp + server_id + body ──
    body_json = json.dumps(payload.model_dump(), sort_keys=True, separators=(",", ":"))
    # X-Timestamp is delivered via the payload in the current scheme; the sender
    # also mirrors it in the X-Timestamp header. Prefer the payload value so the
    # signed message is unambiguous.
    message = f"{ts_value}|{x_server_id}|{body_json}".encode()
    expected = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, x_hmac_signature)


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


@router.post("/heartbeat", response_model=HeartbeatResponse)
def license_heartbeat(
    payload: HeartbeatPayload,
    request: Request,
    db: Session = Depends(get_db),
    x_server_id: str | None = Header(default=None),
    x_hmac_signature: str | None = Header(default=None),
):
    """Receive heartbeat from school servers (HMAC-verified when secret configured).

    Persists the heartbeat and returns control directives so org license actions
    are applied by the school promptly (≤1 heartbeat interval).

    Signature acceptance (when SYNC_SECRET is configured):
      - v2: HMAC-SHA256 of ``school_code.server_id.license_key`` (preferred)
      - legacy: HMAC-SHA256 of ``school_code`` (accepted for rolling upgrades)
    Missing or invalid signatures are rejected; when no secret is configured
    (dev only) heartbeats are accepted with a warning.
    """
    # Through FastAPI these are always str|None. The isinstance guard also keeps
    # direct calls (tests, internal tooling) from passing the unresolved Header
    # default into the comparison below.
    signature = x_hmac_signature if isinstance(x_hmac_signature, str) else None
    caller_server_id = x_server_id if isinstance(x_server_id, str) else None

    secret = settings.sync_secret or ""

    if settings.is_production and is_placeholder_sync_secret(secret):
        # Defence in depth (audit ZEN-033): `Settings.validate()` already refuses
        # the placeholder values shipped in the example env files at production
        # startup. The receiver must never treat a repository-published value as
        # authentication either, in case that validation is ever bypassed.
        logger.error("Heartbeat refused: SYNC_SECRET is a known placeholder value")
        raise HTTPException(
            status_code=503,
            detail=(
                "Heartbeat authentication is misconfigured on this server. "
                "Set SYNC_SECRET to a strong random value on both peers."
            ),
        )

    if not secret:
        # Fail closed in production: an unauthenticated heartbeat lets anyone
        # write liveness rows for schools they do not own. Outside production we
        # keep accepting (with a loud warning) so a local stack can be brought
        # up before secrets are configured.
        if settings.is_production:
            logger.error("Heartbeat refused: SYNC_SECRET is not configured")
            raise HTTPException(
                status_code=503,
                detail=(
                    "Heartbeat authentication is not configured on this server. "
                    "Set SYNC_SECRET to the same value on both peers."
                ),
            )
        logger.warning(
            "Heartbeat accepted WITHOUT authentication — SYNC_SECRET is not set "
            "(allowed outside production only)"
        )

    if secret:
        if not signature:
            raise HTTPException(status_code=401, detail="Missing X-HMAC-Signature")
        if not _verify_hmac(secret, payload, caller_server_id, signature):
            logger.warning(
                "Heartbeat rejected: bad HMAC from %s", caller_server_id or payload.server_id
            )
            raise HTTPException(status_code=401, detail="Invalid HMAC signature")
    # VER-002 replay dedup — run exactly once per request (the underlying
    # set() marks the request as seen as a side effect).
    if signature and _heartbeat_seen_before(payload, signature):
        raise HTTPException(status_code=401, detail="Duplicate heartbeat detected")

    status = "ok"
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
            notify_backup_status_change(db, payload.school_code or payload.server_id, bool(payload.backup_healthy))
        except Exception:
            logger.debug("backup status alert skipped for %s", payload.school_code)

    control = ControlDirective() if status == "rejected" else _build_control(db, payload)

    logger.info(
        "Heartbeat from %s (role=%s, school=%s, version=%s, ip=%s, control=%s)",
        payload.server_id, payload.server_role, payload.school_code, payload.version,
        client_ip, control.model_dump(exclude_defaults=True),
    )
    return HeartbeatResponse(
        status=status,
        received_at=datetime.now(UTC).isoformat(),
        control=control,
    )
