"""Finance flow tests — real in-memory SQLite covering payment/wallet/invoice/refund math.

Complements tests/test_finance_security.py (mock-based) with end-to-end
service behaviour against a real database.
"""
import os
import uuid as uuid_mod
from datetime import date, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ.setdefault("SECRET_KEY", "test-secret-key-for-finance-tests")

from app.database import Base
from app.models.school import School
from app.models.student import Student
from app.models.account import Account
from app.models.journal import JournalEntry, JournalLine
from app.models.invoice import Invoice, InvoiceLine
from app.models.payment import Payment
from app.models.payment_session import PaymentSession
from app.models.wallet import Wallet, WalletTransaction
from app.models.refund import Refund
from app.core.exceptions import BadRequestException, NotFoundException
from app.schemas.finance import (
    PaymentCreate,
    WalletTransactionCreate,
    InvoiceCreate,
)

from app.services import finance_service
from app.services import parent_payment_service
from app.services.parent_payment_service import PaymentError


@pytest.fixture()
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(School(id="sch-1", name="Zenova", code="ZV1"))
    session.commit()
    yield session
    session.close()


def _student(db, n=1, school_id="sch-1"):
    st = Student(
        id=str(uuid_mod.uuid4()), student_id=f"STU-2026-{n:05d}",
        first_name=f"Fin{n}", last_name="Tester", gender="male",
        date_of_birth=date(2012, 5, 15), admission_date=date(2026, 9, 1),
        school_id=school_id, status="active",
    )
    db.add(st)
    db.commit()
    return st


def _invoice(db, student, total="100.00", status="pending", due_days_ahead=30, paid="0.00"):
    inv = Invoice(
        invoice_number=f"INV-{uuid_mod.uuid4().hex[:8]}", student_id=student.id,
        academic_year_id="ay-1", issue_date=date(2026, 9, 1),
        due_date=date.today() + timedelta(days=due_days_ahead),
        total_amount=Decimal(total), paid_amount=Decimal(paid), status=status,
        school_id="sch-1", created_by="usr-1",
    )
    db.add(inv)
    db.commit()
    return inv


def _cash_accounts(db):
    db.add(Account(account_number="1001", name="Cash on Hand", account_type="asset",
                   normal_side="debit", school_id="sch-1", is_active=True))
    db.add(Account(account_number="1201", name="Student Fees Receivable", account_type="asset",
                   normal_side="debit", school_id="sch-1", is_active=True))
    db.commit()


class TestRecordPayment:
    def test_full_payment_marks_invoice_paid(self, db):
        st = _student(db, 1)
        inv = _invoice(db, st, total="100.00")
        data = PaymentCreate(invoice_id=inv.id, student_id=st.id, amount=Decimal("100.00"),
                             payment_method="cash", payment_date=date.today())
        p = finance_service.record_payment(db, "sch-1", data, "usr-1")
        assert p.payment_number.startswith("PAY-")
        db.refresh(inv)
        assert inv.paid_amount == Decimal("100.00")
        assert inv.status == "paid"
        # journal entry: Dr Cash / Cr Receivable, balanced
        lines = db.query(JournalLine).filter(JournalLine.journal_entry_id == p.journal_entry_id).all()
        assert sum(l.debit for l in lines) == Decimal("100.00")
        assert sum(l.credit for l in lines) == Decimal("100.00")

    def test_partial_payment_marks_partial(self, db):
        st = _student(db, 2)
        inv = _invoice(db, st, total="100.00")
        data = PaymentCreate(invoice_id=inv.id, amount=Decimal("40.00"),
                             payment_method="cash", payment_date=date.today())
        finance_service.record_payment(db, "sch-1", data, "usr-1")
        db.refresh(inv)
        assert inv.paid_amount == Decimal("40.00")
        assert inv.status == "partial"

    def test_negative_payment_rejected(self, db):
        with pytest.raises(Exception):
            PaymentCreate(invoice_id=None, amount=Decimal("-5.00"),
                          payment_method="cash", payment_date=date.today())

    def test_zero_amount_rejected_by_service(self, db):
        # Schema layer already blocks zero; the service guard is defense-in-depth
        # (callers may bypass the schema), so feed it a raw object.
        st = _student(db, 3)
        data = PaymentCreate(invoice_id=None, amount=Decimal("0.01"),
                             payment_method="cash", payment_date=date.today())
        data.amount = Decimal("0.00")
        with pytest.raises(BadRequestException, match="greater than zero"):
            finance_service.record_payment(db, "sch-1", data, "usr-1")
        assert db.query(Payment).count() == 0

    def test_payment_over_balance_rejected(self, db):
        st = _student(db, 4)
        inv = _invoice(db, st, total="100.00")
        data = PaymentCreate(invoice_id=inv.id, amount=Decimal("150.00"),
                             payment_method="cash", payment_date=date.today())
        with pytest.raises(BadRequestException, match="exceed"):
            finance_service.record_payment(db, "sch-1", data, "usr-1")
        db.refresh(inv)
        assert inv.paid_amount == Decimal("0.00")

    def test_payment_to_missing_invoice_raises_404(self, db):
        data = PaymentCreate(invoice_id="no-such-invoice", amount=Decimal("10.00"),
                             payment_method="cash", payment_date=date.today())
        with pytest.raises(NotFoundException, match="Invoice not found"):
            finance_service.record_payment(db, "sch-1", data, "usr-1")
        # no payment row persisted
        assert db.query(Payment).count() == 0

    def test_idempotency_key_returns_existing(self, db):
        st = _student(db, 5)
        inv = _invoice(db, st, total="100.00")
        data = PaymentCreate(invoice_id=inv.id, amount=Decimal("30.00"),
                             payment_method="cash", payment_date=date.today(),
                             idempotency_key="idem-1")
        p1 = finance_service.record_payment(db, "sch-1", data, "usr-1")
        p2 = finance_service.record_payment(db, "sch-1", data, "usr-1")
        assert p1.id == p2.id
        db.refresh(inv)
        assert inv.paid_amount == Decimal("30.00")


class TestWallet:
    def test_get_wallet_creates_with_school_id(self, db):
        st = _student(db, 6)
        w = finance_service.get_wallet(db, st.id, "sch-1")
        assert w.school_id == "sch-1"  # NOT NULL column — used to crash with IntegrityError
        assert db.query(Wallet).filter(Wallet.school_id == "sch-1").count() == 1

    def test_top_up_updates_balance_and_books_entry(self, db):
        st = _student(db, 7)
        data = WalletTransactionCreate(transaction_type="top_up", amount=Decimal("200.00"))
        wt = finance_service.wallet_transaction(db, st.id, "sch-1", data, "usr-1")
        assert wt.balance_after == Decimal("200.00")
        assert wt.balance_before == Decimal("0.00")
        assert wt.journal_entry_id is not None

    def test_negative_amount_rejected(self, db):
        st = _student(db, 8)
        with pytest.raises(Exception):
            WalletTransactionCreate(transaction_type="top_up", amount=Decimal("-1.00"))

    def test_unknown_transaction_type_rejected(self, db):
        st = _student(db, 9)
        with pytest.raises(Exception):
            WalletTransactionCreate(transaction_type="steal", amount=Decimal("5.00"))

    def test_insufficient_balance_rejected(self, db):
        st = _student(db, 10)
        data = WalletTransactionCreate(transaction_type="withdrawal", amount=Decimal("50.00"))
        with pytest.raises(BadRequestException, match="Insufficient"):
            finance_service.wallet_transaction(db, st.id, "sch-1", data, "usr-1")

    def test_withdrawal_cannot_overspend(self, db):
        st = _student(db, 11)
        finance_service.wallet_transaction(db, st.id, "sch-1",
            WalletTransactionCreate(transaction_type="top_up", amount=Decimal("50.00")), "usr-1")
        finance_service.wallet_transaction(db, st.id, "sch-1",
            WalletTransactionCreate(transaction_type="withdrawal", amount=Decimal("50.00")), "usr-1")
        w = db.query(Wallet).filter(Wallet.student_id == st.id).first()
        assert w.balance == Decimal("0.00")
        # a second withdrawal must fail, not go negative
        with pytest.raises(BadRequestException, match="Insufficient"):
            finance_service.wallet_transaction(db, st.id, "sch-1",
                WalletTransactionCreate(transaction_type="withdrawal", amount=Decimal("1.00")), "usr-1")


class TestCreateInvoice:
    def test_creates_invoice_with_lines(self, db):
        st = _student(db, 12)
        data = InvoiceCreate(
            student_id=st.id, academic_year_id="ay-1",
            due_date=date.today() + timedelta(days=30),
            lines=[{"description": "Tuition", "amount": "500.00"},
                   {"description": "Lab", "amount": "100.00"}],
        )
        inv = finance_service.create_invoice(db, "sch-1", data, "usr-1")
        assert inv.total_amount == Decimal("600.00")
        assert inv.invoice_number.startswith("INV-")
        assert db.query(InvoiceLine).filter(InvoiceLine.invoice_id == inv.id).count() == 2

    def test_unknown_student_rejected_before_commit(self, db):
        data = InvoiceCreate(
            student_id="ghost-student", academic_year_id="ay-1",
            due_date=date.today() + timedelta(days=30),
            lines=[{"description": "Tuition", "amount": "500.00"}],
        )
        with pytest.raises(NotFoundException, match="Student not found"):
            finance_service.create_invoice(db, "sch-1", data, "usr-1")
        # previously: invoice committed first, then 404 → dangling row. Must be zero now.
        assert db.query(Invoice).count() == 0

    def test_empty_lines_rejected(self, db):
        """An invoice needs at least one line — the API schema refuses it first."""
        from pydantic import ValidationError

        st = _student(db, 13)
        with pytest.raises(ValidationError):
            InvoiceCreate(student_id=st.id, academic_year_id="ay-1",
                          due_date=date.today(), lines=[])

    def test_negative_line_amount_rejected(self, db):
        """A negative line amount is refused at the schema boundary."""
        from pydantic import ValidationError

        st = _student(db, 14)
        with pytest.raises(ValidationError):
            InvoiceCreate(student_id=st.id, academic_year_id="ay-1",
                          due_date=date.today(),
                          lines=[{"description": "x", "amount": "-50"}])


class TestInvoiceAging:
    def test_includes_overdue_status(self, db):
        st = _student(db, 15)
        _invoice(db, st, total="100.00", status="overdue", due_days_ahead=-45)
        result = finance_service.get_invoice_aging(db, "sch-1")
        # overdue 45 days → bucket 31_60 (previously 'overdue' status was invisible)
        assert result["buckets"]["31_60"] == 1
        assert result["total_overdue"] == 100.0

    def test_current_invoice_not_overdue(self, db):
        st = _student(db, 16)
        _invoice(db, st, total="80.00", status="pending", due_days_ahead=10)
        result = finance_service.get_invoice_aging(db, "sch-1")
        assert result["buckets"]["current"] == 1
        assert result["total_overdue"] == 0.0


class TestChapaFlow:
    def _session(self, db, student, invoice=None, amount="100.00"):
        sess = PaymentSession(
            session_id=f"ZPS-{uuid_mod.uuid4().hex[:10]}",
            invoice_id=invoice.id if invoice else None,
            student_id=student.id, parent_id="par-1", school_id="sch-1",
            amount=Decimal(amount), currency="ETB", payment_method="chapa",
            gateway="chapa", status="pending",
            expires_at=__import__("datetime").datetime.now(__import__("datetime").timezone.utc)
            + timedelta(hours=24),
        )
        db.add(sess)
        db.commit()
        return sess

    def test_successful_callback_records_payment_with_journal(self, db):
        st = _student(db, 17)
        inv = _invoice(db, st, total="100.00")
        _cash_accounts(db)
        sess = self._session(db, st, inv)
        payment = parent_payment_service.process_chapa_payment(db, sess.session_id,
            {"tx_ref": sess.session_id, "status": "success", "reference": "chapa-ref-1"})
        assert payment.amount == Decimal("100.00")
        assert payment.journal_entry_id is not None  # JE must exist and be linked
        lines = db.query(JournalLine).filter(JournalLine.journal_entry_id == payment.journal_entry_id).all()
        assert sum(l.debit for l in lines) == Decimal("100.00")
        assert sum(l.credit for l in lines) == Decimal("100.00")
        db.refresh(inv)
        assert inv.paid_amount == Decimal("100.00")
        assert inv.status == "paid"
        db.refresh(sess)
        assert sess.status == "completed"

    def test_failed_callback_never_records_payment(self, db):
        st = _student(db, 18)
        sess = self._session(db, st)
        with pytest.raises(PaymentError, match="failed"):
            parent_payment_service.process_chapa_payment(db, sess.session_id,
                {"tx_ref": sess.session_id, "status": "failed", "reference": "chapa-ref-2"})
        assert db.query(Payment).count() == 0
        db.refresh(sess)
        assert sess.status == "failed"

    def test_je_created_even_without_pre_existing_accounts(self, db):
        st = _student(db, 19)
        sess = self._session(db, st)
        payment = parent_payment_service.process_chapa_payment(db, sess.session_id,
            {"tx_ref": sess.session_id, "status": "completed", "reference": "chapa-ref-3"})
        assert payment.journal_entry_id is not None
        # default accounts auto-created
        names = {a.name for a in db.query(Account).filter(Account.school_id == "sch-1").all()}
        assert "Cash on Hand" in names and "Student Fees Receivable" in names


class TestRefunds:
    def _payment(self, db, student, amount="100.00"):
        p = Payment(
            payment_number=f"PAY-{uuid_mod.uuid4().hex[:8]}",
            invoice_id=None, student_id=student.id, parent_id="par-1",
            amount=Decimal(amount), payment_method="chapa",
            payment_date=date.today(), school_id="sch-1", received_by="usr-1",
        )
        db.add(p)
        db.commit()
        return p

    def test_refund_above_payment_rejected(self, db):
        st = _student(db, 20)
        p = self._payment(db, st, amount="100.00")
        with pytest.raises(PaymentError, match="exceeds payment amount"):
            parent_payment_service.request_refund(db, p.id, Decimal("150.00"), "oops", "usr-1", "sch-1")

    def test_refund_zero_or_negative_rejected(self, db):
        st = _student(db, 21)
        p = self._payment(db, st)
        with pytest.raises(PaymentError, match="greater than zero"):
            parent_payment_service.request_refund(db, p.id, Decimal("0.00"), "oops", "usr-1", "sch-1")

    def test_full_refund_flow_books_reversal_and_updates_invoice(self, db):
        st = _student(db, 22)
        inv = _invoice(db, st, total="100.00", paid="100.00", status="paid")
        _cash_accounts(db)
        p = self._payment(db, st, amount="100.00")
        p.invoice_id = inv.id
        db.commit()
        refund = parent_payment_service.request_refund(db, p.id, Decimal("40.00"), "wrong class", "usr-1", "sch-1")
        assert refund.status == "pending"
        approved = parent_payment_service.approve_refund(db, refund.id, "usr-2", "sch-1")
        assert approved.status == "approved"
        processed = parent_payment_service.process_refund(db, refund.id, "usr-2", "sch-1")
        assert processed.status == "processed"
        db.refresh(inv)
        assert inv.paid_amount == Decimal("60.00")
        assert inv.status == "partial"
        # reversal journal entry: Dr Receivable / Cr Cash
        entries = db.query(JournalEntry).filter(
            JournalEntry.description.like(f"Refund {refund.refund_number}%")).all()
        assert len(entries) == 1
        lines = db.query(JournalLine).filter(JournalLine.journal_entry_id == entries[0].id).all()
        assert sum(l.debit for l in lines) == Decimal("40.00")
        assert sum(l.credit for l in lines) == Decimal("40.00")

    def test_refund_cannot_drive_invoice_negative(self, db):
        st = _student(db, 23)
        inv = _invoice(db, st, total="50.00", paid="50.00", status="paid")
        p = self._payment(db, st, amount="100.00")
        p.invoice_id = inv.id
        db.commit()
        refund = parent_payment_service.request_refund(db, p.id, Decimal("100.00"), "full", "usr-1", "sch-1")
        parent_payment_service.approve_refund(db, refund.id, "usr-2", "sch-1")
        parent_payment_service.process_refund(db, refund.id, "usr-2", "sch-1")
        db.refresh(inv)
        assert inv.paid_amount == Decimal("0.00")  # floored, never negative


class TestRefundControls:
    """R-1 cumulative refund cap, R-2 process_refund is single-shot, endpoint 400 not 500."""

    def _payment(self, db, student, amount="100.00"):
        p = Payment(
            payment_number=f"PAY-{uuid_mod.uuid4().hex[:8]}",
            invoice_id=None, student_id=student.id, parent_id="par-1",
            amount=Decimal(amount), payment_method="chapa",
            payment_date=date.today(), school_id="sch-1", received_by="usr-1",
        )
        db.add(p)
        db.commit()
        return p

    def _full_refund(self, db, p, amount):
        r = parent_payment_service.request_refund(db, p.id, Decimal(amount), "r", "usr-1", "sch-1")
        parent_payment_service.approve_refund(db, r.id, "usr-2", "sch-1")
        return parent_payment_service.process_refund(db, r.id, "usr-2", "sch-1")

    def test_processed_refund_cannot_be_repeated_past_payment_amount(self, db):
        st = _student(db, 40)
        p = self._payment(db, st, amount="100.00")
        self._full_refund(db, p, "100.00")
        with pytest.raises(PaymentError, match="would exceed payment amount"):
            parent_payment_service.request_refund(db, p.id, Decimal("1.00"), "again", "usr-1", "sch-1")

    def test_partial_refunds_are_capped_by_running_total(self, db):
        st = _student(db, 41)
        p = self._payment(db, st, amount="100.00")
        self._full_refund(db, p, "60.00")
        with pytest.raises(PaymentError, match="would exceed payment amount"):
            parent_payment_service.request_refund(db, p.id, Decimal("50.00"), "x", "usr-1", "sch-1")
        ok = parent_payment_service.request_refund(db, p.id, Decimal("40.00"), "y", "usr-1", "sch-1")
        assert ok.status == "pending"

    def test_process_only_once(self, db):
        st = _student(db, 42)
        inv = _invoice(db, st, total="100.00", paid="100.00", status="paid")
        _cash_accounts(db)
        p = self._payment(db, st, amount="100.00")
        p.invoice_id = inv.id
        db.commit()
        r = parent_payment_service.request_refund(db, p.id, Decimal("30.00"), "x", "usr-1", "sch-1")
        parent_payment_service.approve_refund(db, r.id, "usr-2", "sch-1")
        parent_payment_service.process_refund(db, r.id, "usr-2", "sch-1")
        with pytest.raises(PaymentError, match="must be approved"):
            parent_payment_service.process_refund(db, r.id, "usr-2", "sch-1")
        db.refresh(inv)
        assert inv.paid_amount == Decimal("70.00")  # reduced once, not twice


class TestRefundTenantScope:
    """A-22: a refund request is scoped to the caller's school."""

    def test_request_refund_for_other_school_payment_not_found(self, db):
        st = _student(db, 50)
        p = Payment(
            payment_number=f"PAY-{uuid_mod.uuid4().hex[:8]}", invoice_id=None,
            student_id=st.id, parent_id="par-1", amount=Decimal("100.00"),
            payment_method="chapa", payment_date=date.today(), school_id="sch-1",
            received_by="usr-1",
        )
        db.add(p)
        db.commit()
        with pytest.raises(PaymentError, match="Payment not found"):
            parent_payment_service.request_refund(db, p.id, Decimal("10.00"), "x", "usr-1", "sch-2")

    def test_endpoint_passes_caller_school_to_service(self, monkeypatch):
        from unittest.mock import MagicMock
        from app.api.v1.endpoints import parent_payments as ep
        from app.services import parent_service
        db = MagicMock()
        payment = MagicMock(student_id="stu-1")
        db.query.return_value.filter.return_value.first.side_effect = [payment, MagicMock()]
        monkeypatch.setattr(parent_service, "get_parent_for_user", lambda *a, **k: MagicMock(id="par-1"))
        captured = {}

        def fake_request_refund(**kwargs):
            captured.update(kwargs)
            return MagicMock(id="rf-1", refund_number="RFD-1", status="pending", amount=Decimal("10"))

        monkeypatch.setattr(ep, "request_refund", fake_request_refund)
        user = MagicMock(id="usr-1", school_id="sch-1")
        ep.request_refund_endpoint(ep.RefundRequestInput(payment_id="pay-1", amount=Decimal("10"), reason="x"),
                                   db=db, current_user=user)
        assert captured["school_id"] == "sch-1"


class TestRefundJournalAccounts:
    """A-25: the refund reverses the payment's own accounts and never posts silently nothing."""

    def _payment(self, db, student, amount="100.00"):
        p = Payment(
            payment_number=f"PAY-{uuid_mod.uuid4().hex[:8]}", invoice_id=None,
            student_id=student.id, parent_id="par-1", amount=Decimal(amount),
            payment_method="chapa", payment_date=date.today(), school_id="sch-1",
            received_by="usr-1",
        )
        db.add(p)
        db.commit()
        return p

    def test_missing_accounts_are_created_and_refund_still_posts(self, db):
        st = _student(db, 60)
        p = self._payment(db, st)
        r = parent_payment_service.request_refund(db, p.id, Decimal("25.00"), "x", "usr-1", "sch-1")
        parent_payment_service.approve_refund(db, r.id, "usr-2", "sch-1")
        parent_payment_service.process_refund(db, r.id, "usr-2", "sch-1")
        names = {a.name for a in db.query(Account).filter(Account.school_id == "sch-1").all()}
        assert {"Cash on Hand", "Student Fees Receivable"} <= names
        entries = db.query(JournalEntry).filter(
            JournalEntry.description.like(f"Refund {r.refund_number}%")).all()
        assert len(entries) == 1

    def test_does_not_post_to_unrelated_cash_account(self, db):
        st = _student(db, 61)
        db.add(Account(account_number="1099", name="Petty Cash", account_type="asset",
                       normal_side="debit", school_id="sch-1", is_active=True))
        _cash_accounts(db)  # the real "Cash on Hand" and "Student Fees Receivable"
        db.commit()
        p = self._payment(db, st)
        r = parent_payment_service.request_refund(db, p.id, Decimal("25.00"), "x", "usr-1", "sch-1")
        parent_payment_service.approve_refund(db, r.id, "usr-2", "sch-1")
        parent_payment_service.process_refund(db, r.id, "usr-2", "sch-1")
        entry = db.query(JournalEntry).filter(
            JournalEntry.description.like(f"Refund {r.refund_number}%")).one()
        cash = db.query(Account).filter(Account.name == "Cash on Hand", Account.school_id == "sch-1").one()
        petty = db.query(Account).filter(Account.name == "Petty Cash").one()
        lines = db.query(JournalLine).filter(JournalLine.journal_entry_id == entry.id).all()
        assert any(l.account_id == cash.id and l.credit == Decimal("25.00") for l in lines)
        assert not any(l.account_id == petty.id for l in lines)
