"""Chat service — parent ↔ teacher and teacher ↔ director conversations.

The old ``Message`` model only carried one-way notifications
(sender → recipient).  A thread keeps the full two-way history so the parent
portal can render a conversation, and so a teacher note written during a QR
scan stays attached to the child's thread.
"""
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.chat import ChatThread, ChatMessage

THREAD_TYPES = ("parent_teacher", "teacher_director", "class_group")


def get_or_create_thread(
    db: Session,
    school_id: str,
    thread_type: str,
    *,
    parent_id: str | None = None,
    student_id: str | None = None,
    teacher_id: str | None = None,
    director_id: str | None = None,
    subject: str | None = None,
) -> ChatThread:
    """Find the thread matching the given participants, or create it."""
    if thread_type not in THREAD_TYPES:
        raise ValueError(f"Unknown thread type: {thread_type}")

    q = db.query(ChatThread).filter(
        ChatThread.school_id == school_id,
        ChatThread.thread_type == thread_type,
    )
    if parent_id:
        q = q.filter(ChatThread.parent_id == parent_id)
    if student_id:
        q = q.filter(ChatThread.student_id == student_id)
    if teacher_id:
        q = q.filter(ChatThread.teacher_id == teacher_id)
    if director_id:
        q = q.filter(ChatThread.director_id == director_id)

    thread = q.order_by(ChatThread.created_at.desc()).first()
    if thread:
        return thread

    thread = ChatThread(
        school_id=school_id,
        thread_type=thread_type,
        parent_id=parent_id,
        student_id=student_id,
        teacher_id=teacher_id,
        director_id=director_id,
        subject=subject,
    )
    db.add(thread)
    db.commit()
    db.refresh(thread)
    return thread


def list_threads(
    db: Session,
    school_id: str,
    *,
    parent_id: str | None = None,
    teacher_id: str | None = None,
    student_ids: list[str] | None = None,
    director_id: str | None = None,
    include_school: bool = False,
    limit: int = 100,
) -> list[ChatThread]:
    q = db.query(ChatThread).filter(ChatThread.school_id == school_id)
    if parent_id:
        q = q.filter(ChatThread.parent_id == parent_id)
    if teacher_id:
        q = q.filter(ChatThread.teacher_id == teacher_id)
    if student_ids:
        q = q.filter(ChatThread.student_id.in_(student_ids))
    if director_id:
        q = q.filter(ChatThread.director_id == director_id)
    if not any([parent_id, teacher_id, student_ids, director_id]) and not include_school:
        return []
    return list(q.order_by(ChatThread.last_message_at.desc().nullslast(), ChatThread.created_at.desc()).limit(limit).all())


def add_message(
    db: Session,
    thread: ChatThread,
    sender_id: str,
    body: str,
    *,
    sender_role: str | None = None,
    message_kind: str = "text",
) -> ChatMessage:
    """Append a message and refresh the thread preview."""
    message = ChatMessage(
        thread_id=thread.id,
        school_id=thread.school_id,
        sender_id=sender_id,
        sender_role=sender_role,
        message_kind=message_kind,
        body=body,
    )
    db.add(message)

    thread.last_message_at = datetime.now(timezone.utc)
    preview = (body or "").strip().replace("\n", " ")
    thread.last_message_preview = preview[:300]
    if message_kind == "note" and not thread.subject:
        thread.subject = preview[:120]
    db.commit()
    db.refresh(message)
    return message


def list_messages(db: Session, thread_id: str, limit: int = 200) -> list[ChatMessage]:
    return list(
        db.query(ChatMessage)
        .filter(ChatMessage.thread_id == thread_id)
        .order_by(ChatMessage.created_at.asc())
        .limit(limit)
        .all()
    )


def mark_thread_read(db: Session, thread_id: str, reader_id: str) -> int:
    """Mark every message of a thread as read for the given user."""
    unread = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.thread_id == thread_id,
            ChatMessage.sender_id != reader_id,
            ChatMessage.read_at.is_(None),
        )
        .all()
    )
    now = datetime.now(timezone.utc)
    for message in unread:
        message.read_at = now
    if unread:
        db.commit()
    return len(unread)


def serialize_thread(thread: ChatThread) -> dict:
    return {
        "id": thread.id,
        "thread_type": thread.thread_type,
        "parent_id": thread.parent_id,
        "student_id": thread.student_id,
        "teacher_id": thread.teacher_id,
        "director_id": thread.director_id,
        "subject": thread.subject,
        "last_message_at": thread.last_message_at.isoformat() if thread.last_message_at else None,
        "last_message_preview": thread.last_message_preview,
        "created_at": thread.created_at.isoformat() if thread.created_at else None,
    }


def serialize_message(message: ChatMessage) -> dict:
    return {
        "id": message.id,
        "thread_id": message.thread_id,
        "sender_id": message.sender_id,
        "sender_role": message.sender_role,
        "message_kind": message.message_kind,
        "body": message.body,
        "created_at": message.created_at.isoformat() if message.created_at else None,
        "read_at": message.read_at.isoformat() if message.read_at else None,
    }
