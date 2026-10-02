"""Unified student-ownership scoping — single source of truth (defense in depth).

Answers one question everywhere in the API: *which students may this account
see?*

- Staff viewers (``STAFF_STUDENT_VIEWER_ROLES`` or the ``students.view``
  permission) get ``None`` — school-wide access; callers must still apply
  their own ``school_id`` filters.
- ``STUDENT`` gets their own record (``Student.user_id``).
- ``PARENT`` gets their linked, non-deleted children (``Parent.user_id`` +
  ``ParentStudentLink``).
- Anything else gets an empty set (deny by default).

Returned contract (``set[str] | None``):

``None``       staff viewer — no extra restriction
``set()``      parent/student with no authorized students (empty result)
``{ids...}``   the only student ids this account may read

Helpers:

- ``apply_student_scope(query, column, accessible)`` — list endpoints;
  returns ``None`` when no row can match so callers can short-circuit.
- ``assert_student_accessible(...)`` — single-object gates; raises 404
  (not 403, to avoid leaking record existence).

This replaces the per-endpoint helpers that used to live in
``report_cards._resolve_accessible_student_ids``,
``attendance._scoped_attendance_student_ids`` and
``academic._scoped_exam_student_ids`` — those remain as thin aliases so
existing call sites and tests keep working.
"""
from sqlalchemy.orm import Session

from fastapi import HTTPException, status

from app.core.permissions import Permission, STAFF_STUDENT_VIEWER_ROLES, has_permission


def resolve_accessible_student_ids(db: Session, current_user) -> set[str] | None:
    """Student ids ``current_user`` may read; ``None`` for staff viewers.

    Deny-by-default: an authenticated account that is neither staff viewer,
    student, nor linked parent sees no students at all.
    """
    from app.models.parent import Parent
    from app.models.parent_student_link import ParentStudentLink
    from app.models.student import Student

    role_name = getattr(getattr(current_user, "role", None), "name", None)
    if current_user.is_superuser or role_name in STAFF_STUDENT_VIEWER_ROLES:
        return None
    if has_permission(current_user, Permission.STUDENT_VIEW):
        return None

    school_id = getattr(current_user, "school_id", None)

    if role_name == "STUDENT":
        student = db.query(Student).filter(
            Student.user_id == current_user.id,
            Student.school_id == school_id,
        ).first()
        return {student.id} if student else set()

    if role_name == "PARENT":
        parent = db.query(Parent).filter(
            Parent.user_id == current_user.id,
            Parent.school_id == school_id,
        ).first()
        if not parent:
            return set()
        rows = db.query(ParentStudentLink.student_id).filter(
            ParentStudentLink.parent_id == parent.id,
            ParentStudentLink.deleted_at.is_(None),
        ).all()
        return {r.student_id for r in rows}

    return set()


def apply_student_scope(query, column, accessible: set[str] | None):
    """Filter ``query`` to ``accessible`` student ids.

    Returns the untouched query for staff (``accessible is None``) and
    ``None`` when no row can match (empty accessible set) so callers can
    short-circuit to an empty response.
    """
    if accessible is None:
        return query
    if not accessible:
        return None
    return query.filter(column.in_(accessible))


def assert_student_accessible(
    db: Session,
    current_user,
    student_id: str,
    *,
    detail: str = "Student not found",
) -> None:
    """404-gate for single-student resources (404, not 403 — no existence leak)."""
    accessible = resolve_accessible_student_ids(db, current_user)
    if accessible is None or student_id in accessible:
        return
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
