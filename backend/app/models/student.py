import uuid
from datetime import UTC, datetime

from sqlalchemy import Column, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


class Student(Base):
    __tablename__ = "students"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    student_id = Column(String(50), unique=True, nullable=False, index=True)
    first_name = Column(String(100), nullable=False)
    middle_name = Column(String(100), nullable=True)
    last_name = Column(String(100), nullable=False)
    gender = Column(String(10), nullable=False)
    date_of_birth = Column(Date, nullable=False)
    grade_id = Column(String(36), ForeignKey("classes.id"), nullable=True, index=True)
    section_id = Column(String(36), ForeignKey("sections.id"), nullable=True, index=True)
    academic_year_id = Column(String(36), ForeignKey("academic_years.id"), nullable=True, index=True)
    address = Column(Text, nullable=True)
    nationality = Column(String(100), nullable=True)
    stream = Column(String(100), nullable=True)
    medical_notes = Column(String(500), nullable=True)
    blood_group = Column(String(10), nullable=True)
    photo_url = Column(String(500), nullable=True)
    national_id = Column(String(50), nullable=True)
    national_id_photo_url = Column(String(500), nullable=True)
    emergency_contact = Column(String(50), nullable=True)
    admission_date = Column(Date, nullable=False)
    status = Column(String(20), default="active")
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=True, index=True)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=True, index=True)
    registered_by = Column(String(36), ForeignKey("users.id"), nullable=True, index=True)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=True, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    updated_at = Column(DateTime, default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)

    parents = relationship("ParentStudentLink", back_populates="student")
    grade = relationship("ClassGrade", foreign_keys=[grade_id])
    section = relationship("Section", foreign_keys=[section_id])

    @property
    def grade_name(self) -> str | None:
        return self.grade.name if self.grade is not None else None

    @property
    def section_name(self) -> str | None:
        return self.section.name if self.section is not None else None
