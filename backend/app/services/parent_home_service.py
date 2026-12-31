"""Parent "Home" service — one payload that fills the whole parent home screen.

The parent home screen (web + mobile) is built from a single dashboard call.
Every card on that screen comes from here:

* የውጤት ካርድ (report card)  → rank / average / percent
* ATM / wallet card         → wallet balance
* የዛሬ 1–7 ክፍሎች           → today's periods
* ምንር                       → homeroom teacher
* የቤተመጻሕፍት ዕድል        → library borrowings + fines
* ባህል                      → behaviour points
* መልዕክቶች                  → teacher notes in the chat thread
"""
from datetime import date, datetime, timezone

from sqlalchemy.orm import Session

from app.models.student import Student
from app.models.wallet import Wallet
from app.models.assignment import Assignment
from app.models.library import Book, BookBorrowing
from app.models.event import Event
from app.models.chat import ChatThread, ChatMessage
from app.services import behavior_service, chat_service, rank_service, timetable_service


def _wallet_balance(db: Session, student_id: str) -> float:
    wallet = db.query(Wallet).filter(Wallet.student_id == student_id).first()
    return float(wallet.balance) if wallet else 0.0


def _assignments(db: Session, school_id: str, student: Student, limit: int = 5) -> list[dict]:
    q = db.query(Assignment).filter(Assignment.school_id == school_id)
    if student.section_id:
        q = q.filter(Assignment.section_id == student.section_id)
    elif student.grade_id:
        q = q.filter(Assignment.class_id == student.grade_id)
    rows = q.order_by(Assignment.due_date.asc().nullslast(), Assignment.created_at.desc()).limit(limit).all()
    return [
        {
            "id": a.id,
            "title": a.title,
            "subject": a.subject_name,
            "due_date": a.due_date.isoformat() if a.due_date else None,
            "status": a.status,
        }
        for a in rows
    ]


def _library(db: Session, student_id: str, limit: int = 10) -> dict:
    rows = (
        db.query(BookBorrowing, Book)
        .join(Book, BookBorrowing.book_id == Book.id)
        .filter(
            BookBorrowing.borrower_type == "student",
            BookBorrowing.borrower_id == student_id,
        )
        .order_by(BookBorrowing.borrow_date.desc())
        .limit(limit)
        .all()
    )
    items = []
    total_fine = 0.0
    for borrowing, book in rows:
        fine = float(borrowing.fine_amount or 0)
        total_fine += fine
        items.append({
            "id": borrowing.id,
            "book_id": book.id,
            "title": book.title,
            "author": book.author,
            "borrow_date": borrowing.borrow_date.isoformat() if borrowing.borrow_date else None,
            "due_date": borrowing.due_date.isoformat() if borrowing.due_date else None,
            "return_date": borrowing.return_date.isoformat() if borrowing.return_date else None,
            "status": borrowing.status,
            "fine_amount": fine,
        })
    return {"items": items, "total_fine": round(total_fine, 2), "count": len(items)}


def parent_notes(db: Session, school_id: str, student_ids: list[str], limit: int = 10) -> list[dict]:
    """Teacher notes + behaviour notices written to the parent."""
    if not student_ids:
        return []
    rows = (
        db.query(ChatMessage, ChatThread)
        .join(ChatThread, ChatMessage.thread_id == ChatThread.id)
        .filter(
            ChatMessage.school_id == school_id,
            ChatThread.student_id.in_(student_ids),
            ChatMessage.message_kind.in_(("note", "behavior")),
        )
        .order_by(ChatMessage.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": message.id,
            "thread_id": thread.id,
            "student_id": thread.student_id,
            "kind": message.message_kind,
            "body": message.body,
            "sender_id": message.sender_id,
            "created_at": message.created_at.isoformat() if message.created_at else None,
        }
        for message, thread in rows
    ]


def school_calendar(db: Session, school_id: str, limit: int = 10) -> list[dict]:
    """Upcoming school events (calendar card)."""
    now = datetime.now(timezone.utc)
    rows = (
        db.query(Event)
        .filter(Event.school_id == school_id, Event.event_date >= now)
        .order_by(Event.event_date.asc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": event.id,
            "title": event.title,
            "description": event.description,
            "event_type": event.event_type,
            "event_date": event.event_date.isoformat() if event.event_date else None,
            "end_date": event.end_date.isoformat() if event.end_date else None,
            "location": event.location,
        }
        for event in rows
    ]


def build_child_home(db: Session, school_id: str, student: Student) -> dict:
    """Everything the parent sees about one child."""
    periods = timetable_service.get_periods_for_day(
        db, school_id, section_id=student.section_id
    )
    period_summary = timetable_service.summarize_periods(periods)
    rank = rank_service.rank_for_student(db, school_id, student.id)
    homeroom = rank_service.homeroom_teacher_name(db, student.section_id)

    return {
        "student_id": student.id,
        "section_id": student.section_id,
        "today_periods": periods,
        "period_summary": period_summary,
        "rank": rank,
        "homeroom_teacher": homeroom,
        "wallet_balance": _wallet_balance(db, student.id),
        "behavior": behavior_service.summary_for_student(db, student.id),
        "assignments": _assignments(db, school_id, student),
        "library": _library(db, student.id),
    }


def build_threads(db: Session, school_id: str, parent_id: str, student_ids: list[str]) -> list[dict]:
    """Conversation list shown on the parent home screen."""
    threads = chat_service.list_threads(db, school_id, parent_id=parent_id, limit=50)
    if student_ids:
        extra = chat_service.list_threads(db, school_id, student_ids=student_ids, limit=50)
        known = {t.id for t in threads}
        threads.extend(t for t in extra if t.id not in known)
    threads.sort(key=lambda t: (t.last_message_at is not None, t.last_message_at), reverse=True)
    return [chat_service.serialize_thread(t) for t in threads[:20]]
