from fastapi import APIRouter, Depends, HTTPException, status
from app.core.feature_flags import require_feature
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, require_licensed_feature
from app.api.v1.deps import rate_limit as _rate_limit
from app.core.auth_deps import require_control_center_staff
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.user import User
from app.schemas.qr import (
    QRBatchGenerateRequest,
    QRGenerateRequest,
    QRHistoryResponse,
    QRResponse,
    QRValidateResponse,
)
from app.services import qr_service

router = APIRouter(dependencies=[Depends(require_feature('qr'))],tags=["qr"])

QR_VALIDATE_LIMIT = _rate_limit("qr_validate", limit=60, window_seconds=60)


@router.post("/qr/generate", response_model=QRResponse, status_code=status.HTTP_201_CREATED)
def generate_qr(
    data: QRGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("qr")),
):
    qr = qr_service.generate_qr(
        db, data.reference_type, data.reference_id,
        data.school_id or current_user.school_id,
        data.branch_id or current_user.branch_id,
        user_id=current_user.id,
    )
    return QRResponse.model_validate(qr)


@router.get("/qr/{uuid}", response_model=QRValidateResponse)
def validate_qr(
    uuid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _=Depends(QR_VALIDATE_LIMIT),
):
    result = qr_service.validate_qr(db, uuid, current_user.school_id)
    return QRValidateResponse(**result)


@router.get("/qr/reference/{reference_type}/{reference_id}", response_model=QRResponse)
def get_qr_by_reference(
    reference_type: str,
    reference_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    qr = qr_service.get_qr_by_reference(db, reference_type, reference_id, current_user.school_id)
    if not qr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="QR code not found")
    return QRResponse.model_validate(qr)


@router.post("/qr/generate-batch")
def generate_qr_batch(
    data: QRBatchGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("qr")),
):
    """Batch-generate QR codes for human-readable student IDs (one per line).

    Each ID is resolved to the student's UUID within the caller's school;
    an existing active QR is reused where present. Returns per-item results
    so the UI can list failures (unknown IDs) without failing the batch.
    """
    from app.models.student import Student

    results = []
    generated = 0
    reused = 0
    failed = 0
    for raw in data.student_ids[:200]:
        student_ref = raw.strip()
        if not student_ref:
            continue
        student = db.query(Student).filter(
            Student.student_id == student_ref,
            Student.school_id == current_user.school_id,
        ).first()
        if not student:
            student = db.query(Student).filter(
                Student.id == student_ref,
                Student.school_id == current_user.school_id,
            ).first()
        if not student:
            results.append({"student_id": student_ref, "reference_id": None, "uuid": None, "error": "Student not found in this school"})
            failed += 1
            continue

        existing = qr_service.get_qr_by_reference(db, "student", student.id, current_user.school_id)
        if existing:
            results.append({
                "student_id": student.student_id,
                "reference_id": student.id,
                "uuid": existing.uuid,
                "reused": True,
            })
            reused += 1
            continue

        qr = qr_service.generate_qr(db, "student", student.id, current_user.school_id, current_user.branch_id, user_id=current_user.id)
        results.append({
            "student_id": student.student_id,
            "reference_id": student.id,
            "uuid": qr.uuid,
            "reused": False,
        })
        generated += 1

    return {
        "results": results,
        "generated": generated,
        "reused": reused,
        "failed": failed,
        "total": len(results),
    }


@router.get("/qr/history/all", response_model=list[QRHistoryResponse])
def get_qr_history(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.AUDIT_VIEW),
):
    qrs = qr_service.get_qr_history(db, current_user.school_id)
    return [QRHistoryResponse.model_validate(q) for q in qrs]
