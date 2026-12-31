"""The student's own ID card: identity, class, school and QR code.

The QR is created on first request and reused afterwards. These tests pin
both paths plus the payload shape the web card and the phone card read.
"""
from unittest.mock import MagicMock, patch

from app.api.v1.endpoints import student_portal


def _student():
    student = MagicMock()
    student.id = "student-1"
    student.student_id = "STU-2026-00001"
    student.first_name = "Hanna"
    student.middle_name = None
    student.last_name = "Bekele"
    student.photo_url = "https://cdn.example/hanna.png"
    student.grade_id = "class-1"
    student.section_id = "section-1"
    student.branch_id = "branch-1"
    return student


def _named(name):
    obj = MagicMock()
    obj.name = name
    return obj


def _db(existing_qr):
    db = MagicMock()
    qr_query = MagicMock()
    if existing_qr is None:
        qr_query.filter.return_value.first.return_value = None
    else:
        qr_query.filter.return_value.first.return_value = existing_qr
    db.query.side_effect = [
        qr_query,
        MagicMock(**{"filter.return_value.first.return_value": _named("Zenova Academy")}),
        MagicMock(**{"filter.return_value.first.return_value": _named("Grade 8")}),
        MagicMock(**{"filter.return_value.first.return_value": _named("A")}),
    ]
    return db


def _user():
    user = MagicMock()
    user.id = "user-1"
    user.school_id = "school-1"
    return user


def test_existing_qr_is_reused():
    qr = MagicMock()
    qr.uuid = "uuid-existing"
    db = _db(qr)
    with patch.object(student_portal, "_get_student_for_user", return_value=_student()), \
            patch("app.services.qr_service.generate_qr") as generate, \
            patch("app.services.behavior_service.student_summary",
                  return_value={"positive_points": 4, "positive_count": 4,
                                "negative_points": 0, "negative_count": 0}):
        card = student_portal.student_portal_id_card(db=db, current_user=_user())

    generate.assert_not_called()
    assert card["qr_uuid"] == "uuid-existing"
    assert card["qr_payload"] == "zenova://card?uuid=uuid-existing"
    assert card["student_name"] == "Hanna Bekele"
    assert card["student_id"] == "STU-2026-00001"
    assert card["class_name"] == "Grade 8"
    assert card["section_name"] == "A"
    assert card["school_name"] == "Zenova Academy"
    assert card["photo_url"] == "https://cdn.example/hanna.png"
    assert card["behavior"]["positive_count"] == 4


def test_first_request_generates_the_qr_for_this_student():
    db = _db(None)
    generated = MagicMock()
    generated.uuid = "uuid-new"
    with patch.object(student_portal, "_get_student_for_user", return_value=_student()), \
            patch("app.services.qr_service.generate_qr", return_value=generated) as generate, \
            patch("app.services.behavior_service.student_summary", return_value={}):
        card = student_portal.student_portal_id_card(db=db, current_user=_user())

    generate.assert_called_once()
    args, kwargs = generate.call_args
    assert args[1:] == ("student", "student-1", "school-1", "branch-1")
    assert kwargs["user_id"] == "user-1"
    assert card["qr_payload"] == "zenova://card?uuid=uuid-new"
