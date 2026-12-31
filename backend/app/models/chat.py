import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, Text, ForeignKey, Index
from app.database import Base


class ChatThread(Base):
    """A two-way conversation thread.

    Thread types
    -------------
    * ``parent_teacher``  – a parent talks with the homeroom/subject teacher of a child.
    * ``teacher_director`` – a teacher talks with the school director.
    * ``class_group``     – teacher ↔ all parents of a section (broadcast thread).

    Participants are stored as *entity* ids (parents.id, students.id,
    teacher_profiles.id, users.id for a director) so that every role can be
    resolved without a join table.
    """

    __tablename__ = "chat_threads"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    # parent_teacher | teacher_director | class_group
    thread_type = Column(String(30), nullable=False, default="parent_teacher")
    parent_id = Column(String(36), ForeignKey("parents.id"), nullable=True, index=True)
    student_id = Column(String(36), ForeignKey("students.id"), nullable=True, index=True)
    teacher_id = Column(String(36), ForeignKey("teacher_profiles.id"), nullable=True, index=True)
    director_id = Column(String(36), ForeignKey("users.id"), nullable=True, index=True)
    subject = Column(String(255), nullable=True)
    last_message_at = Column(DateTime, nullable=True, index=True)
    last_message_preview = Column(String(300), nullable=True)
    is_archived = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    deleted_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_chat_thread_parent", "parent_id", "student_id"),
        Index("idx_chat_thread_teacher", "teacher_id"),
    )


class ChatMessage(Base):
    """A single message inside a :class:`ChatThread`.

    ``message_kind`` distinguishes a plain chat message from a structured
    teacher note (``note``) or a behaviour event (``behavior``) so the parent
    timeline can render them differently.
    """

    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    thread_id = Column(String(36), ForeignKey("chat_threads.id"), nullable=False, index=True)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    sender_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    sender_role = Column(String(30), nullable=True)
    # text | note | behavior | system
    message_kind = Column(String(20), nullable=False, default="text")
    body = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    read_at = Column(DateTime, nullable=True)
    deleted_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_chat_message_thread", "thread_id", "created_at"),
    )
