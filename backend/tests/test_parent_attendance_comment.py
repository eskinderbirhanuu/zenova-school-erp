"""A parent's note on their child's attendance day."""
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints import parent_portal


def _user():
    user = MagicMock()
    user.id = "user-1"
    user.school_id = "school-1"
    return user


def _payload(student_id="student-1", date="2026-12-30", note="Doctor appointment"):
    from app.api.v1.endpoints.parent_portal import AttendanceComment

    return AttendanceComment(student_id=student_id, date=date, note=note)


def test_rejects_a_children_that_is_not_linked():
    db = MagicMock()
    with patch.object(parent_portal, "get_linked_student_ids", return_value=["student-9"]):
        with pytest.raises(HTTPException) as exc:
            parent_portal.parent_attendance_comment(data=_payload(), db=db, current_user=_user())
    assert exc.value.status_code == 404


def test_rejects_a_malformed_date():
    db = MagicMock()
    with patch.object(parent_portal, "get_linked_student_ids", return_value=["student-1"]):
        with pytest.raises(HTTPException) as exc:
            parent_portal.parent_attendance_comment(data=_payload(date="30-12-2026"), db=db, current_user=_user())
    assert exc.value.status_code == 422


def test_rejects_a_blank_note():
    db = MagicMock()
    with patch.object(parent_portal, "get_linked_student_ids", return_value=["student-1"]):
        with pytest.raises(HTTPException) as exc:
            parent_portal.parent_attendance_comment(data=_payload(note="   "), db=db, current_user=_user())
    assert exc.value.status_code == 422


def test_reports_a_day_with_no_attendance_row():
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None
    with patch.object(parent_portal, "get_linked_student_ids", return_value=["student-1"]):
        with pytest.raises(HTTPException) as exc:
            parent_portal.parent_attendance_comment(data=_payload(), db=db, current_user=_user())
    assert exc.value.status_code == 404
    assert "No attendance" in exc.value.detail


def test_note_lands_on_the_attendance_reason():
    record = MagicMock()
    record.id = "att-1"
    record.reason = None
    record.date.isoformat.return_value = "2026-12-30"
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = record
    with patch.object(parent_portal, "get_linked_student_ids", return_value=["student-1"]), \
            patch("app.core.audit.log_audit") as audit:
        result = parent_portal.parent_attendance_comment(data=_payload(), db=db, current_user=_user())

    assert record.reason == "Doctor appointment"
    assert result == {"id": "att-1", "reason": "Doctor appointment", "date": "2026-12-30"}
    audit.assert_called_once()
    db.commit.assert_called_once()
