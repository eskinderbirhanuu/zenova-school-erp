"""Bulk student import regression tests — real in-memory SQLite DB.

Covers the Registrar bug where importing a file with one bad row crashed the
whole batch (single commit → IntegrityError → HTTP 500 → every row lost),
forcing one-at-a-time registration. The new implementation:

  1. imports ALL good rows even when some rows fail (per-row savepoints),
  2. generates sequential IDs inside the savepoint (no rollback-driven gaps),
  3. flags duplicates in-file and already-registered student_ids,
  4. validates FKs (grade/section/academic_year/branch) against the school,
  5. writes STUDENT_CREATED audit rows per imported student,
  6. parses Excel/CSV cells cleanly (float phone artifacts, datetime cells,
     Windows \\r\\n endings, UTF-8 BOM).
"""
import io
import pytest
from datetime import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.school import School
from app.models.student import Student
from app.models.audit_log import AuditLog
from app.models.qr_code import QRCode
from app.services import student_service
from app.utils.excel import _cell_to_str, _parse_csv_text


@pytest.fixture
def real_db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    db = Session()
    db.add(School(id="sch-1", name="Import School", code="IMP1"))
    db.commit()
    yield db
    db.close()
    engine.dispose()


def _row(i, **extra):
    d = {
        "first_name": f"Student{i}",
        "last_name": "Imported",
        "gender": "male" if i % 2 else "female",
        "date_of_birth": "2012-05-15",
    }
    d.update(extra)
    return d


class TestBulkImportTwentyStudents:
    def test_20_clean_rows_all_imported_with_sequential_ids(self, real_db):
        rows = [_row(i) for i in range(1, 21)]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1", create_qr=True)

        assert len(result["created"]) == 20, result["errors"]
        assert result["errors"] == []
        ids = [s.student_id for s in result["created"]]
        assert len(set(ids)) == 20
        for s in result["created"]:
            assert s.student_id.startswith("STU-")
        assert real_db.query(Student).count() == 20
        # First and last generated sequence numbers
        assert ids[0].endswith("00001")
        assert ids[-1].endswith("00020")

    def test_qr_and_audit_created_per_student(self, real_db):
        rows = [_row(i) for i in range(1, 6)]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")
        assert len(result["created"]) == 5
        audits = real_db.query(AuditLog).filter(AuditLog.action == "STUDENT_CREATED").count()
        assert audits == 5
        assert real_db.query(QRCode).count() == 5

    def test_sync_enqueued_per_student(self, real_db):
        from app.models.sync_queue import SyncQueue
        rows = [_row(i) for i in range(1, 4)]
        student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")
        assert real_db.query(SyncQueue).filter(SyncQueue.table_name == "students").count() == 3


class TestRowIsolation:
    def test_one_bad_row_does_not_kill_the_batch(self, real_db):
        """The headline regression: 20 rows where one crashes → 19 must survive."""
        rows = [_row(i, student_id=f"STU-2026-{i:05d}") for i in range(1, 21)]
        rows[9]["student_id"] = rows[0]["student_id"]  # duplicate of row 1

        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")

        assert len(result["created"]) == 19
        assert len(result["errors"]) == 1
        assert "Row 10" in result["errors"][0]
        assert real_db.query(Student).count() == 19

    def test_mid_batch_crash_keeps_earlier_rows(self, real_db):
        rows = [_row(i, student_id=f"STU-2026-{i:05d}") for i in range(1, 11)]
        # Force an in-savepoint crash on the last row by aliasing an id to an
        # existing student (db-level UNIQUE failure inside the savepoint).
        rows[0]["student_id"] = "STU-2026-77777"
        rows[9]["student_id"] = "STU-2026-77777"

        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")

        assert len(result["created"]) == 9
        assert real_db.query(Student).count() == 9
        kept = {s.student_id for s in result["created"]}
        assert "STU-2026-77777" in kept

    def test_duplicate_id_inside_file_flagged(self, real_db):
        rows = [_row(i, student_id="STU-2026-99999") for i in range(1, 4)]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")
        assert len(result["created"]) == 1
        assert len(result["errors"]) == 2
        assert "duplicate student_id" in result["errors"][0]

    def test_already_registered_student_flagged(self, real_db):
        student_service.bulk_create_students(real_db, [_row(1, student_id="STU-2026-12345")], id_school_id="sch-1")
        result = student_service.bulk_create_students(real_db, [_row(2, student_id="STU-2026-12345")], id_school_id="sch-1")
        assert len(result["created"]) == 0
        assert "already registered" in result["errors"][0]

    def test_invalid_grade_fk_flagged_without_killing_batch(self, real_db):
        rows = [_row(i) for i in range(1, 6)]
        rows[2]["grade_id"] = "grade-does-not-exist"
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")
        assert len(result["created"]) == 4
        assert len(result["errors"]) == 1
        assert "grade_id" in result["errors"][0]

    def test_error_details_structured(self, real_db):
        rows = [_row(1), {"first_name": "", "last_name": "X", "gender": "male"}]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")
        assert len(result["error_details"]) == 1
        detail = result["error_details"][0]
        assert detail["row"] == 2
        assert "first_name" in detail["error"]


class TestNormalization:
    def test_gender_normalized(self, real_db):
        rows = [
            _row(1, gender="Male"),
            _row(2, gender="F"),
            _row(3, gender="MALE"),
            _row(4, gender="female"),
        ]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")
        assert len(result["created"]) == 4
        genders = sorted({s.gender for s in result["created"]})
        assert genders == ["female", "male"]

    def test_unknown_columns_ignored(self, real_db):
        rows = [_row(1, totally_unknown_col="x", notes="ignored")]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1")
        assert len(result["created"]) == 1

    def test_admission_date_defaults_to_today(self, real_db):
        from datetime import date
        result = student_service.bulk_create_students(real_db, [_row(1)], id_school_id="sch-1")
        assert result["created"][0].admission_date == date.today()

    def test_invalid_date_row_flagged(self, real_db):
        result = student_service.bulk_create_students(real_db, [_row(1, date_of_birth="not-a-date")], id_school_id="sch-1")
        assert len(result["created"]) == 0
        assert "YYYY-MM-DD" in result["errors"][0]

    def test_whitespace_and_cr_stripped(self, real_db):
        result = student_service.bulk_create_students(
            real_db,
            [{"first_name": "  Abebe\r", "last_name": "\nKebede ", "gender": " male ", "date_of_birth": "2012-05-15"}],
            id_school_id="sch-1",
        )
        assert len(result["created"]) == 1
        s = result["created"][0]
        assert s.first_name == "Abebe"
        assert s.last_name == "Kebede"
        assert s.gender == "male"


class TestDryRunImport:
    def test_dry_run_creates_nothing(self, real_db):
        rows = [_row(i) for i in range(1, 6)]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1", dry_run=True)
        assert result["dry_run"] is True
        assert result["would_create"] == 5
        assert result["created"] == []
        assert real_db.query(Student).count() == 0
        assert real_db.query(AuditLog).count() == 0

    def test_dry_run_reports_errors_but_imports_nothing(self, real_db):
        student_service.bulk_create_students(real_db, [_row(1)], id_school_id="sch-1")
        rows = [_row(2), {"first_name": "Bad", "last_name": "Row", "gender": "male", "grade_id": "nope"}]
        result = student_service.bulk_create_students(real_db, rows, id_school_id="sch-1", dry_run=True)
        assert result["would_create"] == 1
        assert len(result["errors"]) == 1
        assert "grade_id" in result["errors"][0]
        assert real_db.query(Student).count() == 1  # only the earlier real import


class TestExcelCellParsing:
    def test_float_phone_artifact_removed(self):
        assert _cell_to_str(251911000000.0) == "251911000000"
        assert _cell_to_str(251911000000) == "251911000000"
        assert _cell_to_str(1.5) == "1.5"

    def test_datetime_cell_to_iso_date(self):
        assert _cell_to_str(datetime(2012, 5, 15)) == "2012-05-15"
        assert _cell_to_str(datetime(2012, 5, 15, 14, 30)) == "2012-05-15T14:30:00"

    def test_cr_and_whitespace_stripped(self):
        assert _cell_to_str("  male\r") == "male"
        assert _cell_to_str(None) is None
        assert _cell_to_str("   ") is None

    def test_csv_with_windows_endings_and_bom(self):
        text = "\ufefffirst_name,last_name,gender,date_of_birth\r\nAbebe,Kebede,male,2012-05-15\r\nSara,Girma,female,2013-01-20\r\n"
        rows = _parse_csv_text(text)
        assert len(rows) == 2
        assert rows[0]["first_name"] == "Abebe"
        assert rows[1]["gender"] == "female"

    def test_csv_semicolon_delimiter(self):
        text = "first_name;last_name;gender\nAbebe;Kebede;male\n"
        rows = _parse_csv_text(text)
        assert rows[0]["last_name"] == "Kebede"
