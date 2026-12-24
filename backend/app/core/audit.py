from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def _jsonable(value):
    """Best-effort conversion of ORM values into JSON-serializable primitives.

    Audit rows are stored in JSON columns; raw date/Decimal/UUID values from
    SQLAlchemy models would otherwise raise TypeError and abort the whole
    operation the audit was meant to record.
    """
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_jsonable(v) for v in value]
    return value


def log_audit(
    db: Session,
    user_id: str,
    action: str,
    table_name: str,
    record_id: str,
    description: str | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
    old_data: dict | None = None,
    new_data: dict | None = None,
    school_id: str | None = None,
):
    """Add an audit row to the current session. Does NOT commit — caller owns the transaction."""
    # audit_logs.record_id is varchar(36). Composite keys such as
    # "<parent_id>_<student_id>" are 73 chars and made the write fail with a
    # DataError, so the audit row must never overflow the column.
    if record_id is not None and len(str(record_id)) > 36:
        record_id = str(record_id)[:36]
    audit = AuditLog(
        school_id=school_id,
        table_name=table_name,
        record_id=record_id,
        action=action,
        new_data=_jsonable(new_data) if new_data is not None else description,
        old_data=_jsonable(old_data) if old_data is not None else None,
        user_id=user_id,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.add(audit)
    db.flush()
    return audit


def log_audit_and_commit(
    db: Session,
    user_id: str,
    action: str,
    table_name: str,
    record_id: str,
    description: str | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
    old_data: dict | None = None,
    new_data: dict | None = None,
    school_id: str | None = None,
):
    """Add an audit row and commit immediately. Use only when the caller has no open transaction."""
    audit = log_audit(db, user_id, action, table_name, record_id,
                       description, ip_address, user_agent, old_data, new_data, school_id=school_id)
    db.commit()
    return audit
