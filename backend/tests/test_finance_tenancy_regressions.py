"""Regression tests for two finance tenancy defects (2026-12-10).

1. ``payments.idempotency_key`` carried a column-level ``unique=True`` on top of
   the tenant-scoped ``uq_payments_school_idempotency_key``. The column-level
   flag is a GLOBAL unique index, so the second school to use the same
   client-generated key (``invoice-1`` is natural everywhere) failed its insert
   with IntegrityError and the API answered 500. Uniqueness must be per school.

2. ``assign_fee`` validated the fee structure's tenant but inserted the supplied
   ``student_id`` / ``academic_year_id`` unvalidated, so a school could attach a
   fee to another school's student.

Both are checked at the level that actually enforces them: the model for the
constraint, and the service for the tenant checks.
"""
from decimal import Decimal
from unittest.mock import MagicMock

import pytest

from app.core.exceptions import BadRequestException, NotFoundException
from app.models.payment import Payment
from app.services import finance_service


class MockAssignFeeData:
    def __init__(self, student_id="stu-1", fee_structure_id="fs-1",
                 amount=500, academic_year_id="ay-1", is_waived=False):
        self.student_id = student_id
        self.fee_structure_id = fee_structure_id
        self.amount = amount
        self.academic_year_id = academic_year_id
        self.is_waived = is_waived


# ── 1. Model-level uniqueness is per tenant, never global ─────────────────


class TestPaymentIdempotencyConstraint:
    def test_no_global_unique_constraint_on_idempotency_key(self):
        """A single-column unique constraint would block cross-school keys."""
        global_unique = [
            uq
            for uq in Payment.__table__.constraints
            if uq.__class__.__name__ == "UniqueConstraint"
            and [c.name for c in uq.columns] == ["idempotency_key"]
        ]
        assert global_unique == [], (
            "payments.idempotency_key must not be globally unique: "
            "uniqueness belongs to (school_id, idempotency_key)"
        )

    def test_tenant_scoped_unique_constraint_exists(self):
        names = {
            uq.name
            for uq in Payment.__table__.constraints
            if uq.__class__.__name__ == "UniqueConstraint"
        }
        assert "uq_payments_school_idempotency_key" in names

    def test_column_has_no_unique_flag(self):
        assert Payment.__table__.c.idempotency_key.unique is not True


# ── 2. assign_fee validates every referenced entity ───────────────────────


def _db_with_fee_structure():
    """db mock whose joined fee-structure lookup succeeds."""
    db = MagicMock()
    db.query.return_value.join.return_value.filter.return_value.first.return_value = MagicMock()
    return db


class TestAssignFeeTenantValidation:
    def test_rejects_student_from_another_school(self):
        db = _db_with_fee_structure()
        db.query.return_value.filter.return_value.first.return_value = None  # no Student row
        with pytest.raises(NotFoundException, match="Student not found"):
            finance_service.assign_fee(db, MockAssignFeeData(), "user-1", "school-1")
        assert not db.add.called

    def test_rejects_academic_year_from_another_school(self):
        db = _db_with_fee_structure()
        db.query.return_value.filter.return_value.first.side_effect = [
            MagicMock(),  # Student found in this school
            None,         # AcademicYear not found in this school
        ]
        with pytest.raises(NotFoundException, match="Academic year not found"):
            finance_service.assign_fee(db, MockAssignFeeData(), "user-1", "school-1")
        assert not db.add.called

    def test_rejects_zero_amount(self):
        db = _db_with_fee_structure()
        db.query.return_value.filter.return_value.first.side_effect = [MagicMock(), MagicMock()]
        with pytest.raises(BadRequestException, match="greater than zero"):
            finance_service.assign_fee(db, MockAssignFeeData(amount=0), "user-1", "school-1")

    def test_accepts_valid_assignment(self):
        db = _db_with_fee_structure()
        db.query.return_value.filter.return_value.first.side_effect = [MagicMock(), MagicMock()]
        result = finance_service.assign_fee(db, MockAssignFeeData(), "user-1", "school-1")
        assert result is not None
        assert db.add.called

    def test_waived_assignment_may_be_zero(self):
        db = _db_with_fee_structure()
        db.query.return_value.filter.return_value.first.side_effect = [MagicMock(), MagicMock()]
        result = finance_service.assign_fee(
            db, MockAssignFeeData(amount=0, is_waived=True), "user-1", "school-1"
        )
        assert result is not None
        assert result.amount == Decimal("0")


class TestAssignFeeAmountNormalisation:
    def test_amount_is_decimal(self):
        db = _db_with_fee_structure()
        db.query.return_value.filter.return_value.first.side_effect = [MagicMock(), MagicMock()]
        result = finance_service.assign_fee(
            db, MockAssignFeeData(amount="250.50"), "user-1", "school-1"
        )
        assert isinstance(result.amount, Decimal)
        assert result.amount == Decimal("250.50")
