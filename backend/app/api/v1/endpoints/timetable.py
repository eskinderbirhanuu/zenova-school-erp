"""Timetable endpoints — "today, period by period".

Every role (teacher, student, parent, director) reads the same schedule from
here, so the 1st..7th period of the day is guaranteed to look identical
everywhere.
"""
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.database import get_db
from app.models.user import User
from app.services import timetable_service, viewer_scope

router = APIRouter(tags=["timetable"])


def _parse_date(value: str | None) -> date:
    if not value:
        return date.today()
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date, expected YYYY-MM-DD")


@router.get("/timetable/today")
def today_periods(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    section_id: str | None = Query(default=None),
    teacher_id: str | None = Query(default=None),
    on_date: str | None = Query(default=None, alias="date"),
):
    """Return today's periods (1..7) for the caller.

    * a student always gets their own section,
    * a teacher always gets their own teaching day,
    * staff may pass ``section_id`` / ``teacher_id`` to inspect any class.
    """
    target = _parse_date(on_date)

    student = viewer_scope.resolve_student(db, current_user)
    teacher = viewer_scope.resolve_teacher(db, current_user)

    resolved_section = section_id
    resolved_teacher = teacher_id

    if student:
        resolved_section = student.section_id
    elif teacher:
        resolved_teacher = teacher.id
    elif not viewer_scope.is_adminish(current_user):
        raise HTTPException(status_code=403, detail="No student or teacher profile linked to this account")

    periods = timetable_service.get_periods_for_day(
        db,
        current_user.school_id,
        section_id=resolved_section,
        teacher_id=resolved_teacher,
        on_date=target,
    )
    summary = timetable_service.summarize_periods(periods)
    return {
        "date": target.isoformat(),
        "periods": periods,
        "scope": "student" if student else ("teacher" if teacher else "staff"),
        "section_id": resolved_section,
        "teacher_id": resolved_teacher,
        **summary,
    }


@router.get("/timetable/periods/{entry_id}")
def period_detail(
    entry_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Detail of one period, used when a teacher taps a period of the day."""
    from app.models.timetable import TimetableEntry

    entry = (
        db.query(TimetableEntry)
        .filter(TimetableEntry.id == entry_id, TimetableEntry.school_id == current_user.school_id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Period not found")

    student = viewer_scope.resolve_student(db, current_user)
    teacher = viewer_scope.resolve_teacher(db, current_user)
    if student and entry.section_id != student.section_id:
        raise HTTPException(status_code=403, detail="Period does not belong to your class")
    if teacher and entry.teacher_id != teacher.id and not viewer_scope.is_adminish(current_user):
        raise HTTPException(status_code=403, detail="Period is not yours")

    periods = timetable_service.get_periods_for_day(
        db,
        current_user.school_id,
        section_id=entry.section_id,
        teacher_id=entry.teacher_id,
        on_date=_date_for_weekday(entry.day_of_week),
    )
    for period in periods:
        if period["entry_id"] == entry.id:
            return period
    raise HTTPException(status_code=404, detail="Period not found")


def _date_for_weekday(day_of_week: int) -> date:
    """Nearest date matching the given weekday (used by the detail endpoint)."""
    today = date.today()
    return today + timedelta_days((day_of_week - today.weekday()) % 7)
