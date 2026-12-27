"""F-03 gaps (a) atomic import, (b) duplicates not counted, (c) invoice/student match.

Real SQLite database, not mocks: the bug was in the commit boundary and in the
cross-row state, which mocks cannot show.
"""
import os
import uuid as uuid_mod
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SECRET_KEY", "test-secret-key-for-excel-import-tests")

from app.database import Base
from app.core.exceptions import BadRequestException
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.school import School
from app.models.student import Student
from app.services import finance_service

USER = "user-import-1"


@pytest.fixture()
def db(tmp_path):
    # File-backed so the rollback semantics match production (no in-memory shortcut).
    engine = create_engine(f"sqlite:///{tmp_path / 'import.db'}")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add_all([
        School(id="sch-1", name="Zenova", code="ZV1"),
        School(id="sch-2", name="Other", code="ZV2"),
    ])
    session.commit()
    yield session
    session.close()
    engine.dispose()


def _student(db, n, school_id="sch-1"):
    st = Student(
        id=f"stu-{n}", student_id=f"STU-IMP-{n:05d}", first_name=f"Imp{n}", last_name="Test",
        gender="male", date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
        school_id=school_id, status="active",
    )
    db.add(st)
    db.commit()
    return st


def _invoice(db, inv_id, student_id, total, school_id="sch-1"):
    inv = Invoice(
        id=inv_id, invoice_number=f"INV-{inv_id}", student_id=student_id,
        academic_year_id="ay-1", issue_date=date(2026, 9, 1), due_date=date(2026, 10, 1),
        total_amount=Decimal(str(total)), paid_amount=Decimal("0"), status="issued",
        school_id=school_id, created_by=USER,
    )
    db.add(inv)
    db.commit()
    return inv


def _row(ref, amount="100.00", invoice_id=None, student_id=None, date_str="2026-12-20"):
    return {
        "reference": ref, "amount": amount, "payment_date": date_str,
        "payment_method": "bank", "invoice_id": invoice_id, "student_id": student_id,
    }


def _count(db):
    return db.query(Payment).count()


class TestAtomicImport:
    def test_failure_on_later_row_leaves_no_rows(self, db):
        _student(db, 1)
        _student(db, 2)
        _invoice(db, "inv-b", "stu-2", 500)
        rows = [
            _row("BANK-A1", student_id="stu-1"),  # valid, would be written first
            _row("BANK-A2", invoice_id="inv-b", student_id="stu-1"),  # invoice belongs to stu-2
        ]
        with pytest.raises(BadRequestException):
            finance_service.import_excel_payments(db, "sch-1", rows, USER)
        assert _count(db) == 0  # earlier row must NOT stay committed

    def test_period_lock_mid_file_rolls_back_everything(self, db):
        _student(db, 1)
        rows = [_row("BANK-P1", student_id="stu-1"), _row("BANK-P2", student_id="stu-1", date_str="2026-12-22")]
        from app.models.period import AccountingPeriod
        db.add(AccountingPeriod(
            id="per-1", name="Dec", start_date=date(2026, 12, 21), end_date=date(2026, 12, 31),
            is_locked=True, school_id="sch-1",
        ))
        db.commit()
        with pytest.raises(BadRequestException):
            finance_service.import_excel_payments(db, "sch-1", rows, USER)
        assert _count(db) == 0


class TestDuplicatesNotCountedAsImported:
    def test_reupload_reports_skipped_not_imported(self, db):
        _student(db, 1)
        rows = [_row("BANK-D1", student_id="stu-1"), _row("BANK-D2", student_id="stu-1")]
        first = finance_service.import_excel_payments(db, "sch-1", rows, USER)
        assert first == {"imported": 2, "skipped_duplicates": 0}
        again = finance_service.import_excel_payments(db, "sch-1", rows, USER)
        assert again == {"imported": 0, "skipped_duplicates": 2}
        assert _count(db) == 2  # no double money

    def test_same_reference_twice_in_one_file_counted_once(self, db):
        _student(db, 1)
        rows = [_row("BANK-X1", student_id="stu-1"), _row("BANK-X1", student_id="stu-1")]
        result = finance_service.import_excel_payments(db, "sch-1", rows, USER)
        assert result == {"imported": 1, "skipped_duplicates": 1}
        assert _count(db) == 1


class TestInvoiceStudentMatch:
    def test_invoice_of_another_student_rejected(self, db):
        _student(db, 1)
        _student(db, 2)
        _invoice(db, "inv-x", "stu-2", 500)
        with pytest.raises(BadRequestException, match="different student"):
            finance_service.import_excel_payments(
                db, "sch-1", [_row("BANK-M1", invoice_id="inv-x", student_id="stu-1")], USER)
        assert _count(db) == 0

    def test_invoice_of_another_school_rejected(self, db):
        _student(db, 1)
        _student(db, 9, school_id="sch-2")
        _invoice(db, "inv-other", "stu-9", 500, school_id="sch-2")
        with pytest.raises(BadRequestException, match="not found in this school"):
            finance_service.import_excel_payments(
                db, "sch-1", [_row("BANK-M2", invoice_id="inv-other")], USER)
        assert _count(db) == 0

    def test_row_without_student_takes_invoice_student(self, db):
        _student(db, 1)
        _invoice(db, "inv-1", "stu-1", 500)
        finance_service.import_excel_payments(db, "sch-1", [_row("BANK-M3", invoice_id="inv-1")], USER)
        p = db.query(Payment).one()
        assert p.student_id == "stu-1"

    def test_cumulative_invoice_balance_across_rows(self, db):
        _student(db, 1)
        _invoice(db, "inv-c", "stu-1", 100)
        rows = [
            _row("BANK-C1", amount="60.00", invoice_id="inv-c", student_id="stu-1"),
            _row("BANK-C2", amount="60.00", invoice_id="inv-c", student_id="stu-1"),
        ]
        with pytest.raises(BadRequestException, match="exceed invoice balance"):
            finance_service.import_excel_payments(db, "sch-1", rows, USER)
        assert _count(db) == 0
        assert db.query(Invoice).get("inv-c").paid_amount in (None, Decimal("0"), Decimal("0.00"))
