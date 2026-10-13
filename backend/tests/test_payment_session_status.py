"""Tests for GET /parent-payments/session/{session_id}.

Regression context: the gateway return pages (/parent/payment/success and
/parent/payment/failed) poll this endpoint with ?session=<id>, but no such
route existed on the backend — both pages 404'd on every real payment. These
tests pin the ownership scope, the not-found path, and the joined payload
(student name, invoice number, receipt) the pages render.
"""
from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints.parent_payments import get_payment_session_status


def _user():
    user = MagicMock()
    user.id = "user-1"
    user.school_id = "school-1"
    return user


def _parent():
    parent = MagicMock()
    parent.id = "parent-1"
    return parent


def _session(**over):
    session = MagicMock()
    session.session_id = "SESS-1"
    session.status = "pending"
    session.amount = Decimal("150.00")
    session.currency = "ETB"
    session.payment_method = "chapa"
    session.gateway = "chapa"
    session.gateway_reference = None
    session.student_id = "student-1"
    session.invoice_id = None
    session.webhook_last_error = None
    session.expires_at = datetime(2026, 7, 15, 12, 0, tzinfo=UTC)
    session.created_at = datetime(2026, 7, 15, 11, 0, tzinfo=UTC)
    for k, v in over.items():
        setattr(session, k, v)
    return session


def _call(db, user=None):
    with patch("app.services.parent_service.get_parent_for_user", return_value=_parent()):
        return get_payment_session_status(
            session_id="SESS-1", db=db, current_user=user or _user(),
        )


class TestPaymentSessionStatus:
    def test_unlinked_user_gets_400_not_500(self):
        db = MagicMock()
        with patch("app.services.parent_service.get_parent_for_user", return_value=None):
            with pytest.raises(HTTPException) as exc:
                get_payment_session_status(session_id="SESS-1", db=db, current_user=_user())
        assert exc.value.status_code == 400

    def test_unknown_session_gets_404(self):
        db = MagicMock()
        db.query.return_value.filter.return_value.first.side_effect = [None]
        with pytest.raises(HTTPException) as exc:
            _call(db)
        assert exc.value.status_code == 404

    def test_scoped_to_owning_parent_and_school(self):
        """The session lookup must filter by parent_id — otherwise any parent
        could read another family's payment."""
        db = MagicMock()
        db.query.return_value.filter.return_value.first.side_effect = [None]
        with pytest.raises(HTTPException):
            _call(db)
        # str() on each SQLAlchemy expression renders the real SQL (the repr of
        # the call tuple would just say "BinaryExpression object at 0x...").
        filters = " ".join(
            str(arg) for arg in db.query.return_value.filter.call_args.args
        )
        assert "parent_id" in filters
        assert "school_id" in filters

    def test_pending_session_without_payment_returns_nulls(self):
        db = MagicMock()
        session = _session()
        student = MagicMock(first_name="Alice", middle_name=None, last_name="Smith")
        db.query.return_value.filter.return_value.first.side_effect = [session, student]
        result = _call(db)
        assert result["session_id"] == "SESS-1"
        assert result["status"] == "pending"
        assert result["student_name"] == "Alice Smith"
        assert result["receipt_id"] is None
        assert result["receipt_number"] is None
        assert result["amount"] == 150.0  # a float — the page calls .toLocaleString()

    def test_completed_session_includes_receipt(self):
        db = MagicMock()
        session = _session(status="completed", gateway_reference="CHAPA-REF-1", invoice_id="inv-1")
        student = MagicMock(first_name="Alice", middle_name="B", last_name="Smith")
        invoice = MagicMock(invoice_number="INV-2026-0007")
        payment = MagicMock(id="pay-1")
        receipt = MagicMock(id="rcpt-1", receipt_number="RCP-0001")
        db.query.return_value.filter.return_value.first.side_effect = [
            session, student, invoice, payment, receipt,
        ]
        result = _call(db)
        assert result["status"] == "completed"
        assert result["invoice_number"] == "INV-2026-0007"
        assert result["receipt_id"] == "rcpt-1"
        assert result["receipt_number"] == "RCP-0001"
        # full name joins only the parts that exist
        assert result["student_name"] == "Alice B Smith"

    def test_failed_session_surfaces_an_error_message(self):
        session = _session(status="failed", webhook_last_error=None)
        db = MagicMock()
        db.query.return_value.filter.return_value.first.side_effect = [session, None]
        result = _call(db)
        assert result["error_message"]  # page renders this in the red alert box

    def test_webhook_error_is_preferred_over_the_generic_one(self):
        session = _session(status="failed", webhook_last_error="Insufficient funds")
        db = MagicMock()
        db.query.return_value.filter.return_value.first.side_effect = [session, None]
        assert _call(db)["error_message"] == "Insufficient funds"
