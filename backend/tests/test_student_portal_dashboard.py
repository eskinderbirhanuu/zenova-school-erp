from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.api.v1.endpoints.student_portal import (
    _build_assignments,
    student_portal_dashboard,
)


def test_student_dashboard_returns_backend_contract_fields():
    db = MagicMock()
    student = SimpleNamespace(
        id="student-1",
        user_id="user-1",
        school_id="school-1",
        student_id="STU-1",
        first_name="Abebe",
        last_name="Kebede",
        photo_url=None,
        grade_id=None,
        section_id=None,
        admission_date=None,
    )
    user = SimpleNamespace(id="user-1", school_id="school-1")

    with patch(
        "app.api.v1.endpoints.student_portal._get_student_for_user",
        return_value=student,
    ), patch(
        "app.api.v1.endpoints.student_portal._build_attendance_summary",
        return_value={"attendance_pct": 90, "total_days": 10, "present_days": 9,
                      "absent_days": 1, "late_days": 0},
    ) as attendance, patch(
        "app.api.v1.endpoints.student_portal._build_exam_results",
        return_value=[{"subject": "Mathematics", "score": 82, "max_score": 100}],
    ), patch(
        "app.api.v1.endpoints.student_portal._build_schedule",
        return_value=[{"time": "09:00", "subject": "Mathematics", "room": "Room 2"}],
    ), patch(
        "app.api.v1.endpoints.student_portal._build_assignments",
        return_value=[{"title": "Worksheet", "subject": "Mathematics", "due_date": ""}],
    ) as assignments, patch(
        "app.api.v1.endpoints.student_portal._build_wallet",
        return_value=None,
    ) as wallet:
        result = student_portal_dashboard(db=db, current_user=user)

    assert result["student_name"] == "Abebe Kebede"
    assert result["attendance_pct"] == 90
    assert result["subject_grades"][0]["subject"] == "Mathematics"
    assert result["today_schedule"][0]["time"] == "09:00"
    assert result["upcoming_assignments"][0]["title"] == "Worksheet"
    assert result["wallet_balance"] is None
    attendance.assert_called_once_with(db, "student-1", "school-1")
    assignments.assert_called_once_with(db, "school-1", None, None)
    wallet.assert_called_once_with(db, "student-1", "school-1")


def test_student_assignments_are_limited_to_school_audience_and_upcoming_dates():
    db = MagicMock()
    query = db.query.return_value
    query.filter.return_value = query
    query.order_by.return_value = query
    query.limit.return_value = query
    query.all.return_value = []

    assert _build_assignments(db, "school-1", "section-1", "grade-1") == []

    query.filter.assert_called_once()
    rendered_filters = " ".join(str(expression) for expression in query.filter.call_args.args)
    assert "assignments.school_id" in rendered_filters
    assert "assignments.section_id" in rendered_filters
    assert "assignments.class_id" in rendered_filters
    assert "assignments.due_date" in rendered_filters
