"""Resolve *who is looking* so every portal endpoint can scope its data.

The four portals (parent, student, teacher, director) all need the same
questions answered:

* which student profile belongs to this user?
* which teacher profile belongs to this user?
* which parent profile belongs to this user?
* which sections does this teacher own?
* which children does this parent own?

Keeping the logic in one place is what makes the "same 1..7 periods for every
role" promise possible without leaking another family's data.
"""
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.student import Student
from app.models.parent import Parent
from app.models.parent_student_link import ParentStudentLink
from app.models.teacher_profile import TeacherProfile
from app.models.teacher_section_assignment import TeacherSectionAssignment

ADMIN_ROLES = ("ADMIN", "DIRECTOR", "SUPER_ADMIN", "REGISTRAR")
STAFF_ROLES = ADMIN_ROLES + ("TEACHER", "FINANCE", "HR", "LIBRARY", "CAFETERIA", "AUDITOR")


def role_names(user: User) -> list[str]:
    try:
        return list(user.get_role_names())
    except Exception:
        return []


def is_adminish(user: User) -> bool:
    return any(role in ADMIN_ROLES for role in role_names(user))


def is_staff(user: User) -> bool:
    return any(role in STAFF_ROLES for role in role_names(user))


def primary_role(user: User) -> str | None:
    names = role_names(user)
    return names[0] if names else None


def resolve_student(db: Session, user: User) -> Student | None:
    if not user or not user.id:
        return None
    q = db.query(Student).filter(Student.user_id == user.id)
    if getattr(user, "school_id", None):
        q = q.filter(Student.school_id == user.school_id)
    return q.first()


def resolve_teacher(db: Session, user: User) -> TeacherProfile | None:
    if not user or not user.id:
        return None
    q = db.query(TeacherProfile).filter(TeacherProfile.user_id == user.id)
    if getattr(user, "school_id", None):
        q = q.filter(TeacherProfile.school_id == user.school_id)
    return q.first()


def resolve_parent(db: Session, user: User) -> Parent | None:
    if not user or not user.id:
        return None
    q = db.query(Parent).filter(Parent.user_id == user.id)
    if getattr(user, "school_id", None):
        q = q.filter(Parent.school_id == user.school_id)
    return q.first()


def teacher_section_ids(db: Session, teacher_profile_id: str | None) -> list[str]:
    if not teacher_profile_id:
        return []
    rows = (
        db.query(TeacherSectionAssignment.section_id)
        .filter(TeacherSectionAssignment.teacher_id == teacher_profile_id)
        .all()
    )
    return [r[0] for r in rows]


def parent_student_ids(db: Session, parent: Parent | None) -> list[str]:
    if not parent:
        return []
    rows = (
        db.query(ParentStudentLink.student_id)
        .filter(ParentStudentLink.parent_id == parent.id)
        .all()
    )
    return [r[0] for r in rows]
