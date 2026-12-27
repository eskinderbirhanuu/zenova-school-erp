"""Absence alert reaches the parent INSIDE the ERP (in-app notification), with no Telegram.

Telegram is not verifiable from the sandbox and not yet configured on any school server.
The in-app channel is the one parents can use today, so it must work on its own.
"""
import os
from datetime import date
from unittest.mock import patch

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.communication import Notification
from app.models.parent import Parent
from app.models.parent_student_link import ParentStudentLink
from app.models.school import School
from app.models.student import Student
from app.models.user import User
from app.services.notification_service import notify_parents_of_absence


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(School(id="sch-n", name="Notify Academy", code="NA1"))
    session.flush()
    session.add(User(id="u-par", school_id="sch-n", full_name="Parent Kebede",
                     email="par.n@x.demo", hashed_password="x", is_active=True))
    session.flush()
    session.add(Parent(id="par-n", school_id="sch-n", user_id="u-par",
                       full_name="Parent Kebede", parent_id="PAR-N1", phone_1="+251900000009"))
    session.add(Student(id="stu-n", student_id="STU-N1", first_name="Hanna", last_name="Lemma",
                        gender="F", date_of_birth=date(2015, 5, 5), admission_date=date(2024, 9, 1),
                        school_id="sch-n"))
    session.flush()
    session.add(ParentStudentLink(parent_id="par-n", student_id="stu-n", school_id="sch-n", is_primary=True))
    session.commit()
    yield session
    session.close()
    engine.dispose()


def test_absence_creates_inapp_notification_for_parent(db):
    with patch("app.services.notification_service.send_telegram_message") as tg:
        notify_parents_of_absence(db, "stu-n", "2026-12-25", "sch-n", "Notify Academy")
    rows = db.query(Notification).filter(Notification.user_id == "u-par").all()
    assert len(rows) == 1
    n = rows[0]
    assert n.title == "Absence Notification"
    assert "Hanna Lemma" in n.message
    assert "2026-12-25" in n.message
    assert n.school_id == "sch-n"
    # No Telegram bot is configured in this school, so nothing is sent there.
    tg.assert_not_called()


def test_absence_notification_is_scoped_to_the_child_school(db):
    # A notification must never be written for a parent of another school.
    notify_parents_of_absence(db, "stu-n", "2026-12-25", "other-school", "Other")
    assert db.query(Notification).count() == 0
