"""School → Control Center reporting and update checks.

The Control Center is the operator's view of the fleet, but a deployed school
had no way to appear in it: the monitoring endpoint that feeds that view
requires a Control Center admin token, and a school server has no such
credentials. The school now posts a small public liveness report (school code,
version, dependency status) at startup and after each heartbeat, and can ask the
Control Center whether a newer release exists.

Both calls are best-effort by design — an unreachable or misconfigured Control
Center must never affect school operations — and neither carries secrets, so
nothing here needs the shared sync secret.
"""
import logging
import time
from datetime import UTC, datetime

import httpx
from sqlalchemy.orm import Session

from app.config import settings

logger = logging.getLogger(__name__)

REPORT_PATH = "/api/v1/public/schools/heartbeat"
LATEST_UPDATE_PATH = "/api/v1/updates/latest"

# The Control Center rate-limits this endpoint per source address; one school
# reporting hourly (plus a startup beat) is far inside the limit, but a restart
# loop would not be, so repeats inside this window are skipped.
MIN_REPORT_INTERVAL_SECONDS = 60

_last_report_at: float | None = None


def control_center_url() -> str:
    return (settings.control_center_url or "").rstrip("/")


def configured() -> bool:
    return bool(control_center_url())


def school_version() -> str:
    """This server's reported version.

    `build_id` is injected by the deployment (it is "0" when unset, which is not
    a version), so fall back to it only when it looks like one.
    """
    build_id = (settings.build_id or "").strip()
    if build_id and build_id != "0":
        return build_id[:50]
    return "0.0.0"


def _identity() -> dict:
    from app.core import server_identity

    try:
        return server_identity.get_server_identity() or {}
    except Exception:  # pragma: no cover - identity file is optional
        return {}


def _dependency_status() -> tuple[str, str]:
    """(database, redis) health as the school sees it, for the fleet view."""
    db_status = "ok"
    redis_status = "ok"
    try:
        from sqlalchemy import text

        from app.database import SessionLocal

        session = SessionLocal()
        try:
            session.execute(text("SELECT 1"))
        finally:
            session.close()
    except Exception:
        db_status = "error"
    try:
        from app.core.redis_client import get_redis

        redis = get_redis()
        if redis is None:
            redis_status = "disabled"
    except Exception:
        redis_status = "error"
    return db_status, redis_status


def report_to_control_center(db: Session | None = None, trigger: str = "heartbeat",
                             force: bool = False) -> dict | None:
    """Post a liveness report. Returns the Control Center's answer, if any.

    Never raises: the caller is a startup hook or the heartbeat scheduler, and a
    school must keep working when the Control Center is down.
    """
    global _last_report_at

    if not configured():
        return None

    now = time.monotonic()
    if not force and _last_report_at is not None and now - _last_report_at < MIN_REPORT_INTERVAL_SECONDS:
        logger.debug("Control Center report skipped (%ss since last one)", int(now - _last_report_at))
        return None

    identity = _identity()
    db_status, redis_status = _dependency_status()
    payload = {
        "school_code": identity.get("school_code") or settings.school_id or "",
        "domain": identity.get("school_code") or "",
        "version": school_version(),
        "server_id": identity.get("server_id", ""),
        "db_status": db_status,
        "redis_status": redis_status,
    }
    if not payload["school_code"] and not payload["domain"]:
        logger.debug("Control Center report skipped: this server has no school code yet")
        return None

    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.post(f"{control_center_url()}{REPORT_PATH}", json=payload)
    except Exception as exc:
        logger.info("Control Center unreachable (%s) — continuing without reporting",
                    type(exc).__name__)
        return None

    _last_report_at = now
    if resp.status_code != 200:
        logger.warning("Control Center rejected the heartbeat: HTTP %s", resp.status_code)
        return None

    try:
        data = resp.json()
    except ValueError:
        logger.warning("Control Center returned an unreadable heartbeat response")
        return None

    if not data.get("found"):
        # Update-only on the Control Center side: an unknown school must be added
        # there by an operator before it can report. Say so once, clearly.
        logger.warning(
            "Control Center does not know this school yet (code=%r) — add it there to see it in the fleet view",
            payload["school_code"],
        )
    else:
        logger.info(
            "Reported to Control Center (%s): license_status=%s active=%s",
            trigger, data.get("license_status"), data.get("is_active"),
        )
    return data


def check_for_update() -> dict:
    """Ask the Control Center whether a newer release exists.

    Advisory only: installation stays a deliberate, operator-driven step so a
    school never upgrades itself unattended. Returns a stable shape even when
    the Control Center is unconfigured or unreachable, so the admin UI can
    render it without special-casing errors.
    """
    current = school_version()
    if not configured():
        return {
            "configured": False,
            "current_version": current,
            "update_available": False,
            "message": "Control Center is not configured for this server",
        }
    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get(
                f"{control_center_url()}{LATEST_UPDATE_PATH}",
                params={"current_version": current},
            )
        if resp.status_code != 200:
            return {
                "configured": True,
                "current_version": current,
                "update_available": False,
                "message": f"Control Center returned HTTP {resp.status_code}",
            }
        data = resp.json() or {}
    except Exception as exc:
        return {
            "configured": True,
            "current_version": current,
            "update_available": False,
            "message": f"Control Center unreachable ({type(exc).__name__})",
        }

    if not data.get("update_available"):
        return {
            "configured": True,
            "current_version": current,
            "latest_version": current,
            "update_available": False,
            "checked_at": datetime.now(UTC).isoformat(),
        }

    return {
        "configured": True,
        "current_version": current,
        "latest_version": data.get("version"),
        "update_available": bool(data.get("version") and data.get("version") != current),
        "is_mandatory": bool(data.get("is_mandatory")),
        "changelog": data.get("changelog") or "",
        "file_size": data.get("file_size"),
        "checked_at": datetime.now(UTC).isoformat(),
    }
