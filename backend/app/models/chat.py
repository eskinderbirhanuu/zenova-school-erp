import uuid
from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text

from app.database import Base


class ChatThread(Base):
    """A conversation between two sides of the school.

    ``thread_type`` is ``parent_teacher``, ``teacher_director``,
    ``student_teacher`` or ``class_group``. When a thread is about one child
    (parent↔teacher, student↔teacher) `student_id` names that child.
    """

    __tablename__ = "chat_threads"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    thread_type = Column(String(30), nullable=False, default="parent_teacher")
    title = Column(String(255), nullable=True)
    student_id = Column(String(36), ForeignKey("students.id"), nullable=True, index=True)
    section_id = Column(String(36), ForeignKey("sections.id"), nullable=True, index=True)
    created_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)


class ChatMessage(Base):
    """One message in a thread. `kind` is text | note | behavior | system."""

    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    thread_id = Column(String(36), ForeignKey("chat_threads.id"), nullable=False, index=True)
    sender_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    body = Column(Text, nullable=False)
    kind = Column(String(20), nullable=False, default="text")
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)


class ChatParticipant(Base):
    """Who is in a thread — the gate for reading and posting."""

    __tablename__ = "chat_participants"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    thread_id = Column(String(36), ForeignKey("chat_threads.id"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
