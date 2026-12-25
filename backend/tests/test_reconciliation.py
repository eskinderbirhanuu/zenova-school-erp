"""Tests for the fee reconciliation view (GET /finance/reconciliation)."""
import os
import uuid as uuid_mod
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SECRET_KEY", "test-secret-key-reconciliation")

from app.database import Base
from app.models.school import School
from app.models.student import Student
from app.models.account import Account
from app.models.journal import JournalEntry, JournalLine
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.schemas.finance import PaymentCreate
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.api.v1.endpoints import finance as finance_router_module
from app.database import get_db
from app.api.v1.deps import get_current_user
from app.services import finance_service


@pytest.fixture()
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(School(id="sch-1", name="Zenova", code="ZV1"))
    st = Student(
        id=str(uuid_mod.uuid4()), student_id="STU-2026-00001",
        first_name="Rec", last_name="On", gender="male",
        date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
        school_id="sch-1", status="active",
    )
    session.add(st)
    session.commit()
    yield session, st
    session.close()


def _invoice(db, total, paid, status):
    inv = Invoice(
        invoice_number=f"INV-{uuid_mod.uuid4().hex[:8]}", student_id="unused",
        academic_year_id="ay-1", issue_date=date(2026, 9, 1),
        due_date=date(2027, 1, 1), total_amount=total, paid_amount=paid,
        status=status, school_id="sch-1", created_by="usr-1",
    )
    db.add(inv)
    db.commit()
    return inv


class TestReconciliation:
    def test_clean_books_are_reconciled(self, db):
        session, st = db
        inv = _invoice(session, "100.00", "0.00", "pending")
        inv.student_id = st.id
        session.commit()
        data = PaymentCreate(invoice_id=inv.id, amount="100.00", payment_method="cash", payment_date=date.today())
        finance_service.record_payment(session, "sch-1", data, "usr-1")
        result = finance_service.get_reconciliation(session, "sch-1")
        assert result["is_reconciled"] is True, result["issues"]
        assert result["billed"] == 100.0
        assert result["allocated"] == 100.0
        assert result["collected_with_invoice"] == 100.0
        assert result["journal"]["balanced"] is True
        assert result["issues"] == []

    def test_payment_without_journal_line_is_flagged(self, db):
        session, st = db
        inv = _invoice(session, "100.00", "0.00", "pending")
        inv.student_id = st.id
        session.commit()
        # record the payment then corrupt the journal (delete its lines)
        p = finance_service.record_payment(session, "sch-1", PaymentCreate(
            invoice_id=inv.id, amount="100.00", payment_method="cash", payment_date=date.today()), "usr-1")
        from app.models.journal import JournalLine
        session.query(JournalLine).filter(JournalLine.journal_entry_id == p.journal_entry_id).delete()
        session.commit()
        result = finance_service.get_reconciliation(session, "sch-1")
        codes = [i["code"] for i in result["issues"]]
        assert "journal_payment_mismatch" in codes
        assert result["is_reconciled"] is False

    def test_unallocated_balance_reported(self, db):
        session, st = db
        _invoice(session, "500.00", "0.00", "pending")
        result = finance_service.get_reconciliation(session, "sch-1")
        assert result["unallocated"] == 500.0
        assert result["invoice_status_counts"]["pending"] == 1


class TestReconciliationRoute:
    """HTTP-level contract: the frontend calls /finance/reconciliation — the route
    must exist at exactly that path (a regression here silently 404s the UI page)."""

    def test_route_is_at_finance_prefix(self):
        from app.api.v1 import router as main_router
        paths = [getattr(r, "path", "") for r in main_router.router.routes]
        assert "/api/v1/finance/reconciliation" in paths, paths
        assert "/api/v1/reconciliation" not in paths


class TestRecoveryCodesRoute:
    """GET /auth/recovery/codes must exist (the recovery-codes page lists masked codes)."""

    def test_route_registered(self):
        from app.api.v1 import router as main_router
        paths = [getattr(r, "path", "") for r in main_router.router.routes]
        assert "/api/v1/auth/recovery/codes" in paths
