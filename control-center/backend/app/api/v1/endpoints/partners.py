import json
import logging
import os
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import verify_token
from app.core import team_permissions as tp
from app.database import get_db
from app.models.customer import Customer
from app.models.heartbeat import Heartbeat
from app.models.license import License
from app.models.staff import StaffUser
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
    "announcement": {"enabled": False, "text": {"en": "", "am": "", "om": "", "ti": ""}},
}

# The ZENOVA announcement bar at the bottom of the mobile app (separate from the
# partner strip). One short line per language; the app picks the active one and
# falls back to English. Text is trimmed and capped; unknown fields are dropped.
_ANNOUNCEMENT_LANGS = ("en", "am", "om", "ti")
_ANNOUNCEMENT_MAX = 280


def _sanitize_announcement(raw: Any) -> dict[str, Any]:
    enabled = False
    text: dict[str, str] = {lang: "" for lang in _ANNOUNCEMENT_LANGS}
    if isinstance(raw, dict):
        enabled = raw.get("enabled") is True
        source = raw.get("text")
        if isinstance(source, dict):
            for lang in _ANNOUNCEMENT_LANGS:
                value = source.get(lang)
                if isinstance(value, str):
                    text[lang] = value.strip()[:_ANNOUNCEMENT_MAX]
    return {"enabled": enabled, "text": text}


# ─── Partner feed (public read + team-managed CRUD) ────────────────────────
#
# Storage is `app/partners.json`: either the current document shape
# `{"partners": [...], "show_to_students": false}` or a legacy bare list.
# The public feed only carries active, in-schedule partners, ordered by
# `sort_order`, and only the public fields. Management is limited to the owner/
# admin team and the sales team (`team_permissions.can_manage_partners`) and
# every write is audited. Single-process CC, so a process-local lock guards the
# read-modify-write of the file.

_PARTNER_LIMITS = {"name": 80, "tagline": 120, "description": 400}
_PARTNERS_MAX = 20
_PARTNERS_MAX_PER_WINDOW = 120
_PARTNERS_WINDOW_SECONDS = 300
_partners_hits: dict[str, list[float]] = {}
_partners_rate_lock = threading.Lock()
_partners_file_lock = threading.Lock()


def _check_partners_rate_limit(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with _partners_rate_lock:
        hits = [t for t in _partners_hits.get(ip, []) if now - t < _PARTNERS_WINDOW_SECONDS]
        if len(hits) >= _PARTNERS_MAX_PER_WINDOW:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many partner feed requests from this address. Try again later.",
            )
        hits.append(now)
        _partners_hits[ip] = hits


def _load_partner_document() -> dict[str, Any]:
    """Read partners.json as `{partners: [...], show_to_students: bool}`."""
    try:
        with _PARTNERS_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, list):
            items = data
            show = False
        elif isinstance(data, dict):
            items = data.get("partners")
            show = data.get("show_to_students") is True
        else:
            items, show = [], False
        partners = [item for item in (items or []) if isinstance(item, dict) and item.get("name")]
        return {"partners": partners, "show_to_students": show}
    except FileNotFoundError:
        logger.warning("partners.json not found at %s", _PARTNERS_FILE)
    except (json.JSONDecodeError, OSError) as exc:
        logger.warning("Failed to read partners.json: %s", exc)
    return {"partners": [], "show_to_students": False}


def _save_partner_document(document: dict[str, Any]) -> None:
    """Atomic write (temp file in the same directory + os.replace)."""
    tmp = _PARTNERS_FILE.with_name(_PARTNERS_FILE.name + ".tmp")
    with tmp.open("w", encoding="utf-8") as fh:
        json.dump(document, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    os.replace(tmp, _PARTNERS_FILE)


def _clean_text(value: Any, limit: int, *, strict: bool = False, field: str = "name") -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        if strict:
            raise ValueError(f"{field} must be text")
        return None
    trimmed = value.strip()
    if not trimmed:
        return None
    if strict and len(trimmed) > limit:
        raise ValueError(f"{field} must be at most {limit} characters")
    return trimmed[:limit]


def _is_https_url(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    trimmed = value.strip()
    if not trimmed.lower().startswith("https://") or len(trimmed) > 500:
        return False
    rest = trimmed[len("https://"):]
    host = rest.split("/", 1)[0]
    return bool(host) and "." in host and " " not in host


def _parse_bound(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _normalise_partner(item: dict[str, Any], *, strict: bool = False) -> dict[str, Any]:
    """Validate one entry; with `strict` raise ValueError for bad input."""
    name = _clean_text(item.get("name"), _PARTNER_LIMITS["name"], strict=strict, field="name")
    if not name:
        if strict:
            raise ValueError("name is required (1-80 characters)")
        raise ValueError("name")
    entry: dict[str, Any] = {"name": name}
    for field in ("tagline", "description"):
        raw = item.get(field)
        if raw is not None and not isinstance(raw, str):
            if strict:
                raise ValueError(f"{field} must be text")
            continue
        cleaned = _clean_text(raw, _PARTNER_LIMITS[field], strict=strict, field=field)
        if cleaned:
            entry[field] = cleaned
    for field in ("logo", "url"):
        raw = item.get(field) if field in item else item.get(field)
        if raw is None or (isinstance(raw, str) and not raw.strip()):
            entry[field] = None
            continue
        if not _is_https_url(raw):
            if strict:
                raise ValueError(f"{field} must be an https:// link")
            entry[field] = None
            continue
        entry[field] = raw.strip()
    active = item.get("active", True)
    if not isinstance(active, bool):
        if strict:
            raise ValueError("active must be true or false")
        active = True
    entry["active"] = active
    for field in ("start_at", "end_at"):
        raw = item.get(field)
        if raw is None or (isinstance(raw, str) and not raw.strip()):
            entry[field] = None
            continue
        parsed = _parse_bound(raw)
        if parsed is None:
            if strict:
                raise ValueError(f"{field} must be an ISO date/time")
            entry[field] = None
            continue
        entry[field] = parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    start, end = _parse_bound(entry.get("start_at")), _parse_bound(entry.get("end_at"))
    if strict and start is not None and end is not None and end <= start:
        raise ValueError("end_at must be after start_at")
    order = item.get("sort_order", 0)
    if isinstance(order, bool) or not isinstance(order, int):
        if strict:
            raise ValueError("sort_order must be a whole number")
        order = 0
    entry["sort_order"] = max(-10_000, min(10_000, order))
    return entry


def _public_partner(entry: dict[str, Any], now: datetime) -> dict[str, Any] | None:
    """What the app may see: active, in schedule, display fields only."""
    if entry.get("active") is False:
        return None
    start = _parse_bound(entry.get("start_at"))
    end = _parse_bound(entry.get("end_at"))
    if start is not None and now < start:
        return None
    if end is not None and now > end:
        return None
    out: dict[str, Any] = {"name": entry["name"]}
    for field in ("tagline", "description"):
        if entry.get(field):
            out[field] = entry[field]
    for field in ("logo", "url"):
        if entry.get(field) and _is_https_url(entry[field]):
            out[field] = entry[field]
    out["sort_order"] = entry.get("sort_order", 0)
    return out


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
def list_partners(request: Request) -> dict[str, Any]:
    """Public partner advertisement feed for the ZENOVA mobile app.

    Returns `{partners: [...], show_to_students: bool}`. Only active partners
    inside their schedule are sent, ordered by `sort_order`; internal fields
    never leave the Control Center.
    """
    _check_partners_rate_limit(request)
    document = _load_partner_document()
    now = datetime.now(timezone.utc)
    entries = []
    for index, item in enumerate(document["partners"]):
        try:
            entry = _normalise_partner(item)
        except ValueError:
            continue
        public = _public_partner(entry, now)
        if public is not None:
            entries.append((entry["sort_order"], index, public))
    entries.sort(key=lambda row: (row[0], row[1]))
    return {
        "partners": [row[2] for row in entries[:_PARTNERS_MAX]],
        "show_to_students": document["show_to_students"],
    }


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
        "announcement": _sanitize_announcement(cfg.get("announcement")),
    }


# ─── Partner management (owner/admin + sales team, audited) ─────────────────

admin_router = APIRouter()


def _require_partner_manager(payload: dict = Depends(verify_token), db: Session = Depends(get_db)) -> StaffUser:
    """Owner/admin (unrestricted) and the sales team may manage partners."""
    from app.api.v1.endpoints.teams import _caller

    user = _caller(db, payload)
    if user is None or not tp.can_manage_partners(user.team):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed to manage partners")
    return user


class PartnerBody(BaseModel):
    name: str
    tagline: str | None = None
    description: str | None = None
    logo: str | None = None
    url: str | None = None
    active: bool = True
    start_at: str | None = None
    end_at: str | None = None
    sort_order: int = 0


class PartnerPatchBody(BaseModel):
    name: str | None = None
    tagline: str | None = None
    description: str | None = None
    logo: str | None = None
    url: str | None = None
    active: bool | None = None
    start_at: str | None = None
    end_at: str | None = None
    sort_order: int | None = None


class PartnersDocumentBody(BaseModel):
    partners: list[PartnerBody]
    show_to_students: bool = False


def _validate_partners(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if len(items) > _PARTNERS_MAX:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"At most {_PARTNERS_MAX} partners are allowed",
        )
    cleaned: list[dict[str, Any]] = []
    for index, item in enumerate(items):
        try:
            cleaned.append(_normalise_partner(item, strict=True))
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"partner {index + 1}: {exc}",
            ) from exc
    return cleaned


def _audit_partners(
    db: Session,
    request: Request,
    actor: StaffUser,
    action: str,
    entity_id: str,
    detail: str,
) -> None:
    from app.services.audit import record_audit

    record_audit(
        db,
        action,
        "partner",
        entity_id,
        detail=detail,
        actor=actor.email,
        ip=request.client.host if request.client else "",
    )
    db.commit()


def _read_document_for_admin() -> dict[str, Any]:
    document = _load_partner_document()
    entries: list[dict[str, Any]] = []
    for item in document["partners"]:
        try:
            entries.append(_normalise_partner(item))
        except ValueError:
            continue
    return {"partners": entries, "show_to_students": document["show_to_students"]}


def _write_document(entries: list[dict[str, Any]], show_to_students: bool) -> dict[str, Any]:
    with _partners_file_lock:
        _save_partner_document({"partners": entries, "show_to_students": bool(show_to_students)})
    return {"partners": entries, "show_to_students": bool(show_to_students)}


@admin_router.get("")
def admin_list_partners(_actor: StaffUser = Depends(_require_partner_manager)) -> dict[str, Any]:
    """Full partner list (including inactive and out-of-schedule entries)."""
    return _read_document_for_admin()


@admin_router.put("")
def admin_replace_partners(
    body: PartnersDocumentBody,
    request: Request,
    db: Session = Depends(get_db),
    actor: StaffUser = Depends(_require_partner_manager),
) -> dict[str, Any]:
    """Replace the whole list and the `show_to_students` flag."""
    entries = _validate_partners([item.model_dump() for item in body.partners])
    document = _write_document(entries, body.show_to_students)
    _audit_partners(
        db,
        request,
        actor,
        "partners.update",
        "list",
        f"{len(entries)} partners; show_to_students={bool(body.show_to_students)}",
    )
    return document


@admin_router.post("", status_code=status.HTTP_201_CREATED)
def admin_create_partner(
    body: PartnerBody,
    request: Request,
    db: Session = Depends(get_db),
    actor: StaffUser = Depends(_require_partner_manager),
) -> dict[str, Any]:
    document = _read_document_for_admin()
    entries = document["partners"] + [body.model_dump()]
    entries = _validate_partners(entries)
    _write_document(entries, document["show_to_students"])
    _audit_partners(db, request, actor, "partners.create", body.name.strip(), f"index={len(entries) - 1}")
    return {"partners": entries, "show_to_students": document["show_to_students"]}


@admin_router.patch("/{index}")
def admin_update_partner(
    index: int,
    body: PartnerPatchBody,
    request: Request,
    db: Session = Depends(get_db),
    actor: StaffUser = Depends(_require_partner_manager),
) -> dict[str, Any]:
    document = _read_document_for_admin()
    entries = document["partners"]
    if index < 0 or index >= len(entries):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Partner not found")
    changes = body.model_dump(exclude_unset=True)
    merged = {**entries[index], **changes}
    try:
        entries[index] = _normalise_partner(merged, strict=True)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    _write_document(entries, document["show_to_students"])
    _audit_partners(
        db,
        request,
        actor,
        "partners.update_entry",
        entries[index]["name"],
        "fields=" + ",".join(sorted(changes)),
    )
    return {"partner": entries[index], "show_to_students": document["show_to_students"]}


@admin_router.delete("/{index}")
def admin_delete_partner(
    index: int,
    request: Request,
    db: Session = Depends(get_db),
    actor: StaffUser = Depends(_require_partner_manager),
) -> dict[str, Any]:
    document = _read_document_for_admin()
    entries = document["partners"]
    if index < 0 or index >= len(entries):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Partner not found")
    removed = entries.pop(index)
    _write_document(entries, document["show_to_students"])
    _audit_partners(db, request, actor, "partners.delete", removed["name"], f"index={index}")
    return {"partners": entries, "show_to_students": document["show_to_students"]}
