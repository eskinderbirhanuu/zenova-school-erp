import json
import logging
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.customer import Customer
from app.models.heartbeat import Heartbeat
from app.models.license import License
from app.services import license_features, license_status

logger = logging.getLogger("zenova.cc.partners")

router = APIRouter()

# ─── Public heartbeat rate limiting (per-IP, in-memory; single-process CC) ───
# Same pattern as the login limiter: the Control Center is a small single-admin
# app without Redis, so a process-local window is enough. The limit is generous
# because one school beats hourly and an operator may retry during setup.
_HEARTBEAT_MAX_PER_WINDOW = 60
_HEARTBEAT_WINDOW_SECONDS = 300
_heartbeat_hits: dict[str, list[float]] = {}
_heartbeat_lock = threading.Lock()


def _check_heartbeat_rate_limit(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with _heartbeat_lock:
        hits = [
            t for t in _heartbeat_hits.get(ip, [])
            if now - t < _HEARTBEAT_WINDOW_SECONDS
        ]
        if len(hits) >= _HEARTBEAT_MAX_PER_WINDOW:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many school heartbeats from this address. Try again later.",
            )
        hits.append(now)
        _heartbeat_hits[ip] = hits


def _find_customer(db: Session, school_code: str, domain: str) -> Customer | None:
    if school_code:
        found = (
            db.query(Customer)
            .filter(func.lower(Customer.school_code) == school_code.lower())
            .first()
        )
        if found is not None:
            return found
    if domain:
        return (
            db.query(Customer)
            .filter(func.lower(Customer.domain) == domain.lower())
            .first()
        )
    return None


_PARTNERS_FILE = Path(__file__).resolve().parents[3] / "partners.json"
_REMOTE_CONFIG_FILE = Path(__file__).resolve().parents[3] / "remote_config.json"

_DEFAULT_REMOTE_CONFIG: dict[str, Any] = {
    "minimum_version": "1.0.0",
    "recommended_version": "1.0.0",
    "maintenance_mode": False,
    "message": "",
    "features": {},
}


def _load_partners() -> list[dict[str, Any]]:
    try:
        with _PARTNERS_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, list):
            return [item for item in data if isinstance(item, dict) and item.get("name")]
    except FileNotFoundError:
        logger.warning("partners.json not found at %s", _PARTNERS_FILE)
    except (json.JSONDecodeError, OSError) as exc:
        logger.warning("Failed to read partners.json: %s", exc)
    return []


def _load_remote_config() -> dict[str, Any]:
    try:
        with _REMOTE_CONFIG_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict):
            return data
    except FileNotFoundError:
        logger.warning("remote_config.json not found at %s", _REMOTE_CONFIG_FILE)
    except (json.JSONDecodeError, OSError) as exc:
        logger.warning("Failed to read remote_config.json: %s", exc)
    return dict(_DEFAULT_REMOTE_CONFIG)


def _school_payload(c: Customer, db: Session) -> dict[str, Any]:
    try:
        features = json.loads(c.features or "{}")
    except (json.JSONDecodeError, TypeError):
        features = {}
    # The licence state travels with the school so a mobile client can refuse to
    # present a login for a school that cannot serve it, instead of letting the
    # user through to a screen that will fail every call.
    status_value = license_status.status_for(db, c.id)
    locked = license_status.is_locked(status_value)
    return {
        "id": c.id,
        "name": c.name,
        "domain": c.domain,
        "code": c.domain.split(".")[0],
        "api_url": f"https://{c.domain}",
        "local_url": c.local_url or "",
        "local_url_label": c.local_url_label or "",
        "license_status": status_value,
        "locked": locked,
        "lock_message": license_status.lock_message(status_value) if locked else None,
        "branding": {
            "logo_url": c.logo_url or "",
            "primary_color": c.primary_color or "#6366F1",
            "secondary_color": c.secondary_color or "#8B5CF6",
            "accent_color": c.accent_color or "#EC4899",
            "tagline": c.tagline or "",
        },
        "features": features if isinstance(features, dict) else {},
    }


@router.get("/partners")
def list_partners() -> dict[str, Any]:
    """Public partner advertisement feed for the ZENOVA mobile app."""
    return {"partners": _load_partners()}


@router.get("/schools")
def list_schools(search: str = "", db: Session = Depends(get_db)) -> dict[str, Any]:
    """Public school discovery feed for the ZENOVA mobile app.

    Returns only the school name and its server domain for active customers —
    no emails, phones, addresses, or other sensitive data.
    """
    query = db.query(Customer).filter(Customer.is_active.is_(True))
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(Customer.name.ilike(term) | Customer.domain.ilike(term))
    items = query.order_by(Customer.name.asc()).limit(100).all()
    return {
        "schools": [
            {"name": c.name, "domain": c.domain, "code": c.domain.split(".")[0]}
            for c in items
        ]
    }


class SchoolHeartbeatRequest(BaseModel):
    school_code: str = ""
    domain: str = ""
    version: str = ""
    server_id: str = ""
    db_status: str = "ok"
    redis_status: str = "ok"


@router.post("/schools/heartbeat")
def school_heartbeat(
    data: SchoolHeartbeatRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Public liveness report from a deployed school server.

    Update-only by design: an unauthenticated caller must not be able to create
    customer rows, so an unknown school is reported back as not found and an
    operator adds it in the Control Center. Recording the beat feeds the same
    `heartbeats` table the monitoring dashboard already reads, which makes its
    "online now" figure reflect real deployments — previously only the
    admin-authenticated monitoring endpoint could write there, and a school
    server has no admin credentials.
    """
    _check_heartbeat_rate_limit(request)

    code = (data.school_code or "").strip()
    domain = (data.domain or "").strip().lower()
    if not code and not domain:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="school_code or domain is required",
        )

    customer = _find_customer(db, code, domain)
    if customer is None:
        logger.info("Heartbeat from unknown school (code=%r domain=%r)", code, domain)
        return {"found": False, "error": "unknown school"}

    version = (data.version or customer.version or "")[:50]
    customer.last_seen_at = datetime.now(timezone.utc).replace(tzinfo=None)
    if data.version:
        customer.version = version
    if data.server_id:
        customer.agent_server_id = data.server_id[:64]
    db.add(Heartbeat(
        customer_id=customer.id,
        version=version,
        uptime=0.0,
        cpu_percent=0.0,
        memory_percent=0.0,
        disk_percent=0.0,
        db_status=(data.db_status or "ok")[:20],
        redis_status=(data.redis_status or "ok")[:20],
    ))
    db.commit()

    # `status` is the fastapi status module imported at the top; a local of that
    # name broke every error path in this function (UnboundLocalError).
    licence_state = license_status.status_for(db, customer.id)
    # The reply is the only channel a Control Center-configured school reads, so
    # the control directive has to travel here. Without it, suspending a school in
    # the Control Center changed a row on the Control Center and nothing else: the
    # school never learned and kept working.
    suspended = (not customer.is_active) or str(licence_state).lower() in ("suspended", "revoked", "expired")

    # Feature entitlements of the school's current licence travel with every
    # heartbeat, so toggling NFC/QR/ID card on the licence reaches the school
    # without a reinstall (the school refreshes its cached licence status when
    # this set differs from what it last applied).
    current_licence = (
        db.query(License)
        .filter(License.customer_id == customer.id)
        .order_by(License.created_at.desc())
        .first()
    )
    features = (
        license_features.parse_features(getattr(current_licence, "features", None))
        if current_licence is not None else {}
    )

    return {
        "found": True,
        "school_code": customer.school_code,
        "is_active": bool(customer.is_active),
        "license_status": licence_state,
        "features": features,
        "control": {
            "suspend": bool(suspended),
            "force_verify": False,
            "message": (
                f"License {licence_state} — contact ZENOVA" if suspended
                else ""
            )[:200],
        },
    }


class SchoolResolveRequest(BaseModel):
    code: str


@router.post("/schools/resolve")
def resolve_school(data: SchoolResolveRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Public APU school resolution.

    Given a school code (or domain), return the school's public configuration
    and branding so the mobile app can render the school-specific login.
    Only active customers resolve.
    """
    code = (data.code or "").strip().lower()
    if not code:
        return {"found": False, "error": "code is required"}
    query = db.query(Customer).filter(Customer.is_active.is_(True))
    candidate = (
        query.filter(Customer.domain.ilike(f"{code}.%"))
        .order_by(Customer.name.asc())
        .first()
    )
    if candidate is None:
        candidate = (
            query.filter(Customer.domain.ilike(code)).first()
        )
    if candidate is None:
        # The operator's school code is the identifier a school hands to its
        # parents, so accept it as well as the domain prefix — otherwise a school
        # whose domain does not start with its code can never be resolved.
        candidate = (
            query.filter(func.lower(Customer.school_code) == code)
            .order_by(Customer.name.asc())
            .first()
        )
    if candidate is None:
        return {"found": False, "error": "school not found"}
    return {"found": True, "school": _school_payload(candidate, db)}


@router.get("/config")
def remote_config() -> dict[str, Any]:
    """Public remote configuration for the APU mobile app.

    Powers app version gating, maintenance mode, and global feature flags
    without requiring a mobile app release.
    """
    cfg = _load_remote_config()
    return {
        "minimum_version": cfg.get("minimum_version", _DEFAULT_REMOTE_CONFIG["minimum_version"]),
        "recommended_version": cfg.get("recommended_version", _DEFAULT_REMOTE_CONFIG["recommended_version"]),
        "maintenance_mode": bool(cfg.get("maintenance_mode", False)),
        "message": cfg.get("message", ""),
        "features": cfg.get("features", {}) if isinstance(cfg.get("features"), dict) else {},
    }
