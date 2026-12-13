"""Seat limits — a licence is sold with a number of accounts.

`licenses.max_users` reached the school at install time but nothing ever read
it, so a 50-seat licence could create unlimited staff and teacher accounts.
These helpers are the single place that decides whether one more account fits,
and `create_staff` / `create_teacher` call them before writing the row.
"""
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictException
from app.models.license import License
from app.models.user import User

UNLIMITED = None


def active_seat_usage(db: Session, school_id: str | None) -> int:
    """Accounts that count against the licence (active, not deleted)."""
    query = db.query(User).filter(User.is_active.is_(True), User.deleted_at.is_(None))
    if school_id:
        query = query.filter(User.school_id == school_id)
    return query.count()


def seat_limit_for(db: Session, school_id: str | None) -> int | None:
    """The seat count of the school's current licence, or None when unlimited."""
    query = db.query(License).filter(License.deleted_at.is_(None))
    if school_id:
        query = query.filter(License.school_id == school_id)
    licence = query.order_by(License.created_at.desc()).first()
    max_users = getattr(licence, "max_users", None)
    if isinstance(max_users, int) and max_users > 0:
        return max_users
    return UNLIMITED


def assert_seat_available(db: Session, school_id: str | None) -> None:
    """Raise when one more account would exceed the licence's seat count.

    A licence with no seat count (`NULL`) is unlimited: older keys were issued
    without one, and refusing those would lock a working school out of its own
    staff pages.
    """
    limit = seat_limit_for(db, school_id)
    if limit is None:
        return
    used = active_seat_usage(db, school_id)
    if used >= limit:
        raise ConflictException(
            f"Seat limit reached: {used} of {limit} accounts are in use. "
            "Deactivate an account or upgrade the licence to add more."
        )
