"""Behaviour / discipline points.

Rules preserved from the brief:
- ``category`` is positive | neutral | warning | negative with default points
  +1 / 0 / -1 / -3.
- A student sees only the positive side (summary + count), never the incident
  text, never another student.
- A parent sees the full log of their own children.
- A teacher sees the full log of students in their own sections.
- A director sees school-wide aggregates (no raw incident text at school level).
"""
from datetime import date, datetime

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.behavior import BehaviorRecord
from app.models.class_ import ClassGrade
from app.models.section import Section
from app.models.student import Student

CATEGORY_POINTS = {
    "positive": 1,
    "neutral": 0,
    "warning": -1,
    "negative": -3,
}


def points_for(category: str, points: int | None = None) -> int:
    """Explicit points win; otherwise the category's default."""
    if points is not None:
        return int(points)
    return CATEGORY_POINTS.get(category, 0)


def student_name(student) -> str:
    parts = [student.first_name, getattr(student, "middle_name", None), student.last_name]
    return " ".join(part for part in parts if part).strip()


def create_record(
    db: Session,
    school_id: str,
    student_id: str,
    category: str,
    note: str | None = None,
    recorded_by: str | None = None,
    points: int | None = None,
) -> BehaviorRecord:
    if category not in CATEGORY_POINTS:
        raise ValueError(f"Unknown behaviour category: {category}")
    student = db.query(Student).filter(
        Student.id == student_id,
        Student.school_id == school_id,
        Student.deleted_at.is_(None),
    ).first()
    if student is None:
        raise ValueError("Student not found")
    record = BehaviorRecord(
        school_id=school_id,
        student_id=student.id,
        section_id=student.section_id,
        category=category,
        points=points_for(category, points),
        note=note,
        recorded_by=recorded_by,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def visible_records(db: Session, scope, limit: int = 100) -> list[BehaviorRecord]:
    """Records this viewer may read, newest first."""
    query = db.query(BehaviorRecord).filter(
        BehaviorRecord.school_id == scope.school_id,
        BehaviorRecord.deleted_at.is_(None),
    )
    if scope.role == "STUDENT":
        ids = scope.student_ids or set()
        if not ids:
            return []
        query = query.filter(
            BehaviorRecord.student_id.in_(ids),
            BehaviorRecord.category == "positive",
        )
    elif scope.role == "PARENT":
        ids = scope.student_ids or set()
        if not ids:
            return []
        query = query.filter(BehaviorRecord.student_id.in_(ids))
    elif scope.role == "TEACHER":
        if not scope.section_ids:
            return []
        query = query.filter(BehaviorRecord.section_id.in_(scope.section_ids))
    return query.order_by(BehaviorRecord.created_at.desc()).limit(limit).all()


def serialize(record: BehaviorRecord, student: Student | None = None) -> dict:
    return {
        "id": record.id,
        "student_id": record.student_id,
        "student_name": student_name(student) if student else "",
        "section_id": record.section_id,
        "category": record.category,
        "points": record.points,
        "note": record.note or "",
        "recorded_by": record.recorded_by,
        "created_at": record.created_at.isoformat() if record.created_at else None,
    }


def student_summary(db: Session, school_id: str, student_ids: set[str] | None) -> dict:
    """Positive-side summary for a student (or a parent's children)."""
    if student_ids is not None and not student_ids:
        return {"positive_points": 0, "positive_count": 0, "negative_points": 0, "negative_count": 0}
    query = db.query(
        BehaviorRecord.category,
        func.coalesce(func.sum(BehaviorRecord.points), 0),
        func.count(BehaviorRecord.id),
    ).filter(
        BehaviorRecord.school_id == school_id,
        BehaviorRecord.deleted_at.is_(None),
    )
    if student_ids is not None:
        query = query.filter(BehaviorRecord.student_id.in_(student_ids))
    rows = {category: (float(points or 0), int(count or 0)) for category, points, count in query.group_by(BehaviorRecord.category).all()}
    positive = sum(points for cat, (points, _) in rows.items() if points > 0)
    negative = sum(points for cat, (points, _) in rows.items() if points < 0)
    return {
        "positive_points": positive,
        "positive_count": sum(count for cat, (points, count) in rows.items() if points > 0),
        "negative_points": negative,
        "negative_count": sum(count for cat, (points, count) in rows.items() if points < 0),
    }


def day_summary(db: Session, school_id: str, day: date | None = None) -> dict:
    """School-wide aggregates for the director: points, incidents, top classes."""
    query = db.query(BehaviorRecord).filter(
        BehaviorRecord.school_id == school_id,
        BehaviorRecord.deleted_at.is_(None),
    )
    if day is not None:
        start = datetime.combine(day, datetime.min.time())
        end = datetime.combine(day, datetime.max.time())
        query = query.filter(BehaviorRecord.created_at >= start, BehaviorRecord.created_at <= end)
    records = query.all()

    positive = sum(r.points for r in records if r.points > 0)
    negative = sum(r.points for r in records if r.points < 0)

    section_points: dict[str, int] = {}
    student_points: dict[str, int] = {}
    for record in records:
        if record.section_id:
            section_points[record.section_id] = section_points.get(record.section_id, 0) + record.points
        student_points[record.student_id] = student_points.get(record.student_id, 0) + record.points

    section_names: dict[str, str] = {}
    if section_points:
        sections = db.query(Section).filter(Section.id.in_(section_points)).all()
        classes = {
            c.id: c.name
            for c in db.query(ClassGrade).filter(ClassGrade.id.in_({s.class_id for s in sections})).all()
        }
        for section in sections:
            class_name = classes.get(section.class_id, "")
            section_names[section.id] = f"{class_name} {section.name}".strip()

    student_names: dict[str, str] = {}
    if student_points:
        for student in db.query(Student).filter(Student.id.in_(student_points)).all():
            student_names[student.id] = student_name(student)

    top_classes = sorted(
        (
            {"section_id": sid, "section_name": section_names.get(sid, ""), "points": pts}
            for sid, pts in section_points.items()
        ),
        key=lambda row: (-row["points"], row["section_name"]),
    )[:5]
    top_students = sorted(
        (
            {"student_id": sid, "name": student_names.get(sid, ""), "points": pts}
            for sid, pts in student_points.items()
        ),
        key=lambda row: (-abs(row["points"]), row["name"]),
    )[:5]

    return {
        "date": day.isoformat() if day else None,
        "positive_points": positive,
        "negative_points": negative,
        "incidents": sum(1 for r in records if r.points < 0),
        "top_classes": top_classes,
        "top_students": top_students,
    }
