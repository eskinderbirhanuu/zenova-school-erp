"""License server heartbeat — periodic license validation from school servers."""
import hashlib
import hmac
import json
import logging
from datetime import UTC, datetime, timedelta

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

    def _do_heartbeat():
        headers = {
            "X-Server-ID": identity.server_id,
            "X-Timestamp": timestamp,
            "Content-Type": "application/json",
        }
        if sync_secret:
            headers["X-HMAC-Signature"] = _generate_hmac(
                timestamp, identity.server_id, payload, sync_secret
            )
        r = httpx.post(
            f"{LICENSE_SERVER_URL}/api/v1/heartbeat",
            json=payload,
            headers=headers,
            timeout=15.0,
        )
        r.raise_for_status()
        return r.json()

    try:
        data = _heartbeat_breaker.call(_do_heartbeat)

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
