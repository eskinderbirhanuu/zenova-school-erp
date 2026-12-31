from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.database import get_db
from app.models.chat import ChatThread
from app.models.user import User
from app.services import chat_service
from app.services.viewer_scope import build_viewer, teacher_section_ids
from app.models.student import Student

router = APIRouter(tags=["chat"])


class ThreadCreate(BaseModel):
    thread_type: str = "parent_teacher"
    participant_user_ids: list[str] = Field(default_factory=list)
    student_id: str | None = None
    section_id: str | None = None
    title: str | None = None


class MessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    kind: str = "text"


@router.get("/chat/threads")
def list_threads(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Conversations this account is part of, newest first."""
    return {"items": chat_service.threads_for_user(db, current_user.school_id, current_user.id)}


@router.post("/chat/threads", status_code=201)
def create_thread(
    payload: ThreadCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.thread_type not in chat_service.THREAD_TYPES:
        raise HTTPException(status_code=400, detail="Unknown thread type")

    scope = build_viewer(db, current_user)
    if scope.role == "TEACHER":
        if payload.student_id:
            student = db.query(Student).filter(
                Student.id == payload.student_id,
                Student.school_id == current_user.school_id,
                Student.deleted_at.is_(None),
            ).first()
            if student is None or student.section_id not in teacher_section_ids(db, scope):
                raise HTTPException(status_code=404, detail="Student not found")

    participants = [
        row.user_id
        for row in db.query(User.id).filter(
            User.id.in_(payload.participant_user_ids),
            User.school_id == current_user.school_id,
        ).all()
    ] if payload.participant_user_ids else []

    if not participants:
        raise HTTPException(status_code=400, detail="A conversation needs at least one other participant")

    thread = chat_service.ensure_thread(
        db,
        current_user.school_id,
        payload.thread_type,
        current_user.id,
        participants,
        student_id=payload.student_id,
        section_id=payload.section_id,
        title=payload.title,
    )
    return {
        "id": thread.id,
        "thread_type": thread.thread_type,
        "title": thread.title,
        "student_id": thread.student_id,
    }


def _thread_for_participant(db: Session, thread_id: str, current_user: User) -> ChatThread:
    thread = db.query(ChatThread).filter(
        ChatThread.id == thread_id,
        ChatThread.school_id == current_user.school_id,
        ChatThread.deleted_at.is_(None),
    ).first()
    if thread is None or not chat_service.is_participant(db, thread.id, current_user.id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    return thread


@router.get("/chat/threads/{thread_id}/messages")
def list_messages(
    thread_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    thread = _thread_for_participant(db, thread_id, current_user)
    return {"items": chat_service.messages_for_thread(db, thread)}


@router.post("/chat/threads/{thread_id}/messages", status_code=201)
def post_message(
    thread_id: str,
    payload: MessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    thread = _thread_for_participant(db, thread_id, current_user)
    try:
        message = chat_service.post_message(db, thread, current_user.id, payload.body, payload.kind)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "id": message.id,
        "thread_id": message.thread_id,
        "sender_id": message.sender_id,
        "body": message.body,
        "kind": message.kind,
        "created_at": message.created_at.isoformat() if message.created_at else None,
    }
