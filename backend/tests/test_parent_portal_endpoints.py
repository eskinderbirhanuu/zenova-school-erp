"""Tests for parent portal/payments endpoints — resolves parent via Parent.user_id."""
from datetime import UTC, date, datetime
from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints.parent_payments import (
    parent_payment_dashboard,
)
from app.api.v1.endpoints.parent_portal import (
    get_linked_student_ids,
    parent_make_payment,
    parent_portal_dashboard,
)
from app.schemas.finance import PaymentCreate
from app.services.parent_service import get_parent_for_user


class TestGetParentForUser:
    def test_resolves_via_user_id(self):
        db = MagicMock()
        parent = MagicMock()
        parent.id = "parent-1"
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = parent
        result = get_parent_for_user(db, "user-1", "school-1")
        assert result is parent

    def test_scopes_by_school(self):
        db = MagicMock()
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = None
        result = get_parent_for_user(db, "user-1", "school-1")
        assert result is None


class TestParentPortalDashboard:
    def test_unlinked_user_gets_400_not_500(self):
        """Regression: User model has no parent_id; must resolve via Parent.user_id."""
        db = MagicMock()
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = None
        user = MagicMock()
        user.id = "user-1"
        user.school_id = "school-1"
        with pytest.raises(HTTPException) as exc:
            parent_portal_dashboard(db=db, current_user=user)
        assert exc.value.status_code == 400

    def test_linked_user_returns_dashboard(self):
        db = MagicMock()
        parent = MagicMock()
        parent.id = "parent-1"
        parent.full_name = "Parent User"
        parent.phone_1 = "+251900000000"
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = parent
        link = MagicMock()
        link.student_id = "student-1"
        db.query.return_value.filter.return_value.all.return_value = [link]
        student = MagicMock()
        student.id = "student-1"
        student.first_name = "Alice"
        student.middle_name = None
        student.last_name = "Smith"
        student.student_id = "STU-1"
        student.class_id = None
        student.photo_url = None
        db.query.return_value.filter.return_value.all.side_effect = [
            [link],          # links
            [student],       # students
            [],              # classes
        ]
        user = MagicMock()
        user.id = "user-1"
        user.school_id = "school-1"
        with patch("app.api.v1.endpoints.parent_portal._build_attendance_summary", return_value={}), \
             patch("app.api.v1.endpoints.parent_portal._build_grades", return_value={}), \
             patch("app.api.v1.endpoints.parent_portal._build_fees", return_value={}):
            result = parent_portal_dashboard(db=db, current_user=user)
        assert result["parent"]["full_name"] == "Parent User"
        assert len(result["children"]) == 1
        assert result["children"][0]["full_name"].replace("  ", " ") == "Alice Smith"
        # "name" feeds the dashboard child-selector buttons (unlabeled if missing)
        assert result["children"][0]["name"] == "Alice Smith"


class TestGetLinkedStudentIds:
    def test_unlinked_user_raises_400(self):
        db = MagicMock()
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = None
        user = MagicMock()
        user.id = "user-1"
        user.school_id = "school-1"
        with pytest.raises(HTTPException) as exc:
            get_linked_student_ids(db, user)
        assert exc.value.status_code == 400


class TestParentPaymentDashboard:
    def test_unlinked_user_gets_400_not_500(self):
        db = MagicMock()
        db.query.return_value.filter.return_value.filter.return_value.first.return_value = None
        user = MagicMock()
        user.id = "user-1"
        user.school_id = "school-1"
        with pytest.raises(HTTPException) as exc:
            parent_payment_dashboard(db=db, current_user=user)
        assert exc.value.status_code == 400


def _payment_db(invoice, receipt_lookup):
    """db double whose query() returns the invoice on Invoice lookups and the
    supplied value on Receipt lookups."""
    db = MagicMock()

    def query(model, *args, **kwargs):
        from app.models.invoice import Invoice
        from app.models.receipt import Receipt

        result = MagicMock()
        if model is Invoice:
            result.filter.return_value.first.return_value = invoice
        elif model is Receipt:
            result.filter.return_value.first.return_value = receipt_lookup
        return result

    db.query.side_effect = query
    return db


def _payment_mocks():
    invoice = MagicMock()
    invoice.id = "inv-1"
    invoice.student_id = "student-1"
    invoice.school_id = "school-1"
    invoice.status = "partial"
    invoice.total_amount = Decimal("1000")
    user = MagicMock()
    user.id = "user-1"
    user.school_id = "school-1"
    payment = MagicMock()
    payment.id = "pay-1"
    payment.payment_number = "PAY-2026-00001"
    payment.amount = Decimal("100")
    payment.payment_method = "cash"
    payment.payment_date = datetime(2026, 1, 2, 10, 0, tzinfo=UTC)
    parent = MagicMock()
    parent.id = "parent-1"
    receipt = MagicMock()
    receipt.id = "rcpt-1"
    receipt.receipt_number = "RCP-2026-00001"
    return invoice, user, payment, parent, receipt


class TestParentPaymentCreatesReceipt:
    """Gate B: paying from the parent portal must produce a Receipt row —
    GET /parent-payments/receipts reads receipts, not payments, so without it
    the parent's Receipts tab stayed empty after a successful payment."""

    def test_new_payment_creates_and_returns_a_receipt(self):
        invoice, user, payment, parent, receipt = _payment_mocks()
        db = _payment_db(invoice, None)
        data = PaymentCreate(
            invoice_id="inv-1",
            amount=Decimal("100"),
            payment_method="cash",
            payment_date=date(2026, 1, 2),
        )
        with patch("app.api.v1.endpoints.parent_portal.get_linked_student_ids", return_value=["student-1"]), \
             patch("app.services.finance_service.record_payment", return_value=payment) as record, \
             patch("app.services.parent_service.get_parent_for_user", return_value=parent), \
             patch("app.services.receipt_service.create_receipt_from_payment", return_value=receipt) as create_receipt:
            result = parent_make_payment(data=data, db=db, current_user=user)

        record.assert_called_once()
        assert data.student_id == "student-1"  # the invoice's student is stamped on the payment
        create_receipt.assert_called_once_with(db, payment, "student-1", "parent-1", "school-1", "inv-1")
        db.commit.assert_called_once()
        assert result["id"] == "pay-1"
        assert result["payment_number"] == "PAY-2026-00001"
        assert result["receipt_id"] == "rcpt-1"
        assert result["receipt_number"] == "RCP-2026-00001"

    def test_idempotent_replay_reuses_the_existing_receipt(self):
        invoice, user, payment, parent, receipt = _payment_mocks()
        existing = MagicMock()
        existing.id = "rcpt-existing"
        existing.receipt_number = "RCP-2026-00000"
        db = _payment_db(invoice, existing)
        data = PaymentCreate(
            invoice_id="inv-1",
            amount=Decimal("100"),
            payment_method="cash",
            payment_date=date(2026, 1, 2),
        )
        with patch("app.api.v1.endpoints.parent_portal.get_linked_student_ids", return_value=["student-1"]), \
             patch("app.services.finance_service.record_payment", return_value=payment), \
             patch("app.services.receipt_service.create_receipt_from_payment") as create_receipt:
            result = parent_make_payment(data=data, db=db, current_user=user)

        create_receipt.assert_not_called()
        db.commit.assert_not_called()
        assert result["receipt_id"] == "rcpt-existing"
        assert result["receipt_number"] == "RCP-2026-00000"

    def test_mismatched_student_is_rejected_before_recording(self):
        invoice, user, payment, parent, receipt = _payment_mocks()
        db = _payment_db(invoice, None)
        data = PaymentCreate(
            invoice_id="inv-1",
            student_id="someone-else",
            amount=Decimal("100"),
            payment_method="cash",
            payment_date=date(2026, 1, 2),
        )
        with patch("app.api.v1.endpoints.parent_portal.get_linked_student_ids", return_value=["student-1", "someone-else"]), \
             patch("app.services.finance_service.record_payment") as record:
            with pytest.raises(HTTPException) as exc:
                parent_make_payment(data=data, db=db, current_user=user)

        assert exc.value.status_code == 400
        record.assert_not_called()
