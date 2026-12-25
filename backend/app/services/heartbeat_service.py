"""License server heartbeat — periodic license validation from school servers."""
import json
import hmac
import hashlib
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict
from sqlalchemy.orm import Session
import httpx
from app.config import settings
from app.core.constants import HEARTBEAT_INTERVAL_HOURS
from app.core.redis_client import get_redis
from app.models.school import School
from app.models.server import ServerIdentity
from app.models.license import License
from app.utils.circuit_breaker import CircuitBreaker

logger = logging.getLogger(__name__)

LICENSE_SERVER_URL = settings.license_server_url
_heartbeat_breaker = CircuitBreaker("heartbeat", failure_threshold=3, recovery_timeout=120)


def _generate_hmac(school_code: str, secret: str, server_id: str = "", license_key: str = "") -> str:
    """HMAC-SHA256 over the heartbeat identity fields (not just school_code).

    v2 format signs ``school_code.server_id.license_key`` so a captured
    signature cannot be replayed for a different server or license. The org
    side still accepts the legacy school_code-only signature for rolling
    upgrades.
    """
    message = f"{school_code}.{server_id}.{license_key}"
    return hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()


def apply_remote_control(data: Dict) -> None:
    """Apply org-issued control directives from the heartbeat response.

    - suspend: force `license:status` to a locked state (short TTL) so all
      license-gated features fail fast; re-verified by the next heartbeat.
    - force_verify: drop the cached license status so the next check re-verifies.
    """
    control = data.get("control") or {}
    if not isinstance(control, dict):
        return
    try:
        r = get_redis()
        if control.get("force_verify"):
            r.delete("license:status")
        if control.get("suspend"):
            message = str(control.get("message") or "License suspended by ZENOVA")
            r.setex("license:status", 300, json.dumps({
                "valid": False,
                "restrict_nfc": True,
                "restrict_qr": True,
                "restrict_import": True,
                "restrict_id_card": True,
                "message": message,
            }))
            logger.warning("Remote control applied: license suspended (%s)", message)
    except Exception:
        logger.exception("Failed to apply remote control directives")


def send_heartbeat(db: Session) -> Dict:
    """Send heartbeat to license server with HW fingerprint. Returns server response."""
    identity = db.query(ServerIdentity).first()
    if not identity:
        return {"status": "error", "message": "Server not initialized"}

    school_code = identity.school_code or identity.server_id
    sync_secret = settings.sync_secret
    if not sync_secret:
        logger.error("SYNC_SECRET is not configured — heartbeat cannot be authenticated")
        return {"status": "error", "message": "SYNC_SECRET is not configured"}

    payload = {
        "server_id": identity.server_id,
        "school_code": school_code,
        "server_role": identity.server_role,
        "version": settings.build_id or "0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "license_key": identity.current_license_key or "",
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
        r = httpx.post(
            f"{LICENSE_SERVER_URL}/api/v1/heartbeat",
            json=payload,
            headers={
                "X-Server-ID": identity.server_id,
                "X-HMAC-Signature": _generate_hmac(
                    school_code, sync_secret,
                    server_id=identity.server_id,
                    license_key=identity.current_license_key or "",
                ),
                "Content-Type": "application/json",
            },
            timeout=15.0,
        )
        r.raise_for_status()
        return r.json()

    try:
        data = _heartbeat_breaker.call(_do_heartbeat)

        identity.last_heartbeat = datetime.now(timezone.utc)
        identity.last_heartbeat_response = json.dumps(data)
        db.commit()

        apply_remote_control(data)

        return data
    except Exception as e:
        identity.last_heartbeat = datetime.now(timezone.utc)
        identity.last_heartbeat_error = str(e)[:500]
        db.commit()
        logger.warning("Heartbeat failed: %s", e)
        return {"status": "error", "message": str(e)}


def check_heartbeat_due(db: Session) -> bool:
    """Check if heartbeat is due for any active server identity."""
    identity = db.query(ServerIdentity).first()
    if not identity:
        return False
    if not identity.last_heartbeat:
        return True
    elapsed = datetime.now(timezone.utc) - identity.last_heartbeat
    return elapsed >= timedelta(hours=HEARTBEAT_INTERVAL_HOURS)


def run_heartbeat_if_due(db: Session) -> Optional[Dict]:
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
