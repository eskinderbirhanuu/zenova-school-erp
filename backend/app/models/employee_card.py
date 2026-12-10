import uuid
from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, ForeignKey, String

from app.database import Base


class EmployeeCard(Base):
    __tablename__ = "employee_cards"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    employee_id = Column(String(36), ForeignKey("corporate_employees.id"), nullable=False, index=True)
    school_id = Column(String(36), ForeignKey("schools.id", ondelete="CASCADE"), nullable=True, index=True)
    card_uid = Column(String(100), unique=True, nullable=False, index=True)
    card_tier = Column(String(20), default="standard")
    status = Column(String(20), default="active")
    issue_date = Column(DateTime, default=lambda: datetime.now(UTC))
    expiry_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)
