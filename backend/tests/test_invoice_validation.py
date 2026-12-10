"""ZEN-015 (task T-09) — invoice inputs are validated *before* any write.

Two layers are covered:

* ``InvoiceCreate`` / ``InvoiceLineCreate`` reject a malformed body with a
  pydantic ``ValidationError``, which FastAPI turns into a 422.
* ``finance_service.create_invoice`` resolves the student inside the caller's
  school and normalises every line *before* the invoice row, its lines, the
  audit entry and the document number are produced — so a rejected request
  leaves no orphan financial data behind.
"""
from datetime import UTC, date, datetime
from decimal import Decimal
from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.endpoints.finance import router as finance_router
from app.core.auth_deps import get_current_user
from app.core.exceptions import BadRequestException, NotFoundException
from app.database import get_db
from app.models.invoice import Invoice
from app.schemas.finance import InvoiceCreate, InvoiceLineCreate
from app.services import finance_service

DUE = date(2026, 11, 27)
VALID_BODY = {
    "student_id": "stu-1",
    "academic_year_id": "ay-1",
    "due_date": DUE.isoformat(),
    "lines": [{"description": "Tuition", "amount": 500}],
}


def _invoice_data(student_id="stu-1", lines=None):
    return InvoiceCreate(
        student_id=student_id,
        academic_year_id="ay-1",
        due_date=DUE,
        lines=lines if lines is not None else [{"description": "Tuition", "amount": "500.00"}],
    )


class RawInvoiceData:
    """An internal caller that bypasses the HTTP schema.

    The service must defend itself even when a caller never went through
    ``InvoiceCreate`` (a sync replay, an importer, a future batch job), so these
    tests hand it raw values on purpose.
    """

    def __init__(self, student_id="stu-1", lines=None):
        self.student_id = student_id
        self.academic_year_id = "ay-1"
        self.due_date = DUE
        self.lines = lines if lines is not None else [{"description": "Tuition", "amount": "500.00"}]


def _db_with_student(student):
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = student
    return db


# ── Service layer: nothing is written for a rejected invoice ─────────────


class TestCreateInvoiceValidatesBeforeWrite:
    def test_unknown_student_leaves_no_row(self):
        db = _db_with_student(None)
        with patch("app.services.finance_service._next_sequence_number") as seq:
            with pytest.raises(NotFoundException, match="Student not found"):
                finance_service.create_invoice(db, "school-1", _invoice_data(), "user-1")
            seq.assert_not_called()
        db.add.assert_not_called()
        db.commit.assert_not_called()

    def test_student_lookup_is_school_scoped(self):
        """A student of another school must read as "not found", not be written."""
        db = _db_with_student(None)  # the school filter excludes the foreign row
        with pytest.raises(NotFoundException, match="Student not found"):
            finance_service.create_invoice(
                db, "school-1", _invoice_data(student_id="stu-other-school"), "user-1"
            )
        student_filter = db.query.return_value.filter.call_args.args[1]
        sql = str(student_filter.compile(compile_kwargs={"literal_binds": True}))
        assert "students.school_id = 'school-1'" in sql, sql
        db.add.assert_not_called()
        db.commit.assert_not_called()

    @pytest.mark.parametrize("lines, message", [
        ([], "at least one line"),
        ([{"description": "", "amount": 500}], "missing a description"),
        ([{"description": "   ", "amount": 500}], "missing a description"),
        ([{"description": "Tuition"}], "missing an amount"),
        ([{"description": "Tuition", "amount": "abc"}], "invalid amount"),
        ([{"description": "Tuition", "amount": 0}], "positive amount"),
        ([{"description": "Tuition", "amount": -50}], "positive amount"),
    ])
    def test_bad_lines_are_rejected_without_writing(self, lines, message):
        db = _db_with_student(MagicMock())
        with pytest.raises(BadRequestException, match=message):
            finance_service.create_invoice(
                db, "school-1", RawInvoiceData(lines=lines), "user-1"
            )
        db.add.assert_not_called()
        db.commit.assert_not_called()

    def test_typed_lines_are_accepted(self):
        db = _db_with_student(MagicMock())
        data = _invoice_data(lines=[InvoiceLineCreate(description=" Tuition ", amount="500.50")])
        with patch("app.services.finance_service._next_sequence_number", return_value="INV-1"), \
             patch("app.services.finance_service.log_audit"), \
             patch("app.services.communication_service.send_notification"):
            db.query.return_value.filter.return_value.all.return_value = []
            result = finance_service.create_invoice(db, "school-1", data, "user-1")
        assert isinstance(result, Invoice)
        assert result.total_amount == Decimal("500.50")
        line = db.add.call_args_list[1].args[0]
        assert line.description == "Tuition"
        assert line.amount == Decimal("500.50")


# ── Schema layer: malformed bodies are 422s, not 500s ────────────────────


class TestInvoiceSchemaRejectsMalformedLines:
    def test_missing_amount_is_a_validation_error(self):
        with pytest.raises(ValidationError):
            InvoiceCreate(student_id="stu-1", academic_year_id="ay-1", due_date=DUE,
                          lines=[{"description": "Tuition"}])

    def test_non_numeric_amount_is_a_validation_error(self):
        with pytest.raises(ValidationError):
            InvoiceCreate(student_id="stu-1", academic_year_id="ay-1", due_date=DUE,
                          lines=[{"description": "Tuition", "amount": "abc"}])

    def test_empty_lines_is_a_validation_error(self):
        with pytest.raises(ValidationError):
            InvoiceCreate(student_id="stu-1", academic_year_id="ay-1", due_date=DUE, lines=[])

    def test_non_positive_amount_is_a_validation_error(self):
        for amount in (0, -50):
            with pytest.raises(ValidationError):
                InvoiceLineCreate(description="Tuition", amount=amount)


# ── HTTP layer ──────────────────────────────────────────────────────────


@pytest.fixture
def invoice_client():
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
    db.query.return_value.filter.return_value.all.return_value = []

    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as client:
        yield client, db


class TestInvoiceEndpoint:
    def test_missing_amount_is_422(self, invoice_client):
        client, db = invoice_client
        body = {**VALID_BODY, "lines": [{"description": "Tuition"}]}
        assert client.post("/api/v1/invoices", json=body).status_code == 422
        db.add.assert_not_called()

    def test_non_numeric_amount_is_422(self, invoice_client):
        client, db = invoice_client
        body = {**VALID_BODY, "lines": [{"description": "Tuition", "amount": "abc"}]}
        assert client.post("/api/v1/invoices", json=body).status_code == 422
        db.add.assert_not_called()

    def test_unknown_student_is_404_and_writes_nothing(self, invoice_client):
        client, db = invoice_client
        db.query.return_value.filter.return_value.first.return_value = None
        with patch("app.services.finance_service._next_sequence_number") as seq:
            response = client.post("/api/v1/invoices", json=VALID_BODY)
            seq.assert_not_called()
        assert response.status_code == 404
        assert response.json()["detail"] == "Student not found"
        db.add.assert_not_called()
        db.commit.assert_not_called()

    def test_valid_body_reaches_the_service_with_typed_lines(self, invoice_client):
        client, _db = invoice_client
        invoice = Invoice(
            id="inv-1", invoice_number="INV-2026-00001", student_id="stu-1",
            academic_year_id="ay-1", issue_date=date(2026, 10, 27), due_date=DUE,
            total_amount=Decimal("500.00"), paid_amount=Decimal("0.00"), status="draft",
            currency_code="ETB", school_id="school-1", created_by="user-1",
            created_at=datetime.now(UTC),
        )
        with patch("app.services.finance_service.create_invoice", return_value=invoice) as create:
            response = client.post("/api/v1/invoices", json=VALID_BODY)
        assert response.status_code == 200, response.text
        assert response.json()["invoice_number"] == "INV-2026-00001"
        data = create.call_args.args[2]
        assert isinstance(data.lines[0], InvoiceLineCreate)
        assert data.lines[0].amount == Decimal("500")
