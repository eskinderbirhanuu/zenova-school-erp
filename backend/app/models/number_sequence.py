import uuid
from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, UniqueConstraint

from app.database import Base


class NumberSequence(Base):
    __tablename__ = "number_sequences"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    prefix = Column(String(20), nullable=False)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False)
    year = Column(Integer, nullable=False)
    last_number = Column(Integer, default=0)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)

    __table_args__ = (
        UniqueConstraint("prefix", "school_id", "year", name="uq_prefix_school_year"),
    )
