import uuid
from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text

from app.database import Base


class BehaviorRecord(Base):
    """A behaviour/discipline point recorded for one student.

    ``category`` is one of ``positive``, ``neutral``, ``warning`` or
    ``negative``; the API computes the default points (+1 / 0 / -1 / -3) when a
    caller does not pass one. Students only ever see their positive summary;
    teachers their own sections; parents their own children; directors
    aggregates.
    """

    __tablename__ = "behavior_records"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    student_id = Column(String(36), ForeignKey("students.id"), nullable=False, index=True)
    section_id = Column(String(36), ForeignKey("sections.id"), nullable=True, index=True)
    category = Column(String(20), nullable=False, default="neutral")
    points = Column(Integer, nullable=False, default=0)
    note = Column(Text, nullable=True)
    recorded_by = Column(String(36), ForeignKey("users.id"), nullable=True, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)
