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


def apply_remote_control(data: dict) -> None:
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


def send_heartbeat(db: Session) -> dict:
    """Send heartbeat to license server with HW fingerprint. Returns server response."""
    identity = db.query(ServerIdentity).first()
    if not identity:
        return {"status": "error", "message": "Server not initialized"}

    school_code = identity.school_code or identity.server_id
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
        "license_key": identity.current_license_key or "",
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

        identity.last_heartbeat = datetime.now(UTC)
        identity.last_heartbeat_response = json.dumps(data)
        db.commit()

        apply_remote_control(data)

        return data
    except Exception as e:
        identity.last_heartbeat = datetime.now(UTC)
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
    from app.core.timeutils import as_utc

    elapsed = datetime.now(UTC) - as_utc(identity.last_heartbeat)
    return elapsed >= timedelta(hours=HEARTBEAT_INTERVAL_HOURS)


def run_heartbeat_if_due(db: Session) -> dict | None:
    """Send heartbeat if enough time has passed since last one."""
    if check_heartbeat_due(db):
        return send_heartbeat(db)
    return None
