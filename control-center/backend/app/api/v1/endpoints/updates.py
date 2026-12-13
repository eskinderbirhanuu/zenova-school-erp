import hashlib, os, re
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session


def _version_key(version: str | None) -> tuple[int, ...]:
    """Compare dotted version strings numerically, not lexically.

    "1.10.0" must sort above "1.2.0" and "1.0.0" above "0.9.9"; a plain
    string comparison gets both wrong and would hide or serve the wrong update.
    Missing or non-numeric parts become 0 so a malformed value cannot crash the
    comparison or make an update invisible.
    """
    parts = []
    for chunk in re.split(r"[^0-9]+", (version or "").strip()):
        if chunk == "":
            continue
        try:
            parts.append(int(chunk))
        except ValueError:
            parts.append(0)
    return tuple(parts) if parts else (0,)

from app.api.v1.endpoints.auth import verify_token
from app.config import settings
from app.database import get_db
from app.models.update import Update

router = APIRouter()

@router.get("")
def list_updates(db: Session = Depends(get_db), _admin: dict = Depends(verify_token)):
    return db.query(Update).order_by(Update.created_at.desc()).all()

@router.post("")
async def upload_update(
    # Multipart form fields — matches the Control Center frontend's FormData
    # submission. (Previously declared as query params, which made every
    # upload from the UI fail with 422: version missing.)
    version: str = Form(...),
    changelog: str = Form(""),
    is_mandatory: bool = Form(False),
    min_version: str = Form("0.0.0"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    existing = db.query(Update).filter(Update.version == version).first()
    if existing:
        raise HTTPException(status_code=400, detail="Version already exists")

    os.makedirs(settings.update_storage_path, exist_ok=True)
    file_path = os.path.join(settings.update_storage_path, f"zenova-{version}.tar.gz")
    content = await file.read()
    with open(file_path, "wb") as f:
        f.write(content)

    checksum = hashlib.sha256(content).hexdigest()
    update = Update(
        version=version,
        changelog=changelog,
        file_path=file_path,
        file_size=len(content),
        checksum=checksum,
        is_mandatory=is_mandatory,
        min_version=min_version,
    )
    db.add(update)
    db.commit()
    return {
        "version": version,
        "file_size": len(content),
        "checksum": checksum,
    }

@router.get("/latest")
def latest_update(current_version: str = "0.0.0", db: Session = Depends(get_db)):
    current_key = _version_key(current_version)
    # A school must be at least min_version to receive an update; compare
    # versions numerically (see _version_key), not as strings.
    candidates = [
        u for u in db.query(Update).all()
        if _version_key(u.min_version) <= current_key
    ]
    if not candidates:
        return {"update_available": False}
    # Serve the highest version, not the most recently uploaded one: a lower
    # version uploaded later must not replace a newer one already published.
    update = max(candidates, key=lambda u: (_version_key(u.version), u.created_at))
    if _version_key(update.version) <= current_key:
        return {"update_available": False}
    return {
        "update_available": True,
        "version": update.version,
        "changelog": update.changelog,
        "file_size": update.file_size,
        "checksum": update.checksum,
        "is_mandatory": update.is_mandatory,
    }

@router.get("/{update_id}/download")
def download_update(
    update_id: int,
    db: Session = Depends(get_db),
    _admin: dict = Depends(verify_token),
):
    """Download an update package (admin-only — packages are proprietary)."""
    from fastapi.responses import FileResponse
    update = db.query(Update).filter(Update.id == update_id).first()
    if not update:
        raise HTTPException(status_code=404, detail="Update not found")
    if not os.path.exists(update.file_path):
        raise HTTPException(status_code=404, detail="Update package file missing")
    return FileResponse(update.file_path, filename=f"zenova-{update.version}.tar.gz")
