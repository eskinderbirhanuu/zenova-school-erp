from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.exceptions import ForbiddenException
from app.database import get_db
from app.models.student import Student
from app.models.user import User
from app.services import behavior_service
from app.services.viewer_scope import build_viewer, teacher_section_ids

router = APIRouter(tags=["behavior"])

MARKERS = {"TEACHER", "ADMIN", "DIRECTOR", "SUPER_ADMIN", "REGISTRAR"}


class BehaviorRecordCreate(BaseModel):
    student_id: str
    category: str = Field(pattern="^(positive|neutral|warning|negative)$")
    note: str | None = None
    points: int | None = None


@router.get("/behavior/records")
def list_behavior_records(
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Records this viewer may read.

    A student sees the positive side only and never the note text; a parent
    their own children; a teacher their own sections.
    """
    scope = build_viewer(db, current_user)
    records = behavior_service.visible_records(db, scope, limit)
    student_ids = {r.student_id for r in records}
    students = {
        s.id: s
        for s in db.query(Student).filter(Student.id.in_(student_ids)).all()
    } if student_ids else {}
    items = []
    for record in records:
        row = behavior_service.serialize(record, students.get(record.student_id))
        if scope.role == "STUDENT":
            row["note"] = ""
        items.append(row)
    return {"items": items}


@router.post("/behavior/records", status_code=201)
def create_behavior_record(
    payload: BehaviorRecordCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    role = getattr(getattr(current_user, "role", None), "name", None)
    if role not in MARKERS and not getattr(current_user, "is_superuser", False):
        raise ForbiddenException("Only school staff can record behaviour points")

    scope = build_viewer(db, current_user)
    student = db.query(Student).filter(
        Student.id == payload.student_id,
        Student.school_id == current_user.school_id,
        Student.deleted_at.is_(None),
    ).first()
    if student is None:
        raise HTTPException(status_code=404, detail="Student not found")

    if role == "TEACHER":
        allowed = teacher_section_ids(db, scope)
        if student.section_id not in allowed:
            raise HTTPException(status_code=404, detail="Student not found")

    try:
        record = behavior_service.create_record(
            db,
            current_user.school_id,
            student.id,
            payload.category,
            note=payload.note,
            recorded_by=current_user.id,
            points=payload.points,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return behavior_service.serialize(record, student)


@router.get("/behavior/summary")
def behavior_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scope = build_viewer(db, current_user)
    if scope.is_school_wide:
        return behavior_service.student_summary(db, current_user.school_id, None)
    if scope.role == "TEACHER":
        students = db.query(Student.id).filter(
            Student.school_id == current_user.school_id,
            Student.section_id.in_(teacher_section_ids(db, scope)),
            Student.deleted_at.is_(None),
        ).all()
        return behavior_service.student_summary(db, current_user.school_id, {r.id for r in students})
    return behavior_service.student_summary(db, current_user.school_id, scope.student_ids or set())
