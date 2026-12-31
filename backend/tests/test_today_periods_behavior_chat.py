"""Tests for the elevated "Today" spine.

Covers the four building blocks that the parent / student / teacher home
screens now share:

* ``timetable_service`` — the 1..7 periods of the day (numbering, running /
  next / upcoming status),
* ``rank_service`` — class position for the report card,
* ``behavior_service`` — behaviour points (teacher writes, parent reads),
* ``chat_service`` — two-way parent ↔ teacher conversations.
"""
from datetime import date, datetime, time

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
import app.models  # noqa: F401  — registers every model on the metadata
from app.models.class_ import ClassGrade
from app.models.classroom import Classroom
from app.models.exam import Exam, ExamResult, ExamType
from app.models.school import School
from app.models.section import Section
from app.models.student import Student
from app.models.subject import Subject
from app.models.teacher_profile import TeacherProfile
from app.models.timetable import TimetableEntry
from app.models.user import User
from app.services import behavior_service, chat_service, rank_service, timetable_service

SCHOOL_ID = "school-1"
TODAY = date.today()


@pytest.fixture()
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def school(db):
    row = School(id=SCHOOL_ID, name="Zenova Academy", code="ZNV-1")
    db.add(row)
    db.commit()
    return row


@pytest.fixture()
def teacher_user(db, school):
    user = User(
        id="user-teacher",
        email="teacher@zenova.test",
        full_name="Tewodros Teacher",
        hashed_password="not-a-real-hash",
        school_id=SCHOOL_ID,
    )
    db.add(user)
    db.commit()
    profile = TeacherProfile(
        id="teacher-1",
        school_id=SCHOOL_ID,
        user_id=user.id,
        teacher_id="T-001",
    )
    db.add(profile)
    db.commit()
    return profile


@pytest.fixture()
def section(db, school, teacher_user):
    klass = ClassGrade(id="class-1", name="Grade 9", code="G9", school_id=SCHOOL_ID)
    db.add(klass)
    db.commit()
    sec = Section(id="section-1", school_id=SCHOOL_ID, name="9A", class_id=klass.id)
    db.add(sec)
    db.commit()
    return sec


@pytest.fixture()
def subject(db, school, section):
    row = Subject(id="subject-1", school_id=SCHOOL_ID, name="Mathematics", code="MATH", class_id=section.class_id)
    db.add(row)
    db.commit()
    return row


def _student(db, section, student_id, name, score=None):
    row = Student(
        id=student_id,
        student_id=f"STU-{student_id}",
        first_name=name,
        last_name="Student",
        gender="male",
        date_of_birth=date(2010, 1, 1),
        admission_date=date(2024, 9, 1),
        school_id=SCHOOL_ID,
        grade_id=section.class_id,
        section_id=section.id,
        status="active",
    )
    db.add(row)
    db.commit()
    return row


def _entry(db, section, subject, teacher, start, end, period_number=None):
    row = TimetableEntry(
        school_id=SCHOOL_ID,
        day_of_week=TODAY.weekday(),
        start_time=start,
        end_time=end,
        subject_id=subject.id,
        teacher_id=teacher.id,
        section_id=section.id,
        period_number=period_number,
    )
    db.add(row)
    db.commit()
    return row


class TestPeriodNumbering:
    def test_numbers_derived_from_start_time_when_missing(self, db, section, subject, teacher_user):
        _entry(db, section, subject, teacher_user, time(8, 0), time(8, 45))
        _entry(db, section, subject, teacher_user, time(8, 45), time(9, 30))
        _entry(db, section, subject, teacher_user, time(9, 30), time(10, 15))

        periods = timetable_service.get_periods_for_day(db, SCHOOL_ID, section_id=section.id)

        assert [p["period_number"] for p in periods] == [1, 2, 3]
        assert periods[0]["start_time"] == "08:00"
        assert periods[2]["end_time"] == "10:15"

    def test_explicit_period_number_wins(self, db, section, subject, teacher_user):
        _entry(db, section, subject, teacher_user, time(8, 0), time(8, 45), period_number=3)
        _entry(db, section, subject, teacher_user, time(8, 45), time(9, 30), period_number=1)

        periods = timetable_service.get_periods_for_day(db, SCHOOL_ID, section_id=section.id)

        assert [p["period_number"] for p in periods] == [1, 3]

    def test_period_carries_subject_teacher_and_section(self, db, section, subject, teacher_user):
        classroom = Classroom(id="room-1", name="Room 12", school_id=SCHOOL_ID)
        db.add(classroom)
        db.commit()
        _entry(db, section, subject, teacher_user, time(8, 0), time(8, 45))

        periods = timetable_service.get_periods_for_day(db, SCHOOL_ID, section_id=section.id)

        period = periods[0]
        assert period["subject"] == "Mathematics"
        assert period["teacher_name"] == "Tewodros Teacher"
        assert period["section_name"] == "9A"
        assert period["class_name"] == "Grade 9"


class TestPeriodStatus:
    def _day(self, db, section, subject, teacher_user):
        _entry(db, section, subject, teacher_user, time(8, 0), time(8, 45))
        _entry(db, section, subject, teacher_user, time(8, 45), time(9, 30))
        _entry(db, section, subject, teacher_user, time(9, 30), time(10, 15))

    def test_running_next_and_upcoming(self, db, section, subject, teacher_user):
        self._day(db, section, subject, teacher_user)
        now = datetime.combine(TODAY, time(9, 0))

        periods = timetable_service.get_periods_for_day(
            db, SCHOOL_ID, section_id=section.id, now=now
        )

        assert periods[0]["status"] == "past"
        assert periods[1]["status"] == "current"
        assert periods[2]["status"] == "next"

    def test_summary_reports_current_and_next(self, db, section, subject, teacher_user):
        self._day(db, section, subject, teacher_user)
        now = datetime.combine(TODAY, time(9, 0))

        periods = timetable_service.get_periods_for_day(
            db, SCHOOL_ID, section_id=section.id, now=now
        )
        summary = timetable_service.summarize_periods(periods)

        assert summary["current_period"] == 2
        assert summary["next_period"] == 3
        assert summary["total_periods"] == 3

    def test_teacher_view_only_returns_own_periods(self, db, section, subject, teacher_user):
        self._day(db, section, subject, teacher_user)

        periods = timetable_service.get_periods_for_day(
            db, SCHOOL_ID, teacher_id=teacher_user.id
        )

        assert len(periods) == 3
        assert all(p["teacher_id"] == teacher_user.id for p in periods)


class TestRank:
    def test_rank_by_total_score(self, db, section):
        first = _student(db, section, "stu-1", "Abe")
        second = _student(db, section, "stu-2", "Bereket")
        third = _student(db, section, "stu-3", "Chaltu")

        db.add(ExamType(id="exam-type-1", school_id=SCHOOL_ID, name="Quiz"))
        db.commit()
        exam = Exam(id="exam-1", school_id=SCHOOL_ID, name="Mid Term", exam_type_id="exam-type-1", subject_id="subject-1", class_id=section.class_id, max_score=100)
        db.add(exam)
        db.commit()
        for student, score in ((first, 90), (second, 75), (third, 60)):
            db.add(ExamResult(id=f"res-{student.id}", school_id=SCHOOL_ID, exam_id=exam.id, student_id=student.id, score=score))
        db.commit()

        ranks = rank_service.compute_section_ranks(db, SCHOOL_ID, section.id)

        assert ranks["stu-1"]["rank"] == 1
        assert ranks["stu-2"]["rank"] == 2
        assert ranks["stu-3"]["rank"] == 3
        assert ranks["stu-1"]["class_size"] == 3
        assert ranks["stu-1"]["percent"] == 90.0
        assert ranks["stu-1"]["average"] == 75.0

    def test_tied_students_share_the_same_rank(self, db, section):
        first = _student(db, section, "stu-1", "Abe")
        second = _student(db, section, "stu-2", "Bereket")
        db.add(ExamType(id="exam-type-1", school_id=SCHOOL_ID, name="Quiz"))
        db.commit()
        exam = Exam(id="exam-1", school_id=SCHOOL_ID, name="Mid Term", exam_type_id="exam-type-1", subject_id="subject-1", class_id=section.class_id, max_score=100)
        db.add(exam)
        db.commit()
        for student in (first, second):
            db.add(ExamResult(id=f"res-{student.id}", school_id=SCHOOL_ID, exam_id=exam.id, student_id=student.id, score=80))
        db.commit()

        ranks = rank_service.compute_section_ranks(db, SCHOOL_ID, section.id)

        assert ranks["stu-1"]["rank"] == ranks["stu-2"]["rank"] == 1

    def test_rank_for_student_without_section_is_empty(self, db):
        result = rank_service.rank_for_student(db, SCHOOL_ID, "missing")
        assert result["rank"] is None
        assert result["class_size"] == 0


class TestBehavior:
    def test_record_and_summary(self, db, section, teacher_user):
        student = _student(db, section, "stu-1", "Abe")

        behavior_service.create_record(
            db,
            school_id=SCHOOL_ID,
            recorded_by="user-teacher",
            student_id=student.id,
            category="positive",
            note="Excellent participation",
            period_number=2,
            teacher_id=teacher_user.id,
            section_id=section.id,
        )
        behavior_service.create_record(
            db,
            school_id=SCHOOL_ID,
            recorded_by="user-teacher",
            student_id=student.id,
            category="negative",
            note="Late to class",
            period_number=3,
            teacher_id=teacher_user.id,
            section_id=section.id,
        )

        summary = behavior_service.summary_for_student(db, student.id)

        assert summary["positive_count"] == 1
        assert summary["negative_count"] == 1
        assert summary["total_points"] == -2  # +1 positive, -3 negative
        assert summary["record_count"] == 2

    def test_unknown_category_is_rejected(self, db, section, teacher_user):
        student = _student(db, section, "stu-1", "Abe")
        with pytest.raises(ValueError):
            behavior_service.create_record(
                db,
                school_id=SCHOOL_ID,
                recorded_by="user-teacher",
                student_id=student.id,
                category="whatever",
            )


class TestChat:
    def test_thread_is_reused(self, db, school):
        first = chat_service.get_or_create_thread(
            db, SCHOOL_ID, "parent_teacher", parent_id="parent-1", student_id="stu-1", teacher_id="teacher-1"
        )
        second = chat_service.get_or_create_thread(
            db, SCHOOL_ID, "parent_teacher", parent_id="parent-1", student_id="stu-1", teacher_id="teacher-1"
        )
        assert first.id == second.id

    def test_messages_are_stored_in_order(self, db, school):
        thread = chat_service.get_or_create_thread(
            db, SCHOOL_ID, "parent_teacher", parent_id="parent-1", student_id="stu-1", teacher_id="teacher-1"
        )
        chat_service.add_message(db, thread, "user-teacher", "Salam, your son did well today", sender_role="TEACHER")
        chat_service.add_message(db, thread, "user-parent", "Thank you teacher", sender_role="PARENT", message_kind="text")

        messages = chat_service.list_messages(db, thread.id)

        assert len(messages) == 2
        assert messages[0].body.startswith("Salam")
        assert messages[1].body == "Thank you teacher"
        assert thread.last_message_preview == "Thank you teacher"

    def test_teacher_note_updates_thread_subject(self, db, school):
        thread = chat_service.get_or_create_thread(
            db, SCHOOL_ID, "parent_teacher", parent_id="parent-1", student_id="stu-1", teacher_id="teacher-1"
        )
        chat_service.add_message(db, thread, "user-teacher", "Please talk to your son", message_kind="note")

        db.refresh(thread)
        assert thread.subject == "Please talk to your son"
