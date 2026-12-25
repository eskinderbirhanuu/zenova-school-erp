"""B13 regression: payments Excel export must not read a nonexistent column.

QA bug: GET /api/v1/payments/export-excel returned 500 INT_001 with
`AttributeError: 'Payment' object has no attribute 'status'` — the Payment model
has no status column, only journal_entry_id. The export now derives the state from
the ledger link ("posted" when a journal entry exists, "recorded" otherwise).
"""

from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.api.v1.endpoints import finance as finance_endpoints


def _payment(journal_entry_id=None):
    return SimpleNamespace(
        payment_number="PAY-2026-00001",
        invoice_id="inv-1",
        student_id="stu-1",
        amount=Decimal("750.00"),
        payment_method="cash",
        reference=None,
        payment_date=date(2026, 10, 11),
        journal_entry_id=journal_entry_id,
    )


def _export(payment):
    with patch.object(finance_endpoints.finance_service, "get_payments", return_value=[payment]):
        return finance_endpoints.export_payments_excel(
            invoice_id=None,
            student_id=None,
            db=MagicMock(),
            current_user=SimpleNamespace(school_id="school-1"),
        )


def test_export_without_journal_entry_does_not_raise():
    response = _export(_payment(journal_entry_id=None))
    assert response.status_code == 200
    assert "spreadsheet" in response.media_type


def test_export_with_journal_entry_does_not_raise():
    response = _export(_payment(journal_entry_id="je-1"))
    assert response.status_code == 200


def test_export_with_no_payments_is_still_a_workbook():
    with patch.object(finance_endpoints.finance_service, "get_payments", return_value=[]):
        response = finance_endpoints.export_payments_excel(
            invoice_id=None,
            student_id=None,
            db=MagicMock(),
            current_user=SimpleNamespace(school_id="school-1"),
        )
    assert response.status_code == 200
