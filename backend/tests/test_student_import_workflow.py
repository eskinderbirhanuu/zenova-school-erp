from io import BytesIO
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from openpyxl import Workbook
from starlette.datastructures import UploadFile

from app.api.v1.endpoints.students import (
    _normalize_import_headers,
    preview_student_import,
    preview_student_import_file,
)
from app.models.parent_student_link import ParentStudentLink
from app.services import student_service


def _user():
    return SimpleNamespace(id="user-1", school_id="school-1", is_superuser=False)


def test_import_headers_accept_common_aliases_and_preserve_original_row_number():
    assert _normalize_import_headers({
        "First Name": "Abebe",
        "Admission Number": "STU-1",
        "Class ID": "grade-1",
        "_source_row_number": 9,
    }) == {
        "first_name": "Abebe",
        "student_id": "STU-1",
        "grade_id": "grade-1",
        "_source_row_number": 9,
    }


def test_preview_validates_rows_without_inserting_students():
    db = MagicMock()
    result = preview_student_import(
        data=[{
            "first name": "Abebe",
            "last name": "Kebede",
            "gender": "MALE",
            "date of birth": "2010-01-15",
            "_source_row_number": 4,
        }],
        db=db,
        current_user=_user(),
    )

    assert result["total_rows"] == 1
    assert result["valid_count"] == 1
    assert result["failed_count"] == 0
    assert result["rows"][0]["row_number"] == 4
    assert result["rows"][0]["data"]["first_name"] == "Abebe"
    db.add.assert_not_called()
    db.commit.assert_not_called()


def test_preview_marks_duplicate_student_ids_by_original_row_number():
    db = MagicMock()
    db.query.return_value.filter.return_value.execution_options.return_value.first.return_value = None
    base = {
        "student_id": "STU-1",
        "first_name": "Abebe",
        "last_name": "Kebede",
        "gender": "male",
        "date_of_birth": "2010-01-15",
    }

    result = preview_student_import(
        data=[
            {**base, "_source_row_number": 2},
            {**base, "_source_row_number": 7},
        ],
        db=db,
        current_user=_user(),
    )

    assert result["valid_count"] == 1
    assert result["duplicate_count"] == 1
    assert result["rows"][1]["row_number"] == 7
    assert result["rows"][1]["errors"] == ["duplicate student_id in this file"]
    db.add.assert_not_called()
    db.commit.assert_not_called()


def test_csv_preview_parses_file_and_returns_validation_results():
    upload = MagicMock()
    upload.filename = "students.csv"
    upload.file = BytesIO(b"first_name,last_name,gender,date_of_birth\nAbebe,Kebede,male,2010-01-15\n")
    db = MagicMock()

    result = preview_student_import_file(file=upload, db=db, current_user=_user())

    assert result["total_rows"] == 1
    assert result["valid_count"] == 1
    assert result["rows"][0]["data"]["first_name"] == "Abebe"


def test_xlsx_preview_parses_workbook_before_import():
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(["first_name", "last_name", "gender", "date_of_birth"])
    worksheet.append(["Abebe", "Kebede", "male", "2010-01-15"])
    content = BytesIO()
    workbook.save(content)
    content.seek(0)
    upload = UploadFile(filename="students.xlsx", file=content)

    result = preview_student_import_file(file=upload, db=MagicMock(), current_user=_user())

    assert result["total_rows"] == 1
    assert result["valid_count"] == 1
    assert result["rows"][0]["data"]["first_name"] == "Abebe"


def test_preview_rejects_grade_outside_the_current_school():
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None

    result = preview_student_import(
        data=[{
            "first_name": "Abebe",
            "last_name": "Kebede",
            "gender": "male",
            "date_of_birth": "2010-01-15",
            "grade_id": "foreign-grade",
        }],
        db=db,
        current_user=_user(),
    )

    assert result["valid_count"] == 0
    assert result["rows"][0]["errors"] == ["grade_id was not found in this school"]


def test_bulk_import_persists_parent_link_and_operation_audit_in_batch_transaction():
    db = MagicMock()
    student = SimpleNamespace(
        student_id="STU-1",
        id="student-uuid-1",
        school_id="school-1",
        first_name="Abebe",
        last_name="Kebede",
    )

    with patch("app.services.student_service.Student", return_value=student), \
         patch("app.services.student_service.log_audit") as audit, \
         patch("app.services.student_service.enqueue_sync"):
        result = student_service.bulk_create_students(
            db,
            [{
                "student_id": "STU-1",
                "first_name": "Abebe",
                "last_name": "Kebede",
                "gender": "male",
                "date_of_birth": "2010-01-15",
                "school_id": "school-1",
            }],
            parent_links={"STU-1": ("parent-1", "Father")},
            audit_user_id="user-1",
        )

    assert len(result["created"]) == 1
    link = next(
        call.args[0]
        for call in db.add.call_args_list
        if isinstance(call.args[0], ParentStudentLink)
    )
    assert link.parent_id == "parent-1"
    assert link.student_id == "student-uuid-1"
    assert link.relationship == "Father"
    audit.assert_called_once()
    assert audit.call_args.kwargs["action"] == "STUDENT_IMPORT"
    assert audit.call_args.kwargs["school_id"] == "school-1"
    db.commit.assert_called_once()
