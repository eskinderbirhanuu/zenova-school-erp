from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.exceptions import ForbiddenException
from app.database import get_db
from app.models.user import User
from app.services import timetable_service
from app.services.viewer_scope import build_viewer, teacher_section_ids

router = APIRouter(tags=["timetable"])

STAFF_VIEWERS = {"SUPER_ADMIN", "ADMIN", "DIRECTOR", "REGISTRAR", "AUDITOR"}


def _parse_day(value: str | None) -> date:
    if not value:
        return date.today()
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="date must be YYYY-MM-DD") from exc


def _allowed_sections(db: Session, current_user: User) -> set[str] | None:
    """Which sections this caller may see; ``None`` for the whole school."""
    scope = build_viewer(db, current_user)
    if scope.is_school_wide:
        return None
    if scope.role == "TEACHER":
        return teacher_section_ids(db, scope)
    return scope.section_ids


@router.get("/timetable/today")
def timetable_today(
    day: str | None = Query(None, description="YYYY-MM-DD; defaults to today"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Today's periods for the caller: own class (student), own children
    (parent), own teaching day (teacher) or the whole school (staff)."""
    target = _parse_day(day)
    scope = build_viewer(db, current_user)
    teacher_id = scope.teacher.id if (scope.role == "TEACHER" and scope.teacher) else None
    sections = _allowed_sections(db, current_user)
    periods = timetable_service.day_periods(
        db,
        current_user.school_id,
        target,
        section_ids=sections,
        teacher_id=teacher_id,
    )
    return {
        "date": target.isoformat(),
        "periods": periods,
        "summary": timetable_service.summarize(periods),
    }


@router.get("/timetable/school-day")
def school_day(
    day: str | None = Query(None, description="YYYY-MM-DD; defaults to today"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Every section's periods for one date — the director's live school map."""
    role = getattr(getattr(current_user, "role", None), "name", None)
    if role not in STAFF_VIEWERS and not getattr(current_user, "is_superuser", False):
        raise ForbiddenException("Only school leadership can view the school-wide day")
    target = _parse_day(day)
    return timetable_service.school_day_grid(db, current_user.school_id, target)
