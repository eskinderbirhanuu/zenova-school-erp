"""Chat endpoints — parent ↔ teacher, teacher ↔ director.

The wireframes show a real conversation page (not a one-way inbox), so the API
exposes threads with a message list.  Only the participants of a thread can
read or post in it.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.database import get_db
from app.models.user import User
from app.models.parent_student_link import ParentStudentLink
from app.models.chat import ChatThread
from app.schemas.chat import (
    ChatMessageCreate,
    ChatMessageResponse,
    ChatThreadCreate,
    ChatThreadResponse,
)
from app.services import chat_service, viewer_scope

router = APIRouter(tags=["chat"])


def _viewer(db: Session, current_user: User) -> dict:
    """Everything needed to scope conversations for the caller."""
    student = viewer_scope.resolve_student(db, current_user)
    parent = viewer_scope.resolve_parent(db, current_user)
    teacher = viewer_scope.resolve_teacher(db, current_user)

    student_ids: list[str] = []
    if parent:
        student_ids = viewer_scope.parent_student_ids(db, parent)
    elif teacher:
        section_ids = viewer_scope.teacher_section_ids(db, teacher.id)
        if section_ids:
            from app.models.student import Student

            rows = (
                db.query(Student.id)
                .filter(Student.section_id.in_(section_ids), Student.school_id == current_user.school_id)
                .all()
            )
            student_ids = [r[0] for r in rows]

    return {
        "student": student,
        "parent": parent,
        "teacher": teacher,
        "student_ids": student_ids,
        "role": viewer_scope.primary_role(current_user),
        "is_admin": viewer_scope.is_adminish(current_user),
    }


def _can_access(thread, ctx: dict) -> bool:
    if ctx["is_admin"]:
        return True
    parent = ctx["parent"]
    teacher = ctx["teacher"]
    student = ctx["student"]

    if parent and (thread.parent_id == parent.id or thread.student_id in ctx["student_ids"]):
        return True
    if teacher and (thread.teacher_id == teacher.id or thread.student_id in ctx["student_ids"]):
        return True
    if student and thread.student_id == student.id:
        return True
    return False


@router.get("/chat/threads", response_model=list[ChatThreadResponse])
def list_threads(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = Query(default=50, ge=1, le=200),
):
    """Threads the caller takes part in (parents, teachers, directors)."""
    ctx = _viewer(db, current_user)
    if ctx["is_admin"]:
        threads = chat_service.list_threads(db, current_user.school_id, include_school=True, limit=limit)
    elif ctx["parent"]:
        threads = chat_service.list_threads(db, current_user.school_id, parent_id=ctx["parent"].id, limit=limit)
        extra = chat_service.list_threads(db, current_user.school_id, student_ids=ctx["student_ids"], limit=limit)
        known = {t.id for t in threads}
        threads.extend(t for t in extra if t.id not in known)
    elif ctx["teacher"]:
        threads = chat_service.list_threads(db, current_user.school_id, teacher_id=ctx["teacher"].id, limit=limit)
        extra = chat_service.list_threads(db, current_user.school_id, student_ids=ctx["student_ids"], limit=limit)
        known = {t.id for t in threads}
        threads.extend(t for t in extra if t.id not in known)
    elif ctx["student"]:
        threads = chat_service.list_threads(db, current_user.school_id, student_ids=[ctx["student"].id], limit=limit)
    else:
        return []

    threads.sort(key=lambda t: (t.last_message_at is not None, t.last_message_at), reverse=True)
    return threads[:limit]


@router.post("/chat/threads", response_model=ChatThreadResponse, status_code=201)
def create_thread(
    data: ChatThreadCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Open (or reuse) a conversation thread."""
    ctx = _viewer(db, current_user)
    parent_id = data.parent_id
    teacher_id = data.teacher_id
    director_id = data.director_id
    student_id = data.student_id

    if ctx["parent"]:
        parent_id = ctx["parent"].id
        if student_id and student_id not in ctx["student_ids"]:
            raise HTTPException(status_code=403, detail="Student is not one of your children")
    if ctx["teacher"]:
        teacher_id = ctx["teacher"].id
        if parent_id:
            linked = (
                db.query(ParentStudentLink)
                .filter(
                    ParentStudentLink.parent_id == parent_id,
                    ParentStudentLink.student_id.in_(ctx["student_ids"] or [""]),
                )
                .first()
            )
            if not linked and not ctx["is_admin"]:
                raise HTTPException(status_code=403, detail="Parent is not linked to your students")
        if student_id and ctx["student_ids"] and student_id not in ctx["student_ids"]:
            raise HTTPException(status_code=403, detail="Student is not in your sections")
    if ctx["student"]:
        student_id = ctx["student"].id
        parent_id = None
        teacher_id = None

    thread = chat_service.get_or_create_thread(
        db,
        current_user.school_id,
        data.thread_type,
        parent_id=parent_id,
        student_id=student_id,
        teacher_id=teacher_id,
        director_id=director_id,
        subject=data.subject,
    )

    if data.message:
        chat_service.add_message(
            db,
            thread,
            sender_id=current_user.id,
            body=data.message,
            sender_role=ctx["role"],
        )
    return thread


@router.get("/chat/threads/{thread_id}/messages", response_model=list[ChatMessageResponse])
def list_messages(
    thread_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = Query(default=200, ge=1, le=500),
):
    """Full message history of a thread (participants only)."""
    thread = (
        db.query(ChatThread)
        .filter(ChatThread.id == thread_id, ChatThread.school_id == current_user.school_id)
        .first()
    )
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")

    ctx = _viewer(db, current_user)
    if not _can_access(thread, ctx):
        raise HTTPException(status_code=403, detail="You are not part of this conversation")

    chat_service.mark_thread_read(db, thread_id, current_user.id)
    return chat_service.list_messages(db, thread_id, limit=limit)


@router.post("/chat/threads/{thread_id}/messages", response_model=ChatMessageResponse, status_code=201)
def send_message(
    thread_id: str,
    data: ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Post a message (chat text or a teacher note)."""
    thread = (
        db.query(ChatThread)
        .filter(ChatThread.id == thread_id, ChatThread.school_id == current_user.school_id)
        .first()
    )
    if not thread:
        raise HTTPException(status_code=404, detail="Thread not found")

    ctx = _viewer(db, current_user)
    if not _can_access(thread, ctx):
        raise HTTPException(status_code=403, detail="You are not part of this conversation")

    return chat_service.add_message(
        db,
        thread,
        sender_id=current_user.id,
        body=data.body,
        sender_role=ctx["role"],
        message_kind=data.message_kind,
    )
