"""Control Center audit logging — records sensitive administrative actions."""
import logging
from typing import Optional

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog

logger = logging.getLogger("zenova.cc.audit")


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
            detail=detail,
            ip=ip,
        ))
    except Exception:
        logger.exception("Failed to record audit event %s/%s", entity_type, action)


def list_audit_logs(db: Session, limit: int = 100, offset: int = 0) -> list[AuditLog]:
    return (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
