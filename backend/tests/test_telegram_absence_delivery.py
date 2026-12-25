"""Telegram absence alerts must actually be sent from the attendance path.

Attendance endpoints are sync `def` handlers, so FastAPI runs them in a worker
thread that has NO running asyncio loop. The original notifier only queued the
Telegram coroutine when a running loop existed, so in that context the alert
was silently dropped. These tests run the notifier from a worker thread, the
same way FastAPI does, and assert the Telegram message is delivered.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.notification_preference import NotificationPreference
from app.models.parent import Parent
from app.models.parent_student_link import ParentStudentLink
from app.models.school import School
from app.models.student import Student
from app.models.telegram_bot import SchoolTelegramBot
from app.models.user import User
from app.services import notification_service


@pytest.fixture
def session_factory(tmp_path):
    # File-backed SQLite so the notifier can run in a worker thread
    # (an in-memory SQLite connection is bound to its creating thread).
    engine = create_engine(
        f"sqlite:///{tmp_path / 'notify.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    yield sessionmaker(bind=engine)
    engine.dispose()


def _seed(db, *, telegram_on=True, chat_id="555", with_bot=True):
    school = School(name="Test School", code="TS-1")
    db.add(school)
    db.flush()
    user = User(email="parent@test.local", full_name="Parent One", hashed_password="x",
                school_id=school.id)
    db.add(user)
    db.flush()
    parent = Parent(user_id=user.id, school_id=school.id, full_name="Parent One", phone_1="0911000000")
    db.add(parent)
    db.flush()
    student = Student(first_name="Abebe", last_name="Kebede", student_id="STU-T-1",
                      gender="male", date_of_birth=date(2015, 1, 1), admission_date=date(2024, 9, 1),
                      school_id=school.id, status="active")
    db.add(student)
    db.flush()
    db.add(ParentStudentLink(parent_id=parent.id, student_id=student.id, school_id=school.id))
    db.add(NotificationPreference(user_id=user.id, school_id=school.id,
                                  telegram_on=telegram_on, telegram_chat_id=chat_id))
    if with_bot:
        db.add(SchoolTelegramBot(school_id=school.id, bot_token="123:abc", bot_name="B",
                                 bot_username="b_bot", is_active=True))
    db.commit()
    return school, student


def _run_in_worker_thread(fn, *args):
    # Mirrors FastAPI running a sync `def` endpoint in its threadpool.
    with ThreadPoolExecutor(max_workers=1) as ex:
        return ex.submit(fn, *args).result(timeout=10)


def test_telegram_absence_alert_is_sent_from_worker_thread(session_factory):
    send = AsyncMock(return_value=None)
    with patch.object(notification_service, "send_telegram_message", send):
        db = session_factory()
        school, student = _seed(db)
        _run_in_worker_thread(
            notification_service.notify_parents_of_absence,
            db, student.id, "2026-12-25", school.id, school.name,
        )
        db.close()

    assert send.await_count == 1
    args = send.await_args.args
    assert args[0] == "123:abc"          # bot token
    assert args[1] == "555"              # linked chat id
    assert "Abebe Kebede" in args[2]     # message names the student


def test_no_telegram_when_parent_not_linked(session_factory):
    send = AsyncMock(return_value=None)
    with patch.object(notification_service, "send_telegram_message", send):
        db = session_factory()
        school, student = _seed(db, chat_id=None)
        _run_in_worker_thread(
            notification_service.notify_parents_of_absence,
            db, student.id, "2026-12-25", school.id, school.name,
        )
        db.close()
    assert send.await_count == 0


def test_no_telegram_when_school_has_no_bot(session_factory):
    send = AsyncMock(return_value=None)
    with patch.object(notification_service, "send_telegram_message", send):
        db = session_factory()
        school, student = _seed(db, with_bot=False)
        _run_in_worker_thread(
            notification_service.notify_parents_of_absence,
            db, student.id, "2026-12-25", school.id, school.name,
        )
        db.close()
    assert send.await_count == 0


def test_telegram_failure_does_not_break_attendance(session_factory):
    send = AsyncMock(side_effect=RuntimeError("telegram down"))
    with patch.object(notification_service, "send_telegram_message", send):
        db = session_factory()
        school, student = _seed(db)
        # Must not raise: a Telegram outage cannot fail attendance marking.
        _run_in_worker_thread(
            notification_service.notify_parents_of_absence,
            db, student.id, "2026-12-25", school.id, school.name,
        )
        db.close()
    assert send.await_count == 1
