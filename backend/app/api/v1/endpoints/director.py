from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.exceptions import ForbiddenException
from app.database import get_db
from app.models.user import User
from app.services import director_service

router = APIRouter(tags=["director"])

DIRECTOR_ROLES = {"SUPER_ADMIN", "ADMIN", "DIRECTOR"}


def require_director(current_user: User = Depends(get_current_user)) -> User:
    role = getattr(getattr(current_user, "role", None), "name", None)
    if role not in DIRECTOR_ROLES and not getattr(current_user, "is_superuser", False):
        raise ForbiddenException("Director dashboard is limited to school leadership")
    if not current_user.school_id:
        raise ForbiddenException("This account is not attached to a school")
    return current_user


def _day(value: str | None) -> date:
    if not value:
        return date.today()
    try:
        return date.fromisoformat(value)
    except ValueError:
        return date.today()


@router.get("/director/overview")
def director_overview(
    date: str | None = Query(None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    return director_service.overview(db, current_user.school_id, _day(date))


@router.get("/director/behavior-summary")
def director_behavior_summary(
    date: str | None = Query(None, description="YYYY-MM-DD; omit for all time"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    day = _day(date) if date else None
    return director_service.behavior_service.day_summary(db, current_user.school_id, day)


@router.get("/director/gradebook-status")
def director_gradebook_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    return director_service.gradebook_status(db, current_user.school_id)


@router.get("/director/at-risk-students")
def director_at_risk_students(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    return director_service.at_risk_students(db, current_user.school_id, limit)


@router.get("/director/staff-duty")
def director_staff_duty(
    date: str | None = Query(None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    return director_service.staff_duty(db, current_user.school_id, _day(date))


@router.get("/director/enrollment-trend")
def director_enrollment_trend(
    months: int = Query(6, ge=1, le=24),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    return director_service.enrollment_trend(db, current_user.school_id, months)


@router.get("/director/activity")
def director_activity(
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    return director_service.activity(db, current_user.school_id, limit)


@router.get("/attendance/summary")
def attendance_summary(
    date: str | None = Query(None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_director),
):
    """Per-section presence for one date (Director card 5)."""
    return director_service.attendance_summary(db, current_user.school_id, _day(date))
