"""Timetable service — the "1st .. 7th period" spine shared by every role.

The whole product (parent, student, teacher, director) shows *today* as an
ordered list of periods.  This module is the single source of truth for:

* which period a day contains,
* which subject / teacher / room belongs to a period,
* which period is running right now and which one comes next.

`TimetableEntry.period_number` is optional (legacy rows have none); when it is
missing the number is derived from the `start_time` ordering so old schools
keep working without a data migration.
"""
from datetime import date, datetime, time, timedelta
from sqlalchemy.orm import Session

from app.models.timetable import TimetableEntry
from app.models.subject import Subject
from app.models.classroom import Classroom
from app.models.section import Section
from app.models.class_ import ClassGrade
from app.models.teacher_profile import TeacherProfile
from app.models.user import User

#: Number of teaching periods in a normal school day (period 1 .. 7).
PERIODS_PER_DAY = 7


def day_index(day: date) -> int:
    """Monday = 0 ... Sunday = 6 (matches ``TimetableEntry.day_of_week``)."""
    return day.weekday()


def _minutes(value: time | None) -> int | None:
    if value is None:
        return None
    return value.hour * 60 + value.minute


def _hhmm(value: time | None) -> str | None:
    if value is None:
        return None
    return value.strftime("%H:%M")


def assign_period_numbers(entries: list[TimetableEntry]) -> dict[str, int]:
    """Map ``entry.id -> period_number``.

    Explicit ``period_number`` values win.  Entries without one are numbered
    in ``start_time`` order, continuing after the highest explicit number so
    the 1..7 sequence never breaks.
    """
    ordered = sorted(entries, key=lambda e: (e.start_time or time(0, 0), e.id or ""))
    mapping: dict[str, int] = {}
    next_number = 1
    for entry in ordered:
        explicit = getattr(entry, "period_number", None)
        if explicit:
            mapping[entry.id] = int(explicit)
            next_number = max(next_number, int(explicit) + 1)
        else:
            mapping[entry.id] = next_number
            next_number += 1
    return mapping


def _lookup_maps(db: Session, entries: list[TimetableEntry]) -> dict:
    subject_ids = {e.subject_id for e in entries if e.subject_id}
    classroom_ids = {e.classroom_id for e in entries if e.classroom_id}
    section_ids = {e.section_id for e in entries if e.section_id}
    teacher_ids = {e.teacher_id for e in entries if e.teacher_id}

    subjects = {}
    if subject_ids:
        for s in db.query(Subject).filter(Subject.id.in_(subject_ids)).all():
            subjects[s.id] = s

    classrooms = {}
    if classroom_ids:
        for c in db.query(Classroom).filter(Classroom.id.in_(classroom_ids)).all():
            classrooms[c.id] = c

    sections = {}
    if section_ids:
        for s in db.query(Section).filter(Section.id.in_(section_ids)).all():
            sections[s.id] = s

    class_ids = {s.class_id for s in sections.values() if s.class_id}
    classes = {}
    if class_ids:
        for c in db.query(ClassGrade).filter(ClassGrade.id.in_(class_ids)).all():
            classes[c.id] = c

    teachers = {}
    teacher_users = {}
    if teacher_ids:
        for t in db.query(TeacherProfile).filter(TeacherProfile.id.in_(teacher_ids)).all():
            teachers[t.id] = t
        user_ids = {t.user_id for t in teachers.values() if t.user_id}
        if user_ids:
            for u in db.query(User).filter(User.id.in_(user_ids)).all():
                teacher_users[u.id] = u

    return {
        "subjects": subjects,
        "classrooms": classrooms,
        "sections": sections,
        "classes": classes,
        "teachers": teachers,
        "teacher_users": teacher_users,
    }


def get_periods_for_day(
    db: Session,
    school_id: str,
    *,
    section_id: str | None = None,
    teacher_id: str | None = None,
    on_date: date | None = None,
    now: datetime | None = None,
) -> list[dict]:
    """Return the ordered periods of one school day.

    Exactly one of ``section_id`` / ``teacher_id`` normally drives the query;
    when both are given the teacher wins (a teacher view is always personal).
    """
    target = on_date or date.today()
    q = db.query(TimetableEntry).filter(
        TimetableEntry.school_id == school_id,
        TimetableEntry.day_of_week == day_index(target),
    )
    if teacher_id:
        q = q.filter(TimetableEntry.teacher_id == teacher_id)
    elif section_id:
        q = q.filter(TimetableEntry.section_id == section_id)

    entries = list(q.all())
    if not entries:
        return []

    maps = _lookup_maps(db, entries)
    numbers = assign_period_numbers(entries)

    now_dt = now or datetime.now()
    now_min = now_dt.hour * 60 + now_dt.minute

    periods: list[dict] = []
    for entry in entries:
        subject = maps["subjects"].get(entry.subject_id) if entry.subject_id else None
        room = maps["classrooms"].get(entry.classroom_id) if entry.classroom_id else None
        section = maps["sections"].get(entry.section_id) if entry.section_id else None
        klass = maps["classes"].get(section.class_id) if section and section.class_id else None
        teacher = maps["teachers"].get(entry.teacher_id) if entry.teacher_id else None
        teacher_user = maps["teacher_users"].get(teacher.user_id) if teacher and teacher.user_id else None

        start = _minutes(entry.start_time)
        end = _minutes(entry.end_time)
        periods.append({
            "entry_id": entry.id,
            "period_number": numbers.get(entry.id),
            "start_time": _hhmm(entry.start_time),
            "end_time": _hhmm(entry.end_time),
            "subject": subject.name if subject else None,
            "subject_code": subject.code if subject else None,
            "teacher_id": entry.teacher_id,
            "teacher_name": getattr(teacher_user, "full_name", None) if teacher_user else None,
            "room": room.name if room else None,
            "section_id": entry.section_id,
            "section_name": section.name if section else None,
            "class_name": klass.name if klass else None,
            "class_code": klass.code if klass else None,
            "_start_minutes": start,
            "_end_minutes": end,
        })

    periods.sort(key=lambda p: (p["period_number"] or 99, p["_start_minutes"] or 0))

    # status: past | current | next | upcoming
    next_assigned = False
    for period in periods:
        start = period.pop("_start_minutes")
        end = period.pop("_end_minutes")
        if start is None or end is None:
            period["status"] = "upcoming"
            continue
        if now_min < start:
            # the first period that has not started yet is "next"
            period["status"] = "next" if not next_assigned else "upcoming"
            next_assigned = True
        elif start <= now_min <= end:
            period["status"] = "current"
        else:
            period["status"] = "past"
    return periods


def summarize_periods(periods: list[dict]) -> dict:
    """Headline numbers used by every "Today" card."""
    current = None
    nxt = None
    for period in periods:
        if period.get("status") == "current" and current is None:
            current = period
        elif period.get("status") == "next" and nxt is None:
            nxt = period
    return {
        "current_period": current.get("period_number") if current else None,
        "current_subject": current.get("subject") if current else None,
        "next_period": nxt.get("period_number") if nxt else None,
        "next_subject": nxt.get("subject") if nxt else None,
        "next_start_time": (nxt.get("start_time") or nxt.get("time")) if nxt else None,
        "total_periods": len(periods),
    }


def periods_through_now(periods: list[dict]) -> list[dict]:
    """Periods already finished (or running) — 'what did I teach so far today'."""
    return [p for p in periods if p.get("status") in ("past", "current")]
