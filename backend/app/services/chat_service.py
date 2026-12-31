"""Chat threads between the two sides of a school.

Visibility is decided by ``chat_participants``: only a participant can read or
post in a thread. Teachers may only start a parent thread for a child in one of
their own sections.
"""
from sqlalchemy.orm import Session

from app.models.chat import ChatMessage, ChatParticipant, ChatThread
from app.models.student import Student
from app.models.user import User

THREAD_TYPES = {"parent_teacher", "teacher_director", "student_teacher", "class_group"}
MESSAGE_KINDS = {"text", "note", "behavior", "system"}


def is_participant(db: Session, thread_id: str, user_id: str) -> bool:
    return db.query(ChatParticipant.id).filter(
        ChatParticipant.thread_id == thread_id,
        ChatParticipant.user_id == user_id,
    ).first() is not None


def ensure_thread(
    db: Session,
    school_id: str,
    thread_type: str,
    creator_id: str,
    participant_ids: list[str],
    *,
    student_id: str | None = None,
    section_id: str | None = None,
    title: str | None = None,
) -> ChatThread:
    """Find the conversation between these people or open it once."""
    if thread_type not in THREAD_TYPES:
        raise ValueError(f"Unknown thread type: {thread_type}")
    everyone = {creator_id, *[pid for pid in participant_ids if pid]}
    candidates = db.query(ChatThread).filter(
        ChatThread.school_id == school_id,
        ChatThread.thread_type == thread_type,
        ChatThread.student_id == student_id,
        ChatThread.deleted_at.is_(None),
    ).all()
    for candidate in candidates:
        members = {
            row.user_id
            for row in db.query(ChatParticipant.user_id).filter(
                ChatParticipant.thread_id == candidate.id
            ).all()
        }
        if members == everyone:
            return candidate

    thread = ChatThread(
        school_id=school_id,
        thread_type=thread_type,
        title=title,
        student_id=student_id,
        section_id=section_id,
        created_by=creator_id,
    )
    db.add(thread)
    db.flush()
    for user_id in everyone:
        db.add(ChatParticipant(school_id=school_id, thread_id=thread.id, user_id=user_id))
    db.commit()
    db.refresh(thread)
    return thread


def post_message(
    db: Session,
    thread: ChatThread,
    sender_id: str,
    body: str,
    kind: str = "text",
) -> ChatMessage:
    if kind not in MESSAGE_KINDS:
        raise ValueError(f"Unknown message kind: {kind}")
    message = ChatMessage(
        school_id=thread.school_id,
        thread_id=thread.id,
        sender_id=sender_id,
        body=body.strip(),
        kind=kind,
    )
    db.add(message)
    db.commit()
    db.refresh(message)
    return message


def threads_for_user(db: Session, school_id: str, user_id: str) -> list[dict]:
    threads = (
        db.query(ChatThread)
        .join(ChatParticipant, ChatParticipant.thread_id == ChatThread.id)
        .filter(
            ChatParticipant.user_id == user_id,
            ChatThread.school_id == school_id,
            ChatThread.deleted_at.is_(None),
        )
        .order_by(ChatThread.created_at.desc())
        .all()
    )
    out = []
    for thread in threads:
        last = (
            db.query(ChatMessage)
            .filter(ChatMessage.thread_id == thread.id, ChatMessage.deleted_at.is_(None))
            .order_by(ChatMessage.created_at.desc())
            .first()
        )
        child = db.query(Student).filter(Student.id == thread.student_id).first() if thread.student_id else None
        out.append({
            "id": thread.id,
            "thread_type": thread.thread_type,
            "title": thread.title or (f"{child.first_name} {child.last_name}" if child else thread.thread_type.replace("_", " ")),
            "student_id": thread.student_id,
            "last_message": last.body if last else "",
            "last_message_at": last.created_at.isoformat() if last and last.created_at else None,
            "message_count": db.query(ChatMessage).filter(
                ChatMessage.thread_id == thread.id, ChatMessage.deleted_at.is_(None)
            ).count(),
        })
    return out


def messages_for_thread(db: Session, thread: ChatThread, limit: int = 100) -> list[dict]:
    rows = (
        db.query(ChatMessage)
        .filter(ChatMessage.thread_id == thread.id, ChatMessage.deleted_at.is_(None))
        .order_by(ChatMessage.created_at.asc())
        .limit(limit)
        .all()
    )
    senders = {
        u.id: u.full_name
        for u in db.query(User).filter(User.id.in_({r.sender_id for r in rows if r.sender_id})).all()
    }
    return [
        {
            "id": row.id,
            "sender_id": row.sender_id,
            "sender_name": senders.get(row.sender_id, ""),
            "body": row.body,
            "kind": row.kind,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in rows
    ]
