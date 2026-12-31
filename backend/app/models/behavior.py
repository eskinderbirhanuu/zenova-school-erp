import uuid
from datetime import datetime, timezone, date
from sqlalchemy import Column, String, Integer, Boolean, Date, DateTime, Text, ForeignKey, Index
from app.database import Base


class BehaviorRecord(Base):
    """Behaviour / discipline record for a student.

    One row = one observation made by a teacher about a student at a given
    period.  The row is the single source of truth behind:
      * the teacher "scan + comment + discipline" flow (mobile / QR),
      * the parent behaviour card (parent portal),
      * the student positive-behaviour summary (student portal),
      * the behaviour-points badge shown on the ID card.

    `category` drives the points sign: positive (reward) or negative (incident).
    `points` is stored explicitly so a school can configure its own scale
    without touching historical rows.
    """

    __tablename__ = "behavior_records"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    student_id = Column(String(36), ForeignKey("students.id"), nullable=False, index=True)
    section_id = Column(String(36), ForeignKey("sections.id"), nullable=True, index=True)
    teacher_id = Column(String(36), ForeignKey("teacher_profiles.id"), nullable=True, index=True)
    recorded_by = Column(String(36), ForeignKey("users.id"), nullable=False)
    record_date = Column(Date, nullable=False, default=lambda: date.today())
    period_number = Column(Integer, nullable=True, index=True)
    # positive | neutral | warning | negative
    category = Column(String(30), nullable=False, default="neutral")
    points = Column(Integer, nullable=False, default=0)
    # low | medium | high
    severity = Column(String(20), nullable=True)
    note = Column(Text, nullable=True)
    action_taken = Column(Text, nullable=True)
    parent_notified = Column(Boolean, default=False)
    notified_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    deleted_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_behavior_student_date", "student_id", "record_date"),
        Index("idx_behavior_school_section", "school_id", "section_id"),
    )
