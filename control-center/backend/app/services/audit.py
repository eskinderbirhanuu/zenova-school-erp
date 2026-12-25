"""Control Center audit logging — records sensitive administrative actions."""
import logging
import re
from typing import Optional

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog

logger = logging.getLogger("zenova.cc.audit")

# Any licence key that reaches an audit detail is masked before it is stored or
# shown. Old rows written before this fix are redacted on read as well.
_LICENCE_KEY_RE = re.compile(r"ZNV-[A-Za-z0-9-]{4,}")


def redact_license_keys(text: str | None) -> str:
    if not text:
        return ""
    return _LICENCE_KEY_RE.sub("ZNV-…REDACTED", text)


def record_audit(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: str | int = "",
    detail: str = "",
    actor: str = "admin",
    ip: str = "",
) -> None:
    """Append an audit record. Best-effort: audit failure must not break the
    primary operation, but it is logged for operations staff."""
    try:
        db.add(AuditLog(
            actor=actor,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id),
            detail=redact_license_keys(detail),
            ip=ip,
        ))
    except Exception:
        logger.exception("Failed to record audit event %s/%s", entity_type, action)


def list_audit_logs(db: Session, limit: int = 100, offset: int = 0) -> list[AuditLog]:
    """Audit history, newest first — deterministically.

    `created_at` has second precision on SQLite (`server_default=func.now()`),
    so several administrative actions inside the same second share a timestamp;
    ordering by it alone leaves the "newest" row to the database's discretion
    (ZEN-004: the licence-lifecycle test and the audit UI could read a stale
    event as the latest one). `id` is the monotonic autoincrement key, so it is
    the insertion-order tiebreaker: higher id = written later.
    """
    return (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
