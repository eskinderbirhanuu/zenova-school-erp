"""ZEN-016 (task T-10) — payments must move a positive amount.

A negative `PaymentCreate.amount` used to be accepted: it was added to
``invoice.paid_amount`` (lowering the balance) and posted a matching journal
entry, i.e. a silent financial misstatement. The schema now rejects ``<= 0``
with a 422 and the service raises a 400 for callers that skip the schema.

Refunds are a separate model/lifecycle (``Refund`` rows, not negative
``Payment`` rows), so they keep working — covered by the last test here.
"""
from datetime import date
from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.endpoints.finance import router as finance_router
from app.core.auth_deps import get_current_user
from app.core.exceptions import BadRequestException
from app.database import get_db
from app.schemas.finance import PaymentCreate
from app.services.finance_service import record_payment

PAY_DATE = date(2026, 10, 27)
VALID_BODY = {
    "invoice_id": "inv-1",
    "amount": 50,
    "payment_method": "cash",
    "payment_date": PAY_DATE.isoformat(),
    "idempotency_key": "pay-key-1",
}


def _payment_data(amount="-50"):
    return PaymentCreate(
        invoice_id="inv-1",
        amount=amount,
        payment_method="cash",
        payment_date=PAY_DATE,
        idempotency_key="pay-key-1",
    )


def _invoice(paid=Decimal("0"), total=Decimal("100")):
    inv = MagicMock()
    inv.paid_amount = paid
    inv.total_amount = total
    inv.status = "pending"
    return inv


def _db_with_invoice(inv):
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None  # no locked period
    db.query.return_value.filter.return_value.with_for_update.return_value.first.return_value = inv
    return db


# ── Schema ───────────────────────────────────────────────────────────────


class TestPaymentSchemaBounds:
    @pytest.mark.parametrize("amount", ["-50", 0, "-0.01"])
    def test_non_positive_amount_is_a_validation_error(self, amount):
        with pytest.raises(ValidationError):
            _payment_data(amount=amount)

    def test_positive_amount_is_accepted(self):
        assert _payment_data(amount="50.00").amount == Decimal("50.00")


# ── Service ──────────────────────────────────────────────────────────────


class TestRecordPaymentRejectsNonPositiveAmount:
    @pytest.mark.parametrize("amount", [0, -50])
    def test_rejects_before_touching_the_database(self, amount):
        db = MagicMock()
        data = MagicMock()
        data.amount = amount
        with patch("app.services.finance_service._next_payment_number") as seq:
            with pytest.raises(BadRequestException, match="greater than zero"):
                record_payment(db, "school-1", data, "user-1")
            seq.assert_not_called()
        db.add.assert_not_called()
        db.commit.assert_not_called()

    def test_overpayment_guard_still_rejects(self):
        """The pre-existing balance guard keeps working for a valid amount."""
        db = _db_with_invoice(_invoice(paid=Decimal("90"), total=Decimal("100")))
        with patch("app.services.finance_service._next_payment_number", return_value="PAY-1"):
            with pytest.raises(BadRequestException, match="exceed invoice balance"):
                record_payment(db, "school-1", _payment_data(amount="50"), "user-1")
        db.commit.assert_not_called()

    def test_valid_payment_is_recorded_and_marks_the_invoice_paid(self):
        inv = _invoice(paid=Decimal("0"), total=Decimal("100"))
        db = _db_with_invoice(inv)
        with patch("app.services.finance_service._next_payment_number", return_value="PAY-1"), \
             patch("app.services.finance_service._check_period"), \
             patch("app.services.finance_service._create_payment_journal_entry",
                   return_value=MagicMock(id="je-1")), \
             patch("app.services.finance_service.log_audit"), \
             patch("app.services.finance_service.enqueue_sync"):
            payment = record_payment(db, "school-1", _payment_data(amount="100"), "user-1")
        assert payment.amount == Decimal("100")
        assert inv.paid_amount == Decimal("100")
        assert inv.status == "paid"
        db.commit.assert_called_once()


# ── HTTP ────────────────────────────────────────────────────────────────


@pytest.fixture
def payment_client():
    app = FastAPI()
    app.include_router(finance_router, prefix="/api/v1")

    user = MagicMock()
    user.id = "user-1"
    user.school_id = "school-1"
    user.is_superuser = True
    user.is_view_only = False
    user.role = MagicMock()
    user.role.name = "ADMIN"

    db = MagicMock()
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as client:
        yield client, db


class TestPaymentEndpointBounds:
    @pytest.mark.parametrize("amount", [-50, 0])
    def test_non_positive_amount_is_422(self, payment_client, amount):
        client, db = payment_client
        response = client.post("/api/v1/payments", json={**VALID_BODY, "amount": amount})
        assert response.status_code == 422, response.text
        db.add.assert_not_called()

    def test_non_numeric_amount_is_422(self, payment_client):
        client, db = payment_client
        response = client.post("/api/v1/payments", json={**VALID_BODY, "amount": "abc"})
        assert response.status_code == 422, response.text
        db.add.assert_not_called()


# ── Refund path ──────────────────────────────────────────────────────────


class TestRefundPathIsUnaffected:
    def test_processing_a_refund_never_uses_the_payment_endpoint(self):
        """Refunds move value through ``Refund`` rows, not negative payments."""
        from app.services.parent_payment_service import process_refund

        db = MagicMock()
        refund = MagicMock()
        refund.status = "approved"
        refund.payment_id = "pay-1"
        refund.school_id = "school-1"
        refund.amount = Decimal("50")
        refund.refund_number = "RFD-001"
        receipt = MagicMock()
        receipt.status = "active"
        invoice = MagicMock()
        invoice.paid_amount = Decimal("200")
        invoice.total_amount = Decimal("500")
        db.query.return_value.filter.return_value.first.side_effect = [
            refund,                    # Refund lookup
            MagicMock(), MagicMock(),  # cash / receivable accounts for the refund JE
            receipt,                   # Receipt lookup
            invoice,                   # Invoice lookup
            MagicMock(), MagicMock(),
        ]

        with patch("app.services.finance_service.record_payment",
                   side_effect=AssertionError("a refund must not go through record_payment")):
            result = process_refund(db, "refund-1", "user-1", "school-1")

        assert result.status == "processed"
        assert invoice.paid_amount == Decimal("150")
        assert [c for c in db.add.call_args_list if "Payment" in str(c)] == []
