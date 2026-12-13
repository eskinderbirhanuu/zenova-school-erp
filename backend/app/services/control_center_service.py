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
import json
import logging
import os
import time
from datetime import UTC, datetime
from pathlib import Path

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


def _remembered_url_path() -> Path:
    """Where the URL of the Control Center that licensed this server is kept."""
    data_dir = Path(os.environ.get("SERVER_ID_FILE", "/data/server_id.json")).parent
    return data_dir / "control_center.json"


def remember_control_center(url: str) -> None:
    """Remember which Control Center issued this server's licence.

    A school installed from the Control Center never has CONTROL_CENTER_URL in
    its environment, so `report_to_control_center` returned None and the school
    was invisible to the fleet: the operator could suspend a licence and nothing
    happened. The authority that issued the key is the Control Center, so its URL
    is recorded here at activation time.
    """
    url = (url or "").strip().rstrip("/")
    if not url:
        return
    path = _remembered_url_path()
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"url": url, "saved_at": datetime.now(UTC).isoformat()}, indent=2))
    except OSError:
        logger.warning("Could not remember the Control Center URL", exc_info=True)


def control_center_url() -> str:
    url = (settings.control_center_url or "").strip()
    if url:
        return url.rstrip("/")
    try:
        remembered = json.loads(_remembered_url_path().read_text()).get("url", "")
    except (OSError, ValueError):
        remembered = ""
    return str(remembered or "").rstrip("/")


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
    school_code = identity.get("school_code") or ""
    if not school_code and db is not None and identity.get("school_id"):
        # The identity file stores the school UUID, but the Control Center knows
        # the school by its code (TSR-001). Without this lookup the report was
        # skipped as "no school code yet" and the school never appeared in the
        # fleet view.
        try:
            from app.models.school import School

            row = db.query(School).filter(School.id == identity["school_id"]).first()
            school_code = (row.code if row else "") or ""
        except Exception:
            logger.debug("Could not read the school code for the heartbeat", exc_info=True)
            school_code = ""
    payload = {
        "school_code": school_code or settings.school_id or "",
        "domain": school_code or "",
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

    if db is not None and isinstance(data.get("control"), dict):
        # Apply the operator's directive (suspend / release) exactly as the
        # licence heartbeat does, so a school installed from the Control Center
        # obeys it. Fail-closed: a suspend persists on the server identity.
        try:
            from app.services.heartbeat_service import apply_remote_control

            apply_remote_control(db, data)
        except Exception:
            logger.warning("Could not apply the Control Center directive", exc_info=True)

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
