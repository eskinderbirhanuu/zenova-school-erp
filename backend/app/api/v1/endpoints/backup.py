import logging
from datetime import UTC, datetime
import os
import re

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1.deps import get_client_ip, get_current_user
from app.core.audit import log_audit
from app.core.permissions import Permission, require_permission
from app.database import engine, get_db
from app.models.user import User
from app.services import backup_service

logger = logging.getLogger(__name__)

router = APIRouter(tags=["backup"])

SAFE_FILENAME = re.compile(r"^[A-Za-z0-9_.-]{1,128}$")


def _safe_path(filename: str) -> str:
    if not SAFE_FILENAME.match(filename):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid filename")
    base = os.path.realpath(backup_service.BACKUP_DIR)
    resolved = os.path.realpath(os.path.join(base, filename))
    if os.path.commonpath([resolved, base]) != base:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid filename")
    return resolved


# SECURITY (A-10): backup list, create and status were open to any logged-in user (a parent
# or student could trigger a backup and list file names). They now need SETTINGS_MANAGE,
# which ADMIN and SUPER_ADMIN hold, so the school admin backup card keeps working.
@router.get("/backups")
def list_backups(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SETTINGS_MANAGE),
):
    return {"backups": backup_service.list_backups()}


@router.get("/backups/status")
def backup_status(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE, Permission.SETTINGS_MANAGE),
):
    """Whether the school is protected now: last success, last error, encryption."""
    return backup_service.backup_status()


@router.post("/backups")
def create_backup(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SETTINGS_MANAGE),
):
    try:
        entry = backup_service.create_backup()
        return {"success": True, "backup": entry}
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


class RestoreRequest(BaseModel):
    confirm: bool = False


@router.post("/backups/{filename}/verify")
def verify_backup(
    filename: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    _safe_path(filename)
    result = backup_service.verify_backup(filename)
    log_audit(db, current_user.id, "BACKUP_VERIFIED", "backup", filename,
              f"ok={result.get('ok')}",
              ip_address=get_client_ip(request), user_agent=request.headers.get("user-agent"),
              school_id=current_user.school_id)
    db.commit()
    return result


@router.get("/backups/{filename}/download")
def download_backup(
    filename: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    filepath = _safe_path(filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Backup file not found")
    log_audit(db, current_user.id, "BACKUP_DOWNLOADED", "backup", filename,
              ip_address=get_client_ip(request), user_agent=request.headers.get("user-agent"),
              school_id=current_user.school_id)
    db.commit()
    return FileResponse(filepath, filename=filename, media_type="application/octet-stream")


class RestoreRequest(BaseModel):
    # Restoring replaces the live database. Nothing runs unless the caller says
    # so explicitly; the UI's confirm dialog is not the only gate.
    confirm: bool = False


@router.post("/backups/{filename}/restore")
def restore_backup(
    filename: str,
    body: RestoreRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Restore a backup file over the live database.

    Order matters, and it is the whole safety story:

    1. take a safety snapshot of the CURRENT database, so the restore itself can
       be undone from this screen;
    2. release this session's transaction, otherwise its open locks block the
       schema drop;
    3. restore, then check the database answers and the core tables exist.

    Every step is audit-logged with who/when/IP. The audit rows are written
    around the restore because the restore replaces the audit table too.
    """
    if not body.confirm:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail="Restore replaces the live database. Send {\"confirm\": true} to proceed.",
        )

    _safe_path(filename)

    try:
        safety = backup_service.create_backup()
    except RuntimeError as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Restore cancelled: the safety backup of the current database failed ({e}).",
        )

    log_audit(
        db, current_user.id, "BACKUP_RESTORE_STARTED", "backup", filename,
        ip_address=get_client_ip(request), user_agent=request.headers.get("user-agent"),
        school_id=current_user.school_id,
    )
    db.commit()

    try:
        result = backup_service.restore_backup(filename, created_by=current_user.id, confirm=True)
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Backup file not found")
    except RuntimeError as e:
        logger.error("Restore of %s failed: %s", filename, e)
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

    # The schema was replaced under this session; drop pooled connections so
    # later requests see the restored tables.
    db.close()
    engine.dispose()

    health: dict = {"database": "unknown"}
    with engine.connect() as conn:
        try:
            conn.execute(text("SELECT 1"))
            users = conn.execute(text("SELECT count(*) FROM users")).scalar_one()
            schools = conn.execute(text("SELECT count(*) FROM schools")).scalar_one()
            health = {"database": "ok", "users": int(users), "schools": int(schools)}
        except Exception as e:  # restored data may be from an older schema
            logger.exception("Post-restore health check failed")
            health = {"database": "failed", "detail": str(e)[:200]}

    service_health = result.get("health") or {}
    ok = bool(service_health.get("ok")) if "ok" in service_health else health.get("database") == "ok"
    return {
        "success": ok,
        "restored": result.get("restored", filename),
        "restored_from": result.get("restored", filename),
        "restored_at": result.get("restored_at") or datetime.now(UTC).isoformat(),
        "pre_restore_snapshot": result.get("pre_restore_snapshot") or safety.get("filename"),
        "safety_backup": safety.get("filename"),
        "loaded": result.get("loaded", {}),
        "health": {**health, **service_health, "ok": ok},
    }


@router.delete("/backups/{filename}")
def delete_backup(
    filename: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    _safe_path(filename)
    backup_service.delete_backup(filename)
    log_audit(db, current_user.id, "BACKUP_DELETED", "backup", filename,
              ip_address=get_client_ip(request), user_agent=request.headers.get("user-agent"),
              school_id=current_user.school_id)
    db.commit()
    return {"success": True}
