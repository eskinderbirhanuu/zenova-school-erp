import json
from datetime import UTC, date, datetime, time, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.config import settings
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.attendance import Attendance
from app.models.attendance_batch import AttendanceBatch
from app.models.school import School
from app.models.section import Section
from app.models.student import Student
from app.models.user import User
from app.schemas.hr import AttendanceBulkItem, AttendanceBulkResponse, AttendanceResponse, AttendanceUpdate
from app.services.notification_service import notify_parents_of_absence
from app.utils.excel import excel_response


def _now_ethiopia() -> datetime:
    """Return current time in Ethiopian timezone (UTC+3)."""
    return datetime.now(UTC) + timedelta(hours=settings.attendance_utc_offset)


def _attendance_window_open() -> bool:
    """Check if current Ethiopian time is within the attendance window."""
    start = time.fromisoformat(settings.attendance_window_start)
    end = time.fromisoformat(settings.attendance_window_end)
    now = _now_ethiopia()
    return start <= now.time() <= end


def _notify_absence(db: Session, student_id: str, date_str: str, school_id: str) -> None:
    school = db.query(School).filter(School.id == school_id).first()
    school_name = school.name if school else "School"
    notify_parents_of_absence(db, student_id, date_str, school_id, school_name)

router = APIRouter(tags=["attendance"])


def _scoped_attendance_student_ids(db: Session, current_user: User) -> set[str] | None:
    """Student-id restriction for PARENT/STUDENT callers (attendance).

    Thin alias for the unified scoping helper in
    ``app.core.student_scoping`` — the single source of truth for student
    ownership across the API.

    Returns:
      None            — staff viewer: no extra restriction (school-wide allowed)
      set of ids      — the only student ids this user may read
      empty set       — parent/student with no authorized students
    """
    from app.core.student_scoping import resolve_accessible_student_ids

    return resolve_accessible_student_ids(db, current_user)


@router.post("/attendance/bulk", response_model=AttendanceBulkResponse, status_code=status.HTTP_201_CREATED)
def mark_attendance_bulk(
    records: list[AttendanceBulkItem],
    x_idempotency_key: str | None = Header(None, alias="X-Idempotency-Key"),
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.ATTENDANCE_MARK),
):
    """Mark attendance for multiple students/staff in bulk.
    Accessible by TEACHER, HR, ADMIN roles.
    Attendance window: 2 ጠዋት–4 ጠዋት (08:00–10:00 Ethiopian time / UTC+3).

    Accepts an optional `X-Idempotency-Key` header so an offline client can
    replay a queued bulk without double-marking (Gap T3): a repeat key returns
    the stored response instead of reprocessing."""
    school_id = current_user.school_id
    if not school_id:
        raise HTTPException(status_code=400, detail="User has no school association")

    if x_idempotency_key:
        existing = db.query(AttendanceBatch).filter(
            AttendanceBatch.school_id == school_id,
            AttendanceBatch.idempotency_key == x_idempotency_key,
        ).first()
        if existing:
            try:
                stored = json.loads(existing.response)
                return AttendanceBulkResponse(**stored)
            except (ValueError, TypeError):
                pass

    if not _attendance_window_open():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Attendance can only be marked between 2 ጠዋት and 4 ጠዋት (08:00–10:00 Ethiopian time)",
        )

    created = 0
    errors = []

    # Pre-load the set of student_ids owned by this tenant so each record can be
    # validated without a per-row query, and so a caller cannot stamp attendance
    # onto another tenant's student (cross-tenant data pollution / existence leak).
    student_ids_in_batch = {r.student_id for r in records if r.student_id}
    valid_student_ids = set()
    if student_ids_in_batch:
        valid_student_ids = {
            s.id for s in db.query(Student.id).filter(
                Student.id.in_(student_ids_in_batch),
                Student.school_id == school_id,
            ).all()
        }

    for i, item in enumerate(records):
        # Tenant validation: reject records whose student_id doesn't belong to us.
        if item.student_id and item.student_id not in valid_student_ids:
            errors.append({"index": i, "reason": "Student not found in your school"})
            continue

        existing = db.query(Attendance).filter(
            Attendance.student_id == item.student_id,
            Attendance.date == item.date,
            Attendance.school_id == school_id,
        ).first()
        if existing:
            errors.append({"index": i, "reason": "Attendance already marked for this date"})
            continue

        att = Attendance(
            student_id=item.student_id,
            staff_profile_id=item.staff_profile_id,
            date=item.date,
            status=item.status,
            reason=item.reason,
            school_id=school_id,
            marked_by=current_user.id,
        )
        db.add(att)
        created += 1

    db.commit()

    for item in records:
        if item.status == "absent" and item.student_id:
            _notify_absence(db, item.student_id, str(item.date), school_id)

    response = AttendanceBulkResponse(created=created, errors=errors)

    if x_idempotency_key:
        db.add(AttendanceBatch(
            school_id=school_id,
            idempotency_key=x_idempotency_key,
            response=response.model_dump_json(),
            created_by=current_user.id,
        ))
        db.commit()

    return response


@router.get("/attendance")
def query_attendance(
    date_filter: str | None = Query(None, alias="date"),
    student_id: str | None = Query(None),
    staff_profile_id: str | None = Query(None),
    section_id: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """List attendance records with optional filters.
    Accessible by TEACHER, HR, ADMIN, DIRECTOR roles.
    `section_id` (Gap fixMark) restricts to attendance for students in a section
    so a teacher can load today's marks for a class and correct them."""
    from app.core.pagination import build_paginated_response, paginate
    school_id = current_user.school_id
    if not school_id:
        raise HTTPException(status_code=400, detail="User has no school association")

    q = db.query(Attendance).filter(Attendance.school_id == school_id)

    # Parent/Student users may only read attendance of their own children/self.
    allowed = _scoped_attendance_student_ids(db, current_user)
    if allowed is not None:
        if not allowed or (student_id and student_id not in allowed):
            return build_paginated_response(items=[], total=0, page=1, page_size=page_size, total_pages=0)
        q = q.filter(Attendance.student_id.in_(allowed))

    if date_filter:
        try:
            d = date.fromisoformat(date_filter)
            q = q.filter(Attendance.date == d)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date format (use YYYY-MM-DD)")

    if section_id:
        section = db.query(Section).filter(
            Section.id == section_id,
            Section.school_id == school_id,
        ).first()
        if not section:
            raise HTTPException(status_code=404, detail="Section not found")
        student_ids = [
            s.id for s in db.query(Student.id).filter(
                Student.section_id == section_id,
                Student.school_id == school_id,
                Student.deleted_at.is_(None),
            ).all()
        ]
        if student_ids:
            q = q.filter(Attendance.student_id.in_(student_ids))
        else:
            return build_paginated_response(items=[], total=0, page=1, page_size=page_size, total_pages=0)

    if student_id:
        q = q.filter(Attendance.student_id == student_id)
    if staff_profile_id:
        q = q.filter(Attendance.staff_profile_id == staff_profile_id)

    q = q.order_by(Attendance.date.desc(), Attendance.created_at.desc())
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    records = paginated_q.all()

    student_ids_in_records = {r.student_id for r in records if r.student_id}
    student_names = {}
    if student_ids_in_records:
        students = db.query(Student).filter(Student.id.in_(student_ids_in_records)).all()
        student_names = {s.id: f"{s.first_name} {s.last_name}".strip() for s in students}

    return build_paginated_response(
        items=[
            AttendanceResponse(
                id=r.id, staff_profile_id=r.staff_profile_id, student_id=r.student_id,
                date=r.date, check_in=r.check_in, check_out=r.check_out,
                status=r.status, reason=r.reason, school_id=r.school_id,
                marked_by=r.marked_by, created_at=r.created_at,
                student_name=student_names.get(r.student_id) if r.student_id else None,
            )
            for r in records
        ],
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.patch("/attendance/{attendance_id}", response_model=AttendanceResponse)
def patch_attendance(
    attendance_id: str,
    data: AttendanceUpdate,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.ATTENDANCE_MARK),
):
    """Update an attendance record (status, reason, etc.).
    Attendance window: 2 ጠዋት–4 ጠዋት (08:00–10:00 Ethiopian time / UTC+3)."""
    if not _attendance_window_open():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Attendance can only be modified between 2 ጠዋት and 4 ጠዋት (08:00–10:00 Ethiopian time)",
        )
    att = db.query(Attendance).filter(
        Attendance.id == attendance_id,
        Attendance.school_id == current_user.school_id,
    ).first()
    if not att:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    update_data = data.model_dump(exclude_unset=True)
    if "status" in update_data:
        att.status = update_data["status"]
    if "reason" in update_data:
        att.reason = update_data["reason"]
    if "check_in" in update_data:
        att.check_in = update_data["check_in"]
    if "check_out" in update_data:
        att.check_out = update_data["check_out"]

    db.commit()
    db.refresh(att)

    if att.status == "absent" and att.student_id:
        _notify_absence(db, att.student_id, str(att.date), current_user.school_id)

    return AttendanceResponse(
        id=att.id, staff_profile_id=att.staff_profile_id, student_id=att.student_id,
        date=att.date, check_in=att.check_in, check_out=att.check_out,
        status=att.status, reason=att.reason, school_id=att.school_id,
        marked_by=att.marked_by, created_at=att.created_at,
    )


@router.get("/attendance/export")
def export_attendance(
    date_from: str | None = Query(None),
    date_to: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    school_id = current_user.school_id
    q = db.query(Attendance).filter(Attendance.school_id == school_id)

    # Parent/Student users may only export attendance of their own children/self.
    allowed = _scoped_attendance_student_ids(db, current_user)
    if allowed is not None and not allowed:
        records = []
        q = None
    elif allowed is not None:
        q = q.filter(Attendance.student_id.in_(allowed))

    if q is not None:
        if date_from:
            q = q.filter(Attendance.date >= date.fromisoformat(date_from))
        if date_to:
            q = q.filter(Attendance.date <= date.fromisoformat(date_to))
        if status_filter:
            q = q.filter(Attendance.status == status_filter)
        records = q.order_by(Attendance.date.desc()).all()

    # Batch-load student names to avoid N+1 queries
    student_ids = {r.student_id for r in records if r.student_id}
    students = db.query(Student).filter(Student.id.in_(student_ids)).all() if student_ids else []
    student_names = {s.id: f"{s.first_name} {s.last_name}" for s in students}

    headers = ["Date", "Student ID", "Student Name", "Status", "Reason", "Check In", "Check Out"]
    rows = []
    for r in records:
        name = student_names.get(r.student_id, "") if r.student_id else ""
        rows.append([str(r.date), r.student_id or "", name, r.status, r.reason or "", str(r.check_in or ""), str(r.check_out or "")])
    return excel_response(headers, rows, "attendance.xlsx")
