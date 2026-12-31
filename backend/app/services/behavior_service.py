"""Behaviour / discipline service.

A teacher records what happened in class (scan a student QR → comment +
discipline).  The parent sees the record on the child's card, the student sees
a positive-points summary, and the teacher keeps the full log for their
sections.
"""
from datetime import date, datetime, timezone
from sqlalchemy.orm import Session

from app.models.behavior import BehaviorRecord

#: Default point scale. A school may override it by writing explicit points.
CATEGORY_POINTS = {
    "positive": 1,
    "neutral": 0,
    "warning": -1,
    "negative": -3,
}

CATEGORIES = tuple(CATEGORY_POINTS.keys())
SEVERITIES = ("low", "medium", "high")


def _default_points(category: str) -> int:
    return CATEGORY_POINTS.get(category, 0)


def create_record(
    db: Session,
    school_id: str,
    recorded_by: str,
    student_id: str,
    *,
    category: str = "neutral",
    points: int | None = None,
    note: str | None = None,
    severity: str | None = None,
    period_number: int | None = None,
    record_date: date | None = None,
    action_taken: str | None = None,
    notify_parent: bool = False,
    teacher_id: str | None = None,
    section_id: str | None = None,
) -> BehaviorRecord:
    """Persist one behaviour observation and return it."""
    category = (category or "neutral").lower()
    if category not in CATEGORY_POINTS:
        raise ValueError(f"Unknown behavior category: {category}")

    record = BehaviorRecord(
        school_id=school_id,
        student_id=student_id,
        section_id=section_id,
        teacher_id=teacher_id,
        recorded_by=recorded_by,
        record_date=record_date or date.today(),
        period_number=period_number,
        category=category,
        points=_default_points(category) if points is None else int(points),
        severity=severity,
        note=note,
        action_taken=action_taken,
        parent_notified=bool(notify_parent),
        notified_at=datetime.now(timezone.utc) if notify_parent else None,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def list_for_student(db: Session, student_id: str, limit: int = 50) -> list[BehaviorRecord]:
    return list(
        db.query(BehaviorRecord)
        .filter(BehaviorRecord.student_id == student_id)
        .order_by(BehaviorRecord.record_date.desc(), BehaviorRecord.created_at.desc())
        .limit(limit)
        .all()
    )


def list_for_section(db: Session, section_id: str, limit: int = 200) -> list[BehaviorRecord]:
    return list(
        db.query(BehaviorRecord)
        .filter(BehaviorRecord.section_id == section_id)
        .order_by(BehaviorRecord.record_date.desc(), BehaviorRecord.created_at.desc())
        .limit(limit)
        .all()
    )


def list_for_students(db: Session, student_ids: list[str], limit: int = 200) -> list[BehaviorRecord]:
    if not student_ids:
        return []
    return list(
        db.query(BehaviorRecord)
        .filter(BehaviorRecord.student_id.in_(student_ids))
        .order_by(BehaviorRecord.record_date.desc(), BehaviorRecord.created_at.desc())
        .limit(limit)
        .all()
    )


def summary_for_student(db: Session, student_id: str) -> dict:
    """Points summary used by the parent card and the student badge."""
    records = list_for_student(db, student_id, limit=500)
    total = 0
    positive = 0
    negative = 0
    positive_count = 0
    negative_count = 0
    for record in records:
        pts = int(record.points or 0)
        total += pts
        if pts > 0:
            positive += pts
            positive_count += 1
        elif pts < 0:
            negative += pts
            negative_count += 1
    latest = records[0] if records else None
    return {
        "total_points": total,
        "positive_points": positive,
        "negative_points": negative,
        "positive_count": positive_count,
        "negative_count": negative_count,
        "record_count": len(records),
        "latest_category": latest.category if latest else None,
        "latest_note": latest.note if latest else None,
        "latest_date": latest.record_date.isoformat() if latest and latest.record_date else None,
    }


def serialize(record: BehaviorRecord) -> dict:
    return {
        "id": record.id,
        "student_id": record.student_id,
        "section_id": record.section_id,
        "teacher_id": record.teacher_id,
        "recorded_by": record.recorded_by,
        "record_date": record.record_date.isoformat() if record.record_date else None,
        "period_number": record.period_number,
        "category": record.category,
        "points": record.points,
        "severity": record.severity,
        "note": record.note,
        "action_taken": record.action_taken,
        "parent_notified": bool(record.parent_notified),
        "created_at": record.created_at.isoformat() if record.created_at else None,
    }
