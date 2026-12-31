"""Rank / position service — "የክፍል ደረጃ" (class position) for the report card.

A rank is always computed inside a *section* (a class + stream) because that
is the unit parents and students compare themselves against.  The score used
is the sum of every exam result of the student inside the chosen scope, so a
term rank can be shown on the report card without a dedicated gradebook table.
"""
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models.student import Student
from app.models.exam import Exam, ExamResult
from app.models.section import Section


def _section_students(db: Session, section_id: str) -> list[Student]:
    return list(
        db.query(Student)
        .filter(Student.section_id == section_id, Student.status == "active")
        .all()
    )


def compute_section_ranks(
    db: Session,
    school_id: str,
    section_id: str | None,
    *,
    exam_id: str | None = None,
) -> dict[str, dict]:
    """Return ``{student_id: {rank, total_score, class_size, average, percent}}``.

    * ``exam_id`` given → only that exam counts.
    * otherwise → every exam of the school with a result for the section.
    """
    empty = {"rank": None, "total_score": 0.0, "class_size": 0, "average": 0.0, "percent": 0.0}
    if not section_id:
        return {}

    students = _section_students(db, section_id)
    if not students:
        return {}
    student_ids = [s.id for s in students]

    q = (
        db.query(ExamResult, Exam)
        .join(Exam, ExamResult.exam_id == Exam.id)
        .filter(
            ExamResult.student_id.in_(student_ids),
            Exam.school_id == school_id,
        )
    )
    if exam_id:
        q = q.filter(Exam.id == exam_id)
    rows = q.all()

    totals: dict[str, float] = {}
    possible: dict[str, float] = {}
    for result, exam in rows:
        score = float(result.score or 0)
        totals[result.student_id] = totals.get(result.student_id, 0.0) + score
        max_score = float(exam.max_score or 100)
        possible[result.student_id] = possible.get(result.student_id, 0.0) + max_score

    if not totals:
        return {sid: dict(empty) for sid in student_ids}

    class_size = len(totals)
    average = round(sum(totals.values()) / class_size, 2) if class_size else 0.0

    ordered = sorted(totals.items(), key=lambda kv: kv[1], reverse=True)
    ranks: dict[str, int] = {}
    previous_score = None
    previous_rank = 0
    for index, (sid, score) in enumerate(ordered, start=1):
        if previous_score is not None and score == previous_score:
            ranks[sid] = previous_rank
        else:
            ranks[sid] = index
            previous_rank = index
            previous_score = score

    result_map: dict[str, dict] = {}
    for sid in student_ids:
        score = round(totals.get(sid, 0.0), 2)
        max_total = possible.get(sid, 0.0)
        result_map[sid] = {
            "rank": ranks.get(sid),
            "total_score": score,
            "class_size": class_size,
            "average": average,
            "percent": round(score / max_total * 100, 1) if max_total > 0 else 0.0,
        }
    return result_map


def rank_for_student(
    db: Session,
    school_id: str,
    student_id: str,
    *,
    exam_id: str | None = None,
) -> dict:
    """Convenience wrapper for a single student (parent / student portals)."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student or not student.section_id:
        return {"rank": None, "total_score": 0.0, "class_size": 0, "average": 0.0, "percent": 0.0}
    ranks = compute_section_ranks(db, school_id, student.section_id, exam_id=exam_id)
    return ranks.get(
        student_id,
        {"rank": None, "total_score": 0.0, "class_size": 0, "average": 0.0, "percent": 0.0},
    )


def section_of(db: Session, student_id: str) -> Section | None:
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student or not student.section_id:
        return None
    return db.query(Section).filter(Section.id == student.section_id).first()


def homeroom_teacher_name(db: Session, section_id: str | None) -> str | None:
    """Name of the teacher that owns the section (homeroom teacher).

    The homeroom teacher is the teacher with the highest number of periods in
    that section — a robust heuristic that works even when the school never
    filled the dedicated homeroom field.
    """
    if not section_id:
        return None

    from app.models.timetable import TimetableEntry
    from app.models.teacher_profile import TeacherProfile
    from app.models.user import User

    rows = (
        db.query(TimetableEntry.teacher_id, func.count(TimetableEntry.id))
        .filter(TimetableEntry.section_id == section_id, TimetableEntry.teacher_id.isnot(None))
        .group_by(TimetableEntry.teacher_id)
        .order_by(func.count(TimetableEntry.id).desc())
        .all()
    )
    if not rows:
        return None

    teacher_id = rows[0][0]
    teacher = db.query(TeacherProfile).filter(TeacherProfile.id == teacher_id).first()
    if not teacher or not teacher.user_id:
        return None
    user = db.query(User).filter(User.id == teacher.user_id).first()
    return user.full_name if user else None
