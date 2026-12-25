"""Regression tests — bulk student import hardening (VER-001/003/004).

* VER-001: a caller must not be able to link a new student to an arbitrary
  `user_id` (the student portal resolves records by `Student.user_id`).
* VER-003: one failed row must not silently discard rows already staged by
  earlier iterations of the loop.
* VER-004: an import where every row failed must not report HTTP 200.
"""
from datetime import date
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.api.v1.endpoints.students import (
    _allowed_import_user_ids,
    _import_students,
    bulk_import_students,
)
from app.schemas.student import StudentImportRow
from app.services import student_service

VALID_ROW = {
    "first_name": "Alice",
    "last_name": "Smith",
    "gender": "female",
    "date_of_birth": "2010-05-10",
}


def _user(user_id="user-1", school_id="school-1", is_superuser=False):
    user = MagicMock()
    user.id = user_id
    user.school_id = school_id
    user.is_superuser = is_superuser
    return user


class TestStudentImportRowSchema:
    def test_accepts_a_minimal_valid_row(self):
        row = StudentImportRow.model_validate(VALID_ROW)
        assert row.first_name == "Alice"
        assert row.gender == "female"

    def test_tenant_and_audit_fields_are_not_part_of_the_schema(self):
        """VER-001: these are server-assigned, never accepted from the body."""
        row = StudentImportRow.model_validate(
            {**VALID_ROW, "school_id": "attacker-school", "registered_by": "other-user"}
        )
        dumped = row.model_dump(exclude_none=True)
        assert "school_id" not in dumped
        assert "registered_by" not in dumped

    def test_unknown_columns_are_ignored(self):
        row = StudentImportRow.model_validate({**VALID_ROW, "totally_unknown": "x"})
        assert "totally_unknown" not in row.model_dump()

    def test_gender_is_normalised(self):
        row = StudentImportRow.model_validate({**VALID_ROW, "gender": "FEMALE"})
        assert row.gender == "female"

    def test_gender_must_be_male_or_female(self):
        with pytest.raises(ValidationError):
            StudentImportRow.model_validate({**VALID_ROW, "gender": "unknown"})

    def test_date_of_birth_is_required(self):
        data = {k: v for k, v in VALID_ROW.items() if k != "date_of_birth"}
        with pytest.raises(ValidationError):
            StudentImportRow.model_validate(data)

    def test_invalid_date_is_rejected(self):
        with pytest.raises(ValidationError):
            StudentImportRow.model_validate({**VALID_ROW, "date_of_birth": "not-a-date"})

    def test_user_id_is_accepted_for_endpoint_validation(self):
        row = StudentImportRow.model_validate({**VALID_ROW, "user_id": "user-9"})
        assert row.user_id == "user-9"


class TestAllowedImportUserIds:
    def _db(self, users, linked):
        db = MagicMock()
        db.query.return_value.filter.return_value.all.side_effect = [users, linked]
        return db

    def test_only_unlinked_student_accounts_are_allowed(self):
        student = MagicMock()
        student.id = "u-student"
        student.roles = [MagicMock(name="role")]
        student.roles[0].name = "STUDENT"
        linked_user = MagicMock()
        linked_user.id = "u-linked"
        linked_user.roles = [MagicMock(name="role")]
        linked_user.roles[0].name = "STUDENT"
        parent = MagicMock()
        parent.id = "u-parent"
        parent.roles = [MagicMock(name="role")]
        parent.roles[0].name = "PARENT"

        db = self._db([student, linked_user, parent], [("u-linked",)])
        assert _allowed_import_user_ids(db, {"u-student", "u-linked", "u-parent"}, "school-1") == {
            "u-student"
        }

    def test_unknown_ids_are_not_allowed(self):
        db = self._db([], [])
        assert _allowed_import_user_ids(db, {"u-ghost"}, "school-1") == set()

    def test_empty_request_short_circuits(self):
        db = MagicMock()
        assert _allowed_import_user_ids(db, set(), "school-1") == set()
        db.query.assert_not_called()

    def test_missing_school_short_circuits(self):
        db = MagicMock()
        assert _allowed_import_user_ids(db, {"u-1"}, None) == set()
        db.query.assert_not_called()


class TestBulkCreateStudentsHardening:
    def _db(self):
        return MagicMock()

    def test_user_id_is_rejected_by_direct_service_callers(self):
        """Defence in depth: without endpoint approval no account may be linked."""
        db = self._db()
        result = student_service.bulk_create_students(
            db,
            [{**VALID_ROW, "student_id": "STU-1", "user_id": "u-ghost"}],
        )
        assert result["created"] == []
        assert "unlinked student account" in result["errors"][0]
        db.add.assert_not_called()

    def test_user_id_is_accepted_when_explicitly_allowed(self):
        db = self._db()
        with patch("app.services.student_service.enqueue_sync"):
            result = student_service.bulk_create_students(
                db,
                [{**VALID_ROW, "student_id": "STU-1", "user_id": "u-student"}],
                allowed_user_ids={"u-student"},
            )
        assert len(result["created"]) == 1
        assert result["errors"] == []

    def test_invalid_row_does_not_roll_back_valid_rows(self):
        """VER-003: validation happens before insert; no in-loop rollback."""
        db = self._db()
        with patch("app.services.student_service.enqueue_sync"):
            result = student_service.bulk_create_students(
                db,
                [
                    {**VALID_ROW, "student_id": "STU-1"},
                    {"first_name": "", "last_name": "Broken", "gender": "male"},
                ],
            )
        assert len(result["created"]) == 1
        assert len(result["errors"]) == 1
        db.rollback.assert_not_called()

    def test_error_numbers_use_the_caller_row_numbers(self):
        db = self._db()
        with patch("app.services.student_service.enqueue_sync"):
            result = student_service.bulk_create_students(
                db,
                [
                    {"first_name": "", "last_name": "Broken", "gender": "male"},
                    {**VALID_ROW, "student_id": "STU-2"},
                ],
                row_numbers=[7, 8],
            )
        assert result["errors"][0].startswith("Row 7:")
        assert len(result["created"]) == 1

    def test_insert_failure_rolls_back_the_whole_batch_once(self):
        """A failed insert must not return a partly-filled created list."""
        db = self._db()
        with patch(
            "app.services.student_service.Student",
            side_effect=[MagicMock(), RuntimeError("constraint failed")],
        ):
            result = student_service.bulk_create_students(
                db,
                [
                    {**VALID_ROW, "student_id": "STU-1"},
                    {**VALID_ROW, "student_id": "STU-2"},
                ],
            )
        assert result["created"] == []
        assert len(result["errors"]) == 1
        assert "Import failed" in result["errors"][0]
        db.rollback.assert_called_once()
        db.commit.assert_not_called()

    def test_non_object_row_is_reported(self):
        db = self._db()
        result = student_service.bulk_create_students(db, ["not-a-dict"])
        assert result["created"] == []
        assert "must be an object" in result["errors"][0]


class TestImportEndpointHelper:
    def _current_user(self):
        return _user()

    def test_school_and_registered_by_are_forced_server_side(self):
        """VER-001: body values cannot override tenant or audit fields."""
        captured = {}

        def fake_bulk(db, rows, **kwargs):
            captured["rows"] = rows
            captured["kwargs"] = kwargs
            return {"created": [MagicMock()], "errors": []}

        with patch("app.services.id_service.generate_id", return_value="STU-1"), \
             patch("app.api.v1.endpoints.students._allowed_import_user_ids", return_value=set()), \
             patch("app.services.student_service.bulk_create_students", side_effect=fake_bulk):
            result = _import_students(
                MagicMock(),
                [{**VALID_ROW, "school_id": "other-school", "registered_by": "other-user"}],
                self._current_user(),
            )

        assert result["count"] == 1
        row = captured["rows"][0]
        assert row["school_id"] == "school-1"
        assert row["registered_by"] == "user-1"

    def test_foreign_user_id_is_rejected_before_insert(self):
        captured = {}

        def fake_bulk(db, rows, **kwargs):
            captured["rows"] = rows
            return {"created": [], "errors": []}

        with patch("app.services.id_service.generate_id", return_value="STU-1"), \
             patch("app.api.v1.endpoints.students._allowed_import_user_ids", return_value=set()), \
             patch("app.services.student_service.bulk_create_students", side_effect=fake_bulk):
            with pytest.raises(HTTPException) as exc:
                _import_students(
                    MagicMock(),
                    [{**VALID_ROW, "user_id": "user-from-another-school"}],
                    self._current_user(),
                )

        assert exc.value.status_code == 422
        assert captured["rows"] == []

    def test_valid_user_link_is_passed_through(self):
        captured = {}

        def fake_bulk(db, rows, **kwargs):
            captured["rows"] = rows
            return {"created": [MagicMock()], "errors": []}

        with patch("app.services.id_service.generate_id", return_value="STU-1"), \
             patch("app.api.v1.endpoints.students._allowed_import_user_ids", return_value={"u-ok"}), \
             patch("app.services.student_service.bulk_create_students", side_effect=fake_bulk):
            result = _import_students(
                MagicMock(),
                [{**VALID_ROW, "user_id": "u-ok"}],
                self._current_user(),
            )
        assert result["count"] == 1
        assert captured["rows"][0]["user_id"] == "u-ok"

    def test_all_rows_failing_returns_422(self):
        """VER-004: a total failure must not look like a successful import."""
        with patch("app.services.id_service.generate_id", return_value="STU-1"), \
             patch("app.api.v1.endpoints.students._allowed_import_user_ids", return_value=set()), \
             patch(
                 "app.services.student_service.bulk_create_students",
                 return_value={"created": [], "errors": ["Row 1: bad row"]},
             ):
            with pytest.raises(HTTPException) as exc:
                _import_students(MagicMock(), [VALID_ROW], self._current_user())

        assert exc.value.status_code == 422
        assert exc.value.detail["count"] == 0
        assert exc.value.detail["errors"]

    def test_partial_success_returns_200_with_counts(self):
        with patch("app.services.id_service.generate_id", return_value="STU-1"), \
             patch("app.api.v1.endpoints.students._allowed_import_user_ids", return_value=set()), \
             patch(
                 "app.services.student_service.bulk_create_students",
                 return_value={"created": [MagicMock()], "errors": ["Row 2: bad row"]},
             ):
            result = _import_students(
                MagicMock(),
                [VALID_ROW, {**VALID_ROW, "first_name": "Bob"}],
                self._current_user(),
            )
        assert result["count"] == 1
        assert len(result["errors"]) == 1

    def test_invalid_schema_row_is_reported_without_insert(self):
        with patch("app.services.id_service.generate_id", return_value="STU-1"), \
             patch("app.api.v1.endpoints.students._allowed_import_user_ids", return_value=set()), \
             patch(
                 "app.services.student_service.bulk_create_students",
                 return_value={"created": [MagicMock()], "errors": []},
             ) as bulk:
            result = _import_students(
                MagicMock(),
                [VALID_ROW, {**VALID_ROW, "gender": "nope"}],
                self._current_user(),
            )
        assert result["count"] == 1
        assert "gender" in result["errors"][0]
        assert len(bulk.call_args[0][1]) == 1

    def test_empty_import_is_not_an_error(self):
        with patch("app.services.id_service.generate_id", return_value="STU-1"), \
             patch(
                 "app.services.student_service.bulk_create_students",
                 return_value={"created": [], "errors": []},
             ):
            result = _import_students(MagicMock(), [], self._current_user())
        assert result == {
            "message": "0 students imported",
            "count": 0,
            "errors": [],
            "total_rows": 0,
            "imported_count": 0,
            "failed_count": 0,
            "duplicate_count": 0,
            "skipped_count": 0,
            "row_errors": [],
        }

    def test_superuser_must_name_a_school(self):
        superuser = _user(school_id=None, is_superuser=True)
        with pytest.raises(HTTPException) as exc:
            _import_students(MagicMock(), [VALID_ROW], superuser)
        assert exc.value.status_code == 422
        assert "school_id" in str(exc.value.detail)

    def test_endpoint_wrapper_delegates(self):
        with patch(
            "app.api.v1.endpoints.students._import_students",
            return_value={"message": "0 students imported", "count": 0, "errors": []},
        ) as helper:
            result = bulk_import_students(data=[], db=MagicMock(), current_user=_user())
        assert result["count"] == 0
        helper.assert_called_once()
