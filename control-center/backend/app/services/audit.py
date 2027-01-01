"""Control Center audit logging — records sensitive administrative actions."""
import logging
from typing import Optional

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.services.license_keys import mask_license_keys

logger = logging.getLogger("zenova.cc.audit")


def audit_context(request=None, admin=None) -> tuple[str, str]:
    """Actor email + client IP for an audit record.

    Admin tokens carry the operator email in `email`; using it (and the real
    client address) keeps audit rows attributable instead of the old
    placeholder `actor="admin", ip=""`.
    """
    actor = ""
    if isinstance(admin, dict):
        actor = str(admin.get("email") or "").strip()
    actor = actor or "admin"
    ip = ""
    client = getattr(request, "client", None) if request is not None else None
    if client is not None and getattr(client, "host", None):
        ip = str(client.host)
    return actor, ip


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
    primary operation, but it is logged for operations staff.

    License keys are masked in `detail` so the audit trail never becomes a
    second copy of a credential.
    """
    try:
        db.add(AuditLog(
            actor=actor,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id),
            detail=mask_license_keys(detail),
            ip=ip,
        ))
    except Exception:
        logger.exception("Failed to record audit event %s/%s", entity_type, action)


def list_audit_logs(db: Session, limit: int = 100, offset: int = 0) -> list[AuditLog]:
    return (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


def count_audit_logs(db: Session) -> int:
    return db.query(AuditLog).count()
