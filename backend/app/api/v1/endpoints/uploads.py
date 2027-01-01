"""Image uploads for student/parent/teacher photos, school logos and ID documents.

Every upload is content-validated (extension allow-list, MIME allow-list, magic
bytes) and stored under an unguessable UUID filename.

- ``POST /uploads/image`` → public image store (``uploads/images``), served back
  by ``GET /uploads/images/{filename}``. Used for profile photos and logos.
- ``POST /uploads/id-document`` → national-ID scans go to ``private_uploads/ids``
  which is NOT statically served anywhere. The returned reference is only a
  pointer stored in the database ("locked" storage).
"""
from __future__ import annotations

import os
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse

from app.api.v1.deps import rate_limit
from app.utils.file_signature import matches_signature

router = APIRouter(tags=["uploads"])

UPLOAD_RATE_LIMIT = rate_limit("uploads_image", limit=120, window_seconds=300)

IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
IMAGE_MIMETYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg"}
MAX_IMAGE_SIZE = 5 * 1024 * 1024
MAX_ID_SIZE = 8 * 1024 * 1024

_BACKEND_ROOT = Path(__file__).resolve().parents[4]
_UPLOADS_ROOT = _BACKEND_ROOT / "uploads"
_PRIVATE_ROOT = _BACKEND_ROOT / "private_uploads"


def _validate_image(file: UploadFile, max_size: int) -> tuple[str, bytes]:
    if not file or not file.filename or "." not in file.filename:
        raise HTTPException(status_code=400, detail="A file is required")
    ext = file.filename.rsplit(".", 1)[-1].lower()
    if ext not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Only JPG, PNG or WEBP images are allowed")
    if file.content_type and file.content_type.lower() not in IMAGE_MIMETYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {file.content_type}")
    content = file.file.read(max_size + 1)
    if len(content) > max_size:
        raise HTTPException(status_code=413, detail=f"File too large (max {max_size // (1024 * 1024)}MB)")
    if not matches_signature(ext, content[:16]):
        raise HTTPException(status_code=400, detail="File content does not match its type")
    return ext, content


@router.post("/uploads/image", dependencies=[Depends(UPLOAD_RATE_LIMIT)])
def upload_image(file: UploadFile = File(...)):
    """Upload a profile photo or logo. Returns a same-origin URL."""
    ext, content = _validate_image(file, MAX_IMAGE_SIZE)
    target_dir = _UPLOADS_ROOT / "images"
    os.makedirs(target_dir, exist_ok=True)
    name = f"{uuid.uuid4()}.{ext}"
    with open(target_dir / name, "wb") as f:
        f.write(content)
    return {"url": f"/api/v1/uploads/images/{name}"}


@router.post("/uploads/id-document", dependencies=[Depends(UPLOAD_RATE_LIMIT)])
def upload_id_document(file: UploadFile = File(...)):
    """Upload a national-ID photo into private (non-public) storage."""
    ext, content = _validate_image(file, MAX_ID_SIZE)
    target_dir = _PRIVATE_ROOT / "ids"
    os.makedirs(target_dir, exist_ok=True)
    name = f"{uuid.uuid4()}.{ext}"
    with open(target_dir / name, "wb") as f:
        f.write(content)
    # Opaque reference — private files are never served over HTTP.
    return {"url": f"private://ids/{name}"}


@router.get("/uploads/{folder}/{filename}")
def serve_public_upload(folder: str, filename: str):
    """Serve only public image uploads (never ID documents)."""
    if folder not in {"images", "public"}:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    base = (_UPLOADS_ROOT / folder).resolve()
    target = (base / filename).resolve()
    try:
        if os.path.commonpath([str(base), str(target)]) != str(base) or not target.is_file():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    return FileResponse(str(target), headers={"Cache-Control": "public, max-age=86400"})
