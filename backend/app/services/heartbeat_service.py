"""License server heartbeat — periodic license validation from school servers."""
import hashlib
import hmac
import json
import logging
import secrets
import time
from datetime import UTC, datetime, timedelta, timezone

import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.core.constants import HEARTBEAT_INTERVAL_HOURS
from app.core.redis_client import get_redis
from app.models.server import ServerIdentity
from app.utils.circuit_breaker import CircuitBreaker

logger = logging.getLogger(__name__)

LICENSE_SERVER_URL = settings.license_server_url
_heartbeat_breaker = CircuitBreaker("heartbeat", failure_threshold=3, recovery_timeout=120)


def _generate_hmac(timestamp: str, server_id: str, body: dict, secret: str) -> str:
    """HMAC-SHA256 over timestamp + server_id + canonical body.

    Binding the timestamp into the signature makes captured headers useless
    beyond a short replay window; binding the body prevents payload tampering.
    The server applies the same canonicalization (sorted keys, separators)."""
    body_json = json.dumps(body, sort_keys=True, separators=(",", ":"))
    message = f"{timestamp}|{server_id}|{body_json}".encode()
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def _apply_suspend_to_identity(db: Session, message: str | None) -> None:
    """Persist the suspend directive on server_identities (H1: fail-closed
    past the Redis TTL) *and* set the short-TTL Redis lock for fast effect."""
    identity = db.query(ServerIdentity).first()
    if isinstance(identity, ServerIdentity):
        if not identity.remote_suspend:
            identity.remote_suspend = True
            identity.remote_suspend_message = (message or "License suspended by ZENOVA")[:500]
            identity.remote_suspend_at = datetime.now(UTC)
            db.commit()
    r = get_redis()
    if r is not None:
        try:
            r.setex("license:status", 300, json.dumps({
                "valid": False,
                "policy_rejected": True,
                "restrict_nfc": True,
                "restrict_qr": True,
                "restrict_import": True,
                "restrict_id_card": True,
                "message": message or "License suspended by ZENOVA",
            }))
        except Exception:
            logger.warning("Failed to set Redis suspend lock")


def apply_remote_control(db: Session, data: dict) -> None:
    """Apply org-issued control directives from the heartbeat response.

    - suspend: persist on server_identities (durable, fail-closed — H1) and
      force `license:status` to a locked state (short TTL) so all
      license-gated features fail fast.
    - force_verify: drop the cached license status so the next check re-verifies.
    """
    control = data.get("control") or {}
    if not isinstance(control, dict):
        return
    message = str(control.get("message") or "License suspended by ZENOVA")
    try:
        if control.get("force_verify"):
            r = get_redis()
            if r is not None:
                r.delete("license:status")
        # Feature entitlements delivered with the heartbeat: when they differ
        # from the cached licence status (or the cache is empty), drop the cache
        # so the next feature check re-verifies against the authority and picks
        # up the new set (e.g. NFC enabled on the licence — no reinstall).
        features = data.get("features")
        if isinstance(features, dict) and not control.get("suspend"):
            r = get_redis()
            if r is not None:
                try:
                    cached_raw = r.get("license:status")
                    cached = json.loads(cached_raw) if cached_raw else {}
                    if cached.get("features") != features:
                        r.delete("license:status")
                        logger.info("Remote control: feature set changed — licence status cache cleared")
                except Exception:
                    logger.warning("Failed to refresh the cached licence features", exc_info=True)
                    r.delete("license:status")
        if control.get("suspend"):
            _apply_suspend_to_identity(db, message)
            logger.warning("Remote control applied: license suspended (%s)", message)
        else:
            # No suspend directive from the org — release any durable suspend
            # (e.g. the org re-activated the license/school between heartbeats).
            identity = db.query(ServerIdentity).first()
            if isinstance(identity, ServerIdentity) and identity.remote_suspend:
                identity.remote_suspend = False
                identity.remote_suspend_message = None
                identity.remote_suspend_at = None
                db.commit()
                r = get_redis()
                if r is not None:
                    try:
                        r.delete("license:status")
                    except Exception:
                        logger.warning("Failed to clear Redis suspend lock")
                logger.info("Remote control: durable suspend released")
    except Exception:
        logger.exception("Failed to apply remote control directives")


def _resolve_school_code(db: Session, identity) -> str:
    """The school code the authority knows (identity stores only the UUID)."""
    code = getattr(identity, "school_code", None)
    if isinstance(code, str) and code:
        return code
    school_id = getattr(identity, "school_id", None)
    if isinstance(school_id, str) and school_id:
        from app.models.school import School

        school = db.query(School).filter(School.id == school_id).first()
        if school is not None and getattr(school, "code", None):
            return school.code
    if settings.school_id:
        return settings.school_id
    return identity.server_id


def _current_license_key(db: Session, identity) -> str:
    """The key this server was activated with (ServerIdentity has no key column)."""
    key = getattr(identity, "current_license_key", None)
    if isinstance(key, str) and key:
        return key
    from app.models.license import License

    licence = (
        db.query(License)
        .filter(License.deleted_at.is_(None))
        .order_by(License.created_at.desc())
        .first()
    )
    return (getattr(licence, "key", None) or "") if licence is not None else ""


def _post_heartbeat(content: bytes, headers: dict) -> dict:
    """POST the signed heartbeat to the authority list, first answer wins.

    `ZENOVA_AUTHORITY_URLS` can list a public authority (the Cloudflare Worker)
    before the LAN licence server, so a school outside the LAN still reports.
    A transport failure or a non-200 moves on to the next URL; when none
    answers, the last transport error or HTTP error is raised so the caller's
    Control Center fallback and error persistence behave as before.
    """
    bases = settings.authority_url_list() or ([LICENSE_SERVER_URL] if LICENSE_SERVER_URL else [])
    if not bases:
        raise RuntimeError("No license authority URL configured")

    last_error: Exception | None = None
    for base in bases:
        try:
            r = httpx.post(
                f"{base}/api/v1/heartbeat",
                content=content,
                headers=headers,
                timeout=15.0,
            )
        except Exception as exc:
            last_error = exc
            logger.warning(
                "Heartbeat authority unreachable at %s (%s) — trying the next authority URL",
                base, type(exc).__name__,
            )
            continue
        try:
            r.raise_for_status()
        except Exception as exc:
            last_error = exc
            logger.warning(
                "Heartbeat rejected by %s with HTTP %s — trying the next authority URL",
                base, getattr(r, "status_code", "?"),
            )
            continue
        data = r.json()
        if isinstance(data, dict):
            data.setdefault("authority_url", base)
        return data

    if last_error is not None:
        raise last_error
    raise RuntimeError("No license authority answered the heartbeat")


def send_heartbeat(db: Session) -> dict:
    """Send heartbeat to license server with HW fingerprint. Returns server response."""
    identity = db.query(ServerIdentity).first()
    if not identity:
        return {"status": "error", "message": "Server not initialized"}

    school_code = _resolve_school_code(db, identity)
    # No hardcoded fallback secret: when SYNC_SECRET is not configured we simply
    # omit the HMAC header (the org/CC side also treats missing secret as
    # "no authentication required"). A hardcoded default like
    # "dev-heartbeat-secret" would silently reject every heartbeat when only one
    # side has a real secret configured, and normalizes a known key.
    sync_secret = settings.sync_secret or ""

    timestamp = datetime.now(UTC).isoformat()
    payload = {
        "server_id": identity.server_id,
        "school_code": school_code,
        "server_role": identity.server_role,
        "version": settings.build_id or "0",
        "timestamp": timestamp,
        "license_key": _current_license_key(db, identity),
    }

    # Backup health rides along with every heartbeat (Control Center alerts on staleness).
    try:
        from app.services.backup_service import backup_status as _backup_status
        bs = _backup_status()
        payload["backup_status"] = bs
        payload["backup_healthy"] = bool(bs.get("healthy"))
    except Exception as exc:  # never fail a heartbeat because of backup bookkeeping
        logger.warning("backup_status for heartbeat failed: %s", exc)
        payload["backup_status"] = {"healthy": False, "reason": "status_error"}
        payload["backup_healthy"] = False

    # CPU load snapshot (non-blocking sample) for the CC fleet monitor.
    try:
        import psutil
        payload["cpu_percent"] = round(float(psutil.cpu_percent(interval=None)), 1)
    except Exception as exc:
        logger.warning("cpu_percent for heartbeat failed: %s", exc)

    def _do_heartbeat():
        body = json.dumps(payload, separators=(",", ":"), default=str).encode()
        ts = str(int(time.time()))
        nonce = secrets.token_urlsafe(12)
        headers = {
            "X-Server-ID": identity.server_id,
            "X-Timestamp": timestamp,
            "X-Heartbeat-Timestamp": ts,
            "X-Heartbeat-Nonce": nonce,
            "Content-Type": "application/json",
        }
        if sync_secret:
            # SECURITY (A-12): the signature covers the identity, a timestamp, a
            # nonce and the exact body bytes, so a captured heartbeat cannot be
            # replayed or altered.
            from app.core.heartbeat_auth import heartbeat_signature
            headers["X-HMAC-Signature"] = heartbeat_signature(
                sync_secret,
                school_code,
                identity.server_id,
                payload.get("license_key") or "",
                ts,
                nonce,
                body,
            )
        return _post_heartbeat(body, headers)

    try:
        data = _heartbeat_breaker.call(_do_heartbeat)

        if isinstance(data, dict) and data.get("status") == "rejected":
            # A-12: the authority answered 200 with status=rejected. That is a
            # failed heartbeat, not a success: surface it instead of pretending
            # the school is reporting normally.
            identity.last_heartbeat_error = "Heartbeat rejected by the authority (signature or replay check)"
            db.commit()
            return data

        identity.last_seen = datetime.now(UTC)
        identity.last_heartbeat_error = None
        db.commit()

        apply_remote_control(db, data)
        _report_to_control_center(db)

        return data
    except httpx.HTTPStatusError as e:
        # A Control Center is the customer-facing authority but has no
        # /api/v1/heartbeat route: its public school heartbeat is the control
        # channel (report_to_control_center applies the suspend/release
        # directive itself). Fall back to it instead of failing every hour.
        if e.response is not None and e.response.status_code == 404:
            report = _report_to_control_center(db)
            if isinstance(report, dict) and report.get("found"):
                identity.last_seen = datetime.now(UTC)
                identity.last_heartbeat_error = None
                db.commit()
                return {
                    "status": "ok",
                    "authority": "control_center",
                    "control": report.get("control") or {},
                    "features": report.get("features") or {},
                }
            identity.last_heartbeat_error = "Control Center heartbeat failed or unknown school"
            db.commit()
            return {"status": "error", "message": identity.last_heartbeat_error}
        return _record_heartbeat_error(db, identity, e)
    except Exception as e:
        return _record_heartbeat_error(db, identity, e)


def _record_heartbeat_error(db: Session, identity, error: Exception) -> dict:
    identity.last_heartbeat_error = str(error)[:500]
    db.commit()
    logger.warning("Heartbeat failed: %s", error)
    return {"status": "error", "message": str(error)}


def _report_to_control_center(db: Session) -> dict | None:
    """Keep the operator's fleet view current alongside the licence heartbeat.

    Best-effort and independent of the licence authority: a school with no
    Control Center configured simply skips it.
    """
    try:
        from app.services.control_center_service import report_to_control_center

        return report_to_control_center(db, trigger="heartbeat")
    except Exception:
        logger.debug("Control Center report skipped", exc_info=True)
        return None


def check_heartbeat_due(db: Session) -> bool:
    """Check if heartbeat is due for any active server identity."""
    identity = db.query(ServerIdentity).first()
    if not identity:
        return False
    last_seen = getattr(identity, "last_seen", None)
    if not last_seen:
        return True
    from app.core.timeutils import as_utc

    elapsed = datetime.now(UTC) - as_utc(last_seen)
    return elapsed >= timedelta(hours=HEARTBEAT_INTERVAL_HOURS)


def run_heartbeat_if_due(db: Session) -> dict | None:
    """Send heartbeat if enough time has passed since last one."""
    if check_heartbeat_due(db):
        return send_heartbeat(db)
    return None


def notify_backup_status_change(db, school_code: str, healthy: bool) -> None:
    """CC-side fleet alert on backup-health transitions (no repeat spam).

    healthy=False when previous sample was healthy/absent -> one alert.
    healthy=True right after an unhealthy stretch -> recovery notice.
    Called best-effort by the heartbeat receiver; never raises.
    """
    try:
        from sqlalchemy.orm import Session as _Session  # noqa: F401
        from app.models.heartbeat import SchoolHeartbeatMetrics
        from app.models.user import User as UserModel
        from app.models.user_role import UserRole
        from app.services.communication_service import send_notification

        prev = (
            db.query(SchoolHeartbeatMetrics)
            .filter(SchoolHeartbeatMetrics.school_code == school_code)
            .order_by(SchoolHeartbeatMetrics.received_at.desc())
            .offset(1)
            .first()
        )
        if healthy:
            if prev is None or prev.backup_healthy is not False:
                return  # no recovery to announce
            title = f"Fleet recovered — backup healthy again: {school_code}"
        else:
            if prev is not None and prev.backup_healthy is False:
                return  # already alerting
            title = f"Fleet alert — backup unhealthy: {school_code}"

        recipients = set(
            u.id for u in db.query(UserModel).filter(UserModel.is_active == True, UserModel.is_superuser == True).all()
        )
        from app.models.role import Role
        cc_staff_ids = (
            db.query(UserRole.user_id)
            .join(UserModel, UserModel.id == UserRole.user_id)
            .filter(UserModel.is_active == True)
            .join(Role, Role.id == UserRole.role_id)
            .filter(Role.name.in_(["ZENOVA_CORPORATE_ADMIN", "ZENOVA_SUPPORT"]))
            .all()
        )
        recipients.update(r[0] for r in cc_staff_ids)
        for uid in recipients:
            send_notification(
                db, uid, title,
                f"Backup health transition reported by school server {school_code}.",
                notification_type="fleet_alert", reference_type="backup_status",
                reference_id=school_code, school_id=None,
            )
    except Exception:
        logger.warning("backup status notification failed for %s", school_code, exc_info=True)


def purge_old_telemetry(db, metrics_days: int = 30, heartbeat_days: int = 90) -> dict:
    """Retention for fleet telemetry: drop old metric samples and heartbeats.

    Keeps the newest heartbeat per school regardless of age (fleet last-seen).
    """
    from datetime import timedelta
    from sqlalchemy import func as sa_func
    from app.models.heartbeat import SchoolHeartbeat, SchoolHeartbeatMetrics

    now = datetime.now(timezone.utc)
    metrics_cutoff = now - timedelta(days=metrics_days)
    heartbeat_cutoff = now - timedelta(days=heartbeat_days)

    # newest heartbeat per school (by received_at) — never deleted
    newest_hb_ids = []
    for school_code, latest_ts in (
        db.query(SchoolHeartbeat.school_code, sa_func.max(SchoolHeartbeat.received_at))
        .group_by(SchoolHeartbeat.school_code)
        .all()
    ):
        if latest_ts is None:
            continue
        latest = (
            db.query(SchoolHeartbeat.id)
            .filter(SchoolHeartbeat.school_code == school_code, SchoolHeartbeat.received_at == latest_ts)
            .first()
        )
        if latest:
            newest_hb_ids.append(latest[0])

    m_old = db.query(SchoolHeartbeatMetrics).filter(SchoolHeartbeatMetrics.received_at < metrics_cutoff)
    m_deleted = m_old.delete(synchronize_session=False)

    hb_q = db.query(SchoolHeartbeat).filter(SchoolHeartbeat.received_at < heartbeat_cutoff)
    if newest_hb_ids:
        hb_q = hb_q.filter(~SchoolHeartbeat.id.in_(newest_hb_ids))
    hb_deleted = hb_q.delete(synchronize_session=False)

    db.commit()
    return {"metrics_deleted": m_deleted, "heartbeats_deleted": hb_deleted}
