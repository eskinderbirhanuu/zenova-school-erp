"""Behaviour & discipline endpoints.

Teacher flow  : scan a student QR → comment + discipline point (mobile/web).
Parent flow   : read the child's behaviour log + points on the child card.
Student flow  : read a *positive* behaviour summary only (never the notes of
                 an incident) — this is the privacy rule agreed for the
                 student portal.
"""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.database import get_db
from app.models.user import User
from app.models.student import Student
from app.models.behavior import BehaviorRecord
from app.models.parent_student_link import ParentStudentLink
from app.schemas.behavior import (
    BehaviorRecordCreate,
    BehaviorRecordResponse,
    BehaviorSummaryResponse,
)
from app.services import behavior_service, chat_service, viewer_scope

router = APIRouter(tags=["behavior"])


def _teacher_can_reach(db: Session, current_user: User, student: Student) -> bool:
    """A teacher may only record behaviour for students of their own sections."""
    if viewer_scope.is_adminish(current_user):
        return True
    teacher = viewer_scope.resolve_teacher(db, current_user)
    if not teacher:
        return False
    section_ids = viewer_scope.teacher_section_ids(db, teacher.id)
    if student.section_id and student.section_id in section_ids:
        return True
    # Fall back to the timetable: a teacher that has a period in the section
    # is considered part of the teaching team of that class.
    from app.models.timetable import TimetableEntry

    return bool(
        db.query(TimetableEntry)
        .filter(
            TimetableEntry.teacher_id == teacher.id,
            TimetableEntry.section_id == student.section_id,
        )
        .first()
    )


def _allowed_student_ids(db: Session, current_user: User) -> tuple[list[str], str]:
    """Return (student_ids, scope) the caller may read."""
    student = viewer_scope.resolve_student(db, current_user)
    if student:
        return [student.id], "student"

    parent = viewer_scope.resolve_parent(db, current_user)
    if parent:
        return viewer_scope.parent_student_ids(db, parent), "parent"

    if viewer_scope.is_adminish(current_user):
        return [], "staff"

    teacher = viewer_scope.resolve_teacher(db, current_user)
    if teacher:
        section_ids = viewer_scope.teacher_section_ids(db, teacher.id)
        if not section_ids:
            return [], "teacher"
        rows = (
            db.query(Student.id)
            .filter(Student.section_id.in_(section_ids), Student.school_id == current_user.school_id)
            .all()
        )
        return [r[0] for r in rows], "teacher"

    return [], "none"


@router.post("/behavior/records", response_model=BehaviorRecordResponse, status_code=201)
def create_behavior_record(
    data: BehaviorRecordCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Record a behaviour observation for a student."""
    teacher = viewer_scope.resolve_teacher(db, current_user)
    if not teacher and not viewer_scope.is_adminish(current_user):
        raise HTTPException(status_code=403, detail="Only teachers can record behaviour")

    student = (
        db.query(Student)
        .filter(Student.id == data.student_id, Student.school_id == current_user.school_id)
        .first()
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    if not _teacher_can_reach(db, current_user, student):
        raise HTTPException(status_code=403, detail="This student is not in one of your classes")

    record = behavior_service.create_record(
        db,
        school_id=current_user.school_id,
        recorded_by=current_user.id,
        student_id=student.id,
        category=data.category,
        points=data.points,
        note=data.note,
        severity=data.severity,
        period_number=data.period_number,
        record_date=data.record_date or date.today(),
        action_taken=data.action_taken,
        notify_parent=data.notify_parent,
        teacher_id=teacher.id if teacher else None,
        section_id=data.section_id or student.section_id,
    )

    if data.notify_parent:
        _notify_parent(db, current_user, student, record, teacher)

    return record


def _notify_parent(db, current_user, student, record, teacher) -> None:
    """Push the record into the parent↔teacher chat thread of the child."""
    links = (
        db.query(ParentStudentLink)
        .filter(ParentStudentLink.student_id == student.id)
        .all()
    )
    teacher_id = teacher.id if teacher else None
    for link in links:
        thread = chat_service.get_or_create_thread(
            db,
            current_user.school_id,
            "parent_teacher",
            parent_id=link.parent_id,
            student_id=student.id,
            teacher_id=teacher_id,
            subject=f"{student.first_name} {student.last_name}",
        )
        label = record.category.replace("_", " ")
        body = f"[{label}] {record.note or ''}".strip()
        if record.period_number:
            body = f"ክፍል {record.period_number} — {body}"
        chat_service.add_message(
            db,
            thread,
            sender_id=current_user.id,
            body=body,
            sender_role="TEACHER",
            message_kind="behavior",
        )


@router.get("/behavior/records", response_model=list[BehaviorRecordResponse])
def list_behavior_records(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    student_id: str | None = Query(default=None),
    section_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
):
    """List behaviour records inside the caller's scope."""
    allowed, scope = _allowed_student_ids(db, current_user)
    if scope == "none":
        raise HTTPException(status_code=403, detail="No access to behaviour records")

    q = db.query(BehaviorRecord).filter(
        BehaviorRecord.school_id == current_user.school_id
    )
    if student_id:
        if scope != "staff" and student_id not in allowed:
            raise HTTPException(status_code=403, detail="Student is outside your scope")
        q = q.filter(BehaviorRecord.student_id == student_id)
    elif section_id:
        if scope == "student":
            raise HTTPException(status_code=403, detail="Not allowed")
        q = q.filter(BehaviorRecord.section_id == section_id)
    elif allowed:
        q = q.filter(BehaviorRecord.student_id.in_(allowed))
    elif scope != "staff":
        return []

    if scope == "student":
        # Students only see the positive side of the ledger.
        q = q.filter(BehaviorRecord.category == "positive")

    records = q.order_by(
        BehaviorRecord.record_date.desc(),
        BehaviorRecord.created_at.desc(),
    ).limit(limit).all()
    return records


@router.get("/behavior/summary", response_model=BehaviorSummaryResponse)
def behavior_summary(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Points summary of one student (scoped)."""
    allowed, scope = _allowed_student_ids(db, current_user)
    if scope == "none":
        raise HTTPException(status_code=403, detail="No access to behaviour records")
    if scope != "staff" and student_id not in allowed:
        raise HTTPException(status_code=403, detail="Student is outside your scope")

    summary = behavior_service.summary_for_student(db, student_id)
    summary["student_id"] = student_id
    return summary
