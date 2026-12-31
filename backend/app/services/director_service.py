"""Everything the Director dashboard shows, from real queries.

No figure here is invented: totals are counts, attendance is the day's real
attendance rows, gradebook status is exams vs entered results, at-risk students
are built from attendance, behaviour points and unpaid invoices, and the
activity feed is the audit log.
"""
from datetime import date, datetime, timedelta

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.academic_year import AcademicYear, Semester
from app.models.attendance import Attendance
from app.models.audit_log import AuditLog
from app.models.behavior import BehaviorRecord
from app.models.class_ import ClassGrade
from app.models.event import Event
from app.models.exam import Exam, ExamResult
from app.models.invoice import Invoice
from app.models.leave import LeaveRequest
from app.models.parent import Parent
from app.models.school import School
from app.models.section import Section
from app.models.staff_profile import StaffProfile
from app.models.student import Student
from app.models.subject import Subject
from app.models.teacher_profile import TeacherProfile
from app.models.timetable import TimetableEntry
from app.models.user import User
from app.services import behavior_service, timetable_service


def _pct(part: int, total: int) -> float:
    return round(part / total * 100, 1) if total else 0.0


def _name(user: User | None) -> str:
    return getattr(user, "full_name", "") if user else ""


def attendance_today(db: Session, school_id: str, day: date) -> dict:
    rows = db.query(Attendance.status, func.count(Attendance.id)).filter(
        Attendance.school_id == school_id,
        Attendance.date == day,
        Attendance.deleted_at.is_(None),
    ).group_by(Attendance.status).all()
    counts = {status: count for status, count in rows}
    present = counts.get("present", 0)
    late = counts.get("late", 0)
    absent = counts.get("absent", 0)
    excused = counts.get("excused", 0)
    total = present + late + absent + excused
    return {
        "date": day.isoformat(),
        "present": present,
        "late": late,
        "absent": absent,
        "excused": excused,
        "total": total,
        "pct": _pct(present + late, total),
    }


def attendance_summary(db: Session, school_id: str, day: date) -> dict:
    """Per-section presence for one date (Director card 5)."""
    sections = db.query(Section).filter(
        Section.school_id == school_id,
        Section.deleted_at.is_(None),
    ).all()
    classes = {
        c.id: c.name
        for c in db.query(ClassGrade).filter(ClassGrade.school_id == school_id).all()
    }
    rows = (
        db.query(Student.section_id, Attendance.status, func.count(Attendance.id))
        .join(Student, Student.id == Attendance.student_id)
        .filter(
            Attendance.school_id == school_id,
            Attendance.date == day,
            Attendance.deleted_at.is_(None),
        )
        .group_by(Student.section_id, Attendance.status)
        .all()
    )
    by_section: dict[str, dict[str, int]] = {}
    for section_id, status, count in rows:
        bucket = by_section.setdefault(section_id, {})
        bucket[status] = bucket.get(status, 0) + count

    items = []
    for section in sections:
        counts = by_section.get(section.id, {})
        present = counts.get("present", 0)
        late = counts.get("late", 0)
        absent = counts.get("absent", 0)
        total = present + late + absent + counts.get("excused", 0)
        class_name = classes.get(section.class_id, "")
        items.append({
            "section_id": section.id,
            "section_name": f"{class_name} {section.name}".strip(),
            "present": present,
            "late": late,
            "absent": absent,
            "total": total,
            "pct": _pct(present + late, total),
        })
    items.sort(key=lambda row: (row["pct"], row["section_name"]))
    return {"date": day.isoformat(), "sections": items}


def gradebook_status(db: Session, school_id: str) -> dict:
    """Per subject: how many exams exist and how many have results entered."""
    subjects = db.query(Subject).filter(
        Subject.school_id == school_id,
        Subject.deleted_at.is_(None),
    ).all()
    exams = db.query(Exam).filter(
        Exam.school_id == school_id,
        Exam.deleted_at.is_(None),
    ).all()
    exams_by_subject: dict[str, list[str]] = {}
    for exam in exams:
        exams_by_subject.setdefault(exam.subject_id, []).append(exam.id)

    entered = dict(
        db.query(ExamResult.exam_id, func.count(ExamResult.id))
        .filter(
            ExamResult.school_id == school_id,
            ExamResult.deleted_at.is_(None),
        )
        .group_by(ExamResult.exam_id)
        .all()
    )

    items = []
    for subject in subjects:
        exam_ids = exams_by_subject.get(subject.id, [])
        results_entered = sum(1 for exam_id in exam_ids if entered.get(exam_id, 0) > 0)
        items.append({
            "subject_id": subject.id,
            "subject": subject.name,
            "exams_total": len(exam_ids),
            "results_entered": results_entered,
            "missing": max(0, len(exam_ids) - results_entered),
        })
    items.sort(key=lambda row: (-row["missing"], row["subject"]))
    return {"items": items}


def gradebooks_complete_pct(db: Session, school_id: str) -> float:
    status = gradebook_status(db, school_id)
    totals = sum(row["exams_total"] for row in status["items"])
    entered = sum(row["results_entered"] for row in status["items"])
    return _pct(entered, totals)


def at_risk_students(db: Session, school_id: str, limit: int = 50) -> dict:
    """Attendance < 75%, behaviour points <= -5, or unpaid fees blocking promotion."""
    students = db.query(Student).filter(
        Student.school_id == school_id,
        Student.deleted_at.is_(None),
    ).all()
    if not students:
        return {"items": []}

    ids = [s.id for s in students]
    attendance_rows = db.query(
        Attendance.student_id, Attendance.status, func.count(Attendance.id)
    ).filter(
        Attendance.school_id == school_id,
        Attendance.student_id.in_(ids),
        Attendance.deleted_at.is_(None),
    ).group_by(Attendance.student_id, Attendance.status).all()
    attendance_by_student: dict[str, dict[str, int]] = {}
    for student_id, status, count in attendance_rows:
        attendance_by_student.setdefault(student_id, {})[status] = count

    points_rows = db.query(
        BehaviorRecord.student_id, func.coalesce(func.sum(BehaviorRecord.points), 0)
    ).filter(
        BehaviorRecord.school_id == school_id,
        BehaviorRecord.deleted_at.is_(None),
    ).group_by(BehaviorRecord.student_id).all()
    points_by_student = {student_id: float(points or 0) for student_id, points in points_rows}

    unpaid_rows = db.query(Invoice.student_id, func.count(Invoice.id)).filter(
        Invoice.school_id == school_id,
        Invoice.deleted_at.is_(None),
        Invoice.status.in_(("pending", "partial", "overdue", "draft")),
    ).group_by(Invoice.student_id).all()
    unpaid_by_student = {student_id: int(count) for student_id, count in unpaid_rows}

    sections = {
        s.id: s
        for s in db.query(Section).filter(Section.school_id == school_id).all()
    }
    classes = {
        c.id: c.name
        for c in db.query(ClassGrade).filter(ClassGrade.school_id == school_id).all()
    }

    items = []
    for student in students:
        counts = attendance_by_student.get(student.id, {})
        present = counts.get("present", 0) + counts.get("late", 0)
        total = sum(counts.values())
        attendance_pct = _pct(present, total) if total else 0.0
        points = points_by_student.get(student.id, 0.0)
        unpaid = unpaid_by_student.get(student.id, 0)
        reasons = []
        if total and attendance_pct < 75:
            reasons.append("attendance")
        if points <= -5:
            reasons.append("behaviour")
        if unpaid > 0:
            reasons.append("fees")
        if not reasons:
            continue
        section = sections.get(student.section_id) if student.section_id else None
        class_name = classes.get(section.class_id, "") if section else ""
        items.append({
            "student_id": student.id,
            "name": behavior_service.student_name(student),
            "section": f"{class_name} {section.name}".strip() if section else "",
            "attendance_pct": attendance_pct,
            "behavior_points": points,
            "unpaid_invoices": unpaid,
            "reasons": reasons,
        })
    items.sort(key=lambda row: (-len(row["reasons"]), row["attendance_pct"], row["name"]))
    return {"items": items[:limit]}


def staff_duty(db: Session, school_id: str, day: date) -> dict:
    """Teachers teaching today, teachers on approved leave, and the rest."""
    teachers = db.query(TeacherProfile).filter(
        TeacherProfile.school_id == school_id,
        TeacherProfile.deleted_at.is_(None),
    ).all()
    teacher_rows = []
    for teacher in teachers:
        user = db.query(User).filter(User.id == teacher.user_id).first()
        teacher_rows.append({"id": teacher.id, "name": _name(user), "user_id": teacher.user_id})

    busy_ids = {
        row.teacher_id
        for row in db.query(TimetableEntry.teacher_id).filter(
            TimetableEntry.school_id == school_id,
            TimetableEntry.day_of_week == day.weekday(),
            TimetableEntry.deleted_at.is_(None),
        ).all()
        if row.teacher_id
    }

    leave_user_ids = {
        row.user_id
        for row in db.query(StaffProfile.user_id)
        .join(LeaveRequest, LeaveRequest.staff_profile_id == StaffProfile.id)
        .filter(
            LeaveRequest.school_id == school_id,
            LeaveRequest.status == "approved",
            LeaveRequest.start_date <= day,
            LeaveRequest.end_date >= day,
            LeaveRequest.deleted_at.is_(None),
        ).all()
    }

    on_duty, on_leave, absent = [], [], []
    for row in teacher_rows:
        entry = {"teacher_id": row["id"], "name": row["name"]}
        if row["id"] in busy_ids:
            on_duty.append(entry)
        elif row["user_id"] in leave_user_ids:
            on_leave.append(entry)
        else:
            absent.append(entry)
    return {"date": day.isoformat(), "on_duty": on_duty, "on_leave": on_leave, "absent": absent}


def enrollment_trend(db: Session, school_id: str, months: int = 6) -> dict:
    """Admissions per month from students.admission_date."""
    today = date.today()
    start = date(today.year, today.month, 1) - timedelta(days=31 * (months - 1))
    rows = (
        db.query(Student.admission_date)
        .filter(
            Student.school_id == school_id,
            Student.deleted_at.is_(None),
            Student.admission_date >= start,
        )
        .all()
    )
    counts: dict[str, int] = {}
    for (admission_date,) in rows:
        if admission_date is None:
            continue
        key = admission_date.strftime("%Y-%m")
        counts[key] = counts.get(key, 0) + 1

    items = []
    cursor = date(today.year, today.month, 1)
    month_keys = []
    for _ in range(months):
        month_keys.append(cursor.strftime("%Y-%m"))
        cursor = (cursor - timedelta(days=1)).replace(day=1)
    for key in reversed(month_keys):
        items.append({"month": key, "label": key, "enrolled": counts.get(key, 0)})
    return {"items": items}


def activity(db: Session, school_id: str, limit: int = 20) -> dict:
    rows = (
        db.query(AuditLog)
        .filter(AuditLog.school_id == school_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
        .all()
    )
    user_ids = {row.user_id for row in rows if row.user_id}
    users = {u.id: u.full_name for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}
    return {
        "items": [
            {
                "actor": users.get(row.user_id, "System"),
                "action": row.action,
                "table_name": row.table_name,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ]
    }


def overview(db: Session, school_id: str, day: date) -> dict:
    school = db.query(School).filter(School.id == school_id).first()
    academic_year = db.query(AcademicYear).filter(
        AcademicYear.school_id == school_id,
        AcademicYear.is_current.is_(True),
    ).first()
    semester = db.query(Semester).filter(
        Semester.academic_year_id == academic_year.id,
    ).order_by(Semester.start_date.desc()).first() if academic_year else None

    counts = {
        "students": db.query(func.count(Student.id)).filter(
            Student.school_id == school_id, Student.deleted_at.is_(None)
        ).scalar() or 0,
        "teachers": db.query(func.count(TeacherProfile.id)).filter(
            TeacherProfile.school_id == school_id, TeacherProfile.deleted_at.is_(None)
        ).scalar() or 0,
        "staff": db.query(func.count(StaffProfile.id)).filter(
            StaffProfile.school_id == school_id, StaffProfile.deleted_at.is_(None)
        ).scalar() or 0,
        "sections": db.query(func.count(Section.id)).filter(
            Section.school_id == school_id, Section.deleted_at.is_(None)
        ).scalar() or 0,
        "subjects": db.query(func.count(Subject.id)).filter(
            Subject.school_id == school_id, Subject.deleted_at.is_(None)
        ).scalar() or 0,
        "parents": db.query(func.count(Parent.id)).filter(
            Parent.school_id == school_id, Parent.deleted_at.is_(None)
        ).scalar() or 0,
    }

    attendance = attendance_today(db, school_id, day)
    gradebook_pct = gradebooks_complete_pct(db, school_id)

    overdue = db.query(func.count(Invoice.id)).filter(
        Invoice.school_id == school_id,
        Invoice.deleted_at.is_(None),
        Invoice.due_date < day,
        Invoice.status.in_(("pending", "partial", "overdue", "draft")),
    ).scalar() or 0

    status = gradebook_status(db, school_id)
    missing_gradebooks = sum(1 for row in status["items"] if row["missing"] > 0)

    upcoming_events = db.query(func.count(Event.id)).filter(
        Event.school_id == school_id,
        Event.deleted_at.is_(None),
        Event.event_date >= datetime.combine(day, datetime.min.time()),
    ).scalar() or 0

    alerts = []
    if overdue:
        alerts.append({
            "kind": "overdue_invoices",
            "message": f"{overdue} invoice{'s' if overdue != 1 else ''} overdue",
            "severity": "destructive" if overdue >= 10 else "warning",
            "link": "/director/finance",
        })
    if missing_gradebooks:
        alerts.append({
            "kind": "gradebooks_due",
            "message": f"{missing_gradebooks} gradebook{'s' if missing_gradebooks != 1 else ''} missing results",
            "severity": "warning",
            "link": "/director/reports",
        })
    if upcoming_events:
        alerts.append({
            "kind": "upcoming_events",
            "message": f"{upcoming_events} upcoming event{'s' if upcoming_events != 1 else ''}",
            "severity": "info",
            "link": "/director/calendar",
        })

    return {
        "hero": {
            "school_name": school.name if school else "",
            "academic_year": academic_year.name if academic_year else None,
            "semester": getattr(semester, "name", None) if semester else None,
            "date": day.isoformat(),
        },
        "totals": counts,
        "attendance_today_pct": attendance["pct"],
        "attendance_today": attendance,
        "gradebooks_complete_pct": gradebook_pct,
        "alerts": alerts,
    }
