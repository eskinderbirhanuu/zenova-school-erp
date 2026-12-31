"""Today's periods 1–7 — the shared school-day spine.

One function, :func:`day_periods`, answers "what is happening in each section,
period by period, on this date" for every dashboard (student, teacher, parent,
director). Legacy timetable rows carry no period number, so the number is
derived from the ordered start times of the day: the earliest bell is period 1.
"""
from datetime import date, datetime, time

from sqlalchemy.orm import Session

from app.models.class_ import ClassGrade
from app.models.classroom import Classroom
from app.models.section import Section
from app.models.subject import Subject
from app.models.teacher_profile import TeacherProfile
from app.models.timetable import TimetableEntry
from app.models.user import User


def _clock(value) -> str:
    if isinstance(value, time):
        return value.strftime("%H:%M")
    return str(value)[:5] if value else ""


def _as_time(value) -> time:
    if isinstance(value, time):
        return value
    return time.fromisoformat(_clock(value))


def period_numbers(entries) -> dict[time, int]:
    """1-based period number for each distinct start time of the day."""
    starts = sorted({_as_time(e.start_time) for e in entries})
    return {start: index + 1 for index, start in enumerate(starts)}


def _statuses(period_keys: list[tuple[int, time, time]], now: time) -> dict[int, str]:
    """past | current | next | upcoming for each period of the day."""
    status: dict[int, str] = {}
    next_marked = False
    for number, start, end in period_keys:
        if start <= now <= end:
            status[number] = "current"
        elif now > end:
            status[number] = "past"
        elif not next_marked:
            status[number] = "next"
            next_marked = True
        else:
            status[number] = "upcoming"
    return status


def day_periods(
    db: Session,
    school_id: str,
    day: date,
    *,
    section_ids: set[str] | None = None,
    teacher_id: str | None = None,
    now: time | None = None,
) -> list[dict]:
    """Every timetable period for ``day``, ordered by period then section.

    ``section_ids`` restricts the result to those sections (``None`` = the whole
    school); ``teacher_id`` keeps only entries a teacher teaches.
    """
    query = db.query(TimetableEntry).filter(
        TimetableEntry.school_id == school_id,
        TimetableEntry.day_of_week == day.weekday(),
        TimetableEntry.deleted_at.is_(None),
    )
    if section_ids is not None:
        if not section_ids:
            return []
        query = query.filter(TimetableEntry.section_id.in_(section_ids))
    if teacher_id:
        query = query.filter(TimetableEntry.teacher_id == teacher_id)

    entries = query.order_by(TimetableEntry.start_time, TimetableEntry.section_id).all()
    if not entries:
        return []

    numbers = period_numbers(entries)
    clock = now or datetime.now().time()
    day_keys = sorted({
        (numbers[_as_time(e.start_time)], _as_time(e.start_time), _as_time(e.end_time))
        for e in entries
    })
    status_by_period = _statuses(day_keys, clock)

    section_map = {
        s.id: s
        for s in db.query(Section).filter(Section.id.in_({e.section_id for e in entries})).all()
    }
    class_map = {
        c.id: c
        for c in db.query(ClassGrade).filter(ClassGrade.id.in_({s.class_id for s in section_map.values()})).all()
    }
    subject_map = {
        s.id: s
        for s in db.query(Subject).filter(Subject.id.in_({e.subject_id for e in entries if e.subject_id})).all()
    }
    room_map = {
        r.id: r
        for r in db.query(Classroom).filter(
            Classroom.id.in_({e.classroom_id for e in entries if e.classroom_id})
        ).all()
    }
    teacher_profiles = {
        t.id: t
        for t in db.query(TeacherProfile).filter(
            TeacherProfile.id.in_({e.teacher_id for e in entries if e.teacher_id})
        ).all()
    }
    teacher_users = {
        u.id: u
        for u in db.query(User).filter(
            User.id.in_({t.user_id for t in teacher_profiles.values() if t.user_id})
        ).all()
    }

    periods: list[dict] = []
    for entry in entries:
        number = numbers[_as_time(entry.start_time)]
        section = section_map.get(entry.section_id)
        klass = class_map.get(section.class_id) if section else None
        subject = subject_map.get(entry.subject_id)
        room = room_map.get(entry.classroom_id) if entry.classroom_id else None
        profile = teacher_profiles.get(entry.teacher_id) if entry.teacher_id else None
        teacher_user = teacher_users.get(profile.user_id) if profile else None
        periods.append({
            "entry_id": entry.id,
            "period_number": number,
            "start_time": _clock(entry.start_time),
            "end_time": _clock(entry.end_time),
            "status": status_by_period.get(number, "upcoming"),
            "subject_id": entry.subject_id,
            "subject": subject.name if subject else "",
            "teacher_id": entry.teacher_id,
            "teacher_name": getattr(teacher_user, "full_name", "") if teacher_user else "",
            "section_id": entry.section_id,
            "section_name": section.name if section else "",
            "class_name": klass.name if klass else "",
            "room": room.name if room else "",
        })
    return sorted(periods, key=lambda p: (p["period_number"], p["section_name"]))


def summarize(periods: list[dict]) -> dict:
    """Counts + the one running period and the next, for a compact header."""
    current = next((p for p in periods if p["status"] == "current"), None)
    nxt = next((p for p in periods if p["status"] == "next"), None)
    return {
        "total": len(periods),
        "past": sum(1 for p in periods if p["status"] == "past"),
        "current": current,
        "next": nxt,
    }


def school_day_grid(db: Session, school_id: str, day: date) -> dict:
    """The director's school-day grid: periods as rows, sections as columns."""
    periods = day_periods(db, school_id, day)
    sections: dict[str, str] = {}
    rows: dict[int, dict] = {}
    for period in periods:
        sections[period["section_id"]] = (
            f"{period['class_name']} {period['section_name']}".strip() or period["section_name"]
        )
        row = rows.setdefault(period["period_number"], {
            "period_number": period["period_number"],
            "start_time": period["start_time"],
            "end_time": period["end_time"],
            "status": period["status"],
            "sections": [],
        })
        row["sections"].append({
            "section_id": period["section_id"],
            "section_name": sections[period["section_id"]],
            "subject": period["subject"],
            "teacher_name": period["teacher_name"],
            "room": period["room"],
        })
    return {
        "date": day.isoformat(),
        "sections": [
            {"section_id": sid, "section_name": name}
            for sid, name in sorted(sections.items(), key=lambda pair: pair[1])
        ],
        "periods": [rows[number] for number in sorted(rows)],
    }
