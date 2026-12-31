"""Who is looking, and what may they read.

One place answers the question every dashboard asks: which student, teacher,
parent and section set does this account belong to? Endpoints built on the
dashboard spine (timetable, behaviour, chat, attendance summary) take a
:class:`ViewerScope` instead of re-resolving profiles each time.

The scoping contract mirrors ``app.core.student_scoping``: staff viewers see
their whole school (``is_school_wide``), students only themselves, parents only
their linked children, and anything else sees nothing.
"""
from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from app.core.student_scoping import resolve_accessible_student_ids
from app.models.parent import Parent
from app.models.student import Student
from app.models.teacher_profile import TeacherProfile
from app.models.teacher_section_assignment import TeacherSectionAssignment

STAFF_ROLES = {
    "SUPER_ADMIN", "ADMIN", "DIRECTOR", "REGISTRAR", "FINANCE", "HR", "INVENTORY",
    "LIBRARY", "CAFETERIA", "AUDITOR", "ZENOVA_CARD_OFFICER",
    "ZENOVA_CORPORATE_ADMIN", "ZENOVA_SUPPORT",
}


@dataclass
class ViewerScope:
    user: object
    role: str | None
    school_id: str | None
    student: object | None = None
    teacher: object | None = None
    parent: object | None = None
    student_ids: set[str] | None = field(default_factory=set)
    section_ids: set[str] = field(default_factory=set)
    is_school_wide: bool = False


def build_viewer(db: Session, user) -> ViewerScope:
    """Resolve the profile rows and id sets behind ``user``."""
    role = getattr(getattr(user, "role", None), "name", None)
    school_id = getattr(user, "school_id", None)
    scope = ViewerScope(user=user, role=role, school_id=school_id)

    if role == "STUDENT":
        student = db.query(Student).filter(
            Student.user_id == user.id,
            Student.school_id == school_id,
            Student.deleted_at.is_(None),
        ).first()
        scope.student = student
        if student is not None:
            scope.student_ids = {student.id}
            if student.section_id:
                scope.section_ids = {student.section_id}
        else:
            scope.student_ids = set()
        return scope

    if role == "TEACHER":
        teacher = db.query(TeacherProfile).filter(
            TeacherProfile.user_id == user.id,
            TeacherProfile.school_id == school_id,
            TeacherProfile.deleted_at.is_(None),
        ).first()
        scope.teacher = teacher
        scope.student_ids = set()  # a teacher's students come from their sections
        if teacher is not None:
            rows = db.query(TeacherSectionAssignment.section_id).filter(
                TeacherSectionAssignment.teacher_id == teacher.id,
                TeacherSectionAssignment.deleted_at.is_(None),
            ).all()
            scope.section_ids = {r.section_id for r in rows}
        return scope

    if role == "PARENT":
        parent = db.query(Parent).filter(
            Parent.user_id == user.id,
            Parent.school_id == school_id,
            Parent.deleted_at.is_(None),
        ).first()
        scope.parent = parent
        accessible = resolve_accessible_student_ids(db, user)
        scope.student_ids = set(accessible or set())
        if scope.student_ids:
            kids = db.query(Student.section_id).filter(Student.id.in_(scope.student_ids)).all()
            scope.section_ids = {k.section_id for k in kids if k.section_id}
        return scope

    if role in STAFF_ROLES or getattr(user, "is_superuser", False):
        from app.models.section import Section

        rows = db.query(Section.id).filter(
            Section.school_id == school_id,
            Section.deleted_at.is_(None),
        ).all()
        scope.section_ids = {r.id for r in rows}
        scope.student_ids = None  # None = whole school, no student restriction
        scope.is_school_wide = True
        return scope

    scope.student_ids = set()
    return scope


def teacher_section_ids(db: Session, scope: ViewerScope) -> set[str]:
    """Sections a teacher may see: their assignments, or timetable entries."""
    from app.models.timetable import TimetableEntry

    if scope.teacher is None:
        return scope.section_ids
    ids = set(scope.section_ids)
    rows = db.query(TimetableEntry.section_id).filter(
        TimetableEntry.teacher_id == scope.teacher.id,
        TimetableEntry.deleted_at.is_(None),
    ).distinct().all()
    ids.update(r.section_id for r in rows)
    return ids
