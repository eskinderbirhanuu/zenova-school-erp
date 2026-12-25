import os
import re
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.v1.deps import get_current_user, get_client_ip
from app.core.audit import log_audit
from app.core.permissions import require_permission, Permission
from app.models.user import User
from pydantic import BaseModel
from app.services import backup_service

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


@router.get("/backups/status")
def backup_status_endpoint(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.SETTINGS_MANAGE),
):
    """Backup health for the admin page: healthy=False (red banner) when the newest
    backup is older than 24h or none exists."""
    return backup_service.backup_status()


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


@router.post("/backups/{filename}/restore")
def restore_backup(
    filename: str,
    data: RestoreRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """DESTRUCTIVE: replaces current database content with the backup's content.

    Requires confirm=true in the body; takes a pre-restore snapshot first; every
    call is audit-logged with who/when.
    """
    _safe_path(filename)
    if not data.confirm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Restore refused: pass confirm=true. A pre-restore snapshot is taken automatically.",
        )
    try:
        result = backup_service.restore_backup(filename, created_by=current_user.id, confirm=True)
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Backup file not found")
    except RuntimeError as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))
    log_audit(db, current_user.id, "BACKUP_RESTORED", "backup", filename,
              f"pre_restore_snapshot={result.get('pre_restore_snapshot')}",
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
