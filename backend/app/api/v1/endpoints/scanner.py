from datetime import date as date_type

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.user import User
from app.services import hr_service, qr_service

router = APIRouter(tags=["scanner"])


class ScanAttendanceRequest(BaseModel):
    qr_uuid: str
    date: date_type


class ScanAttendanceResponse(BaseModel):
    success: bool
    student_id: str | None = None
    student_name: str | None = None
    message: str


@router.post("/scanner/attendance", response_model=ScanAttendanceResponse)
def scan_qr_attendance(
    data: ScanAttendanceRequest,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.ATTENDANCE_MARK),
):
    qr = qr_service.validate_qr(db, data.qr_uuid, current_user.school_id)
    if not qr["valid"]:
        raise HTTPException(status_code=400, detail=qr.get("message", "Invalid QR code"))
    if qr["reference_type"] != "student":
        raise HTTPException(status_code=400, detail="QR code is not associated with a student")
    student_id = qr["reference_id"]
    from app.models.student import Student
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if student.school_id != current_user.school_id:
        raise HTTPException(status_code=403, detail="Student does not belong to this school")

    result = hr_service.bulk_mark_attendance(db, current_user.school_id, [
        {"student_id": student.id, "date": str(data.date), "status": "present"},
    ], current_user.id)

    student_name = f"{student.first_name} {student.middle_name or ''} {student.last_name}".strip()

    if result["errors"]:
        return ScanAttendanceResponse(
            success=True,
            student_id=student.id,
            student_name=student_name,
            message="Already marked present",
        )

    return ScanAttendanceResponse(
        success=True,
        student_id=student.id,
        student_name=student_name,
        message="Attendance marked",
    )
