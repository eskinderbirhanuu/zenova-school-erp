"""Grade entry: the office or the teacher of that class — nobody else."""
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints import academic


def _user(role_name):
    user = MagicMock()
    user.id = "user-1"
    user.school_id = "school-1"
    user.role = MagicMock()
    user.role.name = role_name
    return user


def _student(section_id):
    student = MagicMock()
    student.id = "student-1"
    student.section_id = section_id
    student.school_id = "school-1"
    return student


def test_teacher_may_grade_a_student_in_their_own_section():
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = _student("sec-1")
    with patch("app.services.viewer_scope.build_viewer", return_value=MagicMock()), \
            patch("app.services.viewer_scope.teacher_section_ids", return_value={"sec-1"}):
        academic._require_teacher_can_grade(db, _user("TEACHER"), "student-1")


def test_teacher_cannot_grade_another_section():
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = _student("sec-9")
    with patch("app.services.viewer_scope.build_viewer", return_value=MagicMock()), \
            patch("app.services.viewer_scope.teacher_section_ids", return_value={"sec-1"}):
        with pytest.raises(HTTPException) as exc:
            academic._require_teacher_can_grade(db, _user("TEACHER"), "student-1")
    assert exc.value.status_code == 404


def test_office_roles_are_not_scoped_to_sections():
    db = MagicMock()
    # No query is issued for an ADMIN: the guard returns before touching the db.
    academic._require_teacher_can_grade(db, _user("ADMIN"), "student-1")
    db.query.assert_not_called()


def test_grade_write_allows_the_office_or_the_teacher():
    from app.core.permissions import Permission

    source = open(academic.__file__, encoding="utf-8").read()
    assert "GRADE_WRITE = [require_permission(Permission.STUDENT_CREATE, Permission.GRADE_ENTER)]" in source
    assert Permission.GRADE_ENTER == "grades.enter"
