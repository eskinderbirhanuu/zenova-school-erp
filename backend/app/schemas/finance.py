from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AccountCreate(BaseModel):
    account_number: str = Field(max_length=20)
    name: str = Field(max_length=255)
    account_type: str = Field(max_length=20)
    parent_id: str | None = None
    description: str | None = None


class AccountUpdate(BaseModel):
    name: str | None = None
    is_active: bool | None = None
    description: str | None = None


class AccountResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    account_number: str
    name: str
    account_type: str
    normal_side: str
    parent_id: str | None = None
    school_id: str
    is_active: bool
    description: str | None = None
    created_at: datetime | None = None


class JournalLineCreate(BaseModel):
    # debit/credit validated in service (balanced entry) — see create_journal_entry
    account_id: str
    debit: Decimal = Decimal("0.00")
    credit: Decimal = Decimal("0.00")
    description: str | None = None


class JournalEntryCreate(BaseModel):
    entry_date: date
    description: str
    lines: list[JournalLineCreate]


class JournalEntryResponse(BaseModel):
    id: str
    entry_number: str
    entry_date: date
    description: str
    school_id: str
    created_by: str
    is_reversed: bool
    reversed_entry_id: str | None = None
    approved_by: str | None = None
    created_at: datetime | None = None


class JournalLineResponse(BaseModel):
    id: str
    journal_entry_id: str
    account_id: str
    debit: Decimal
    credit: Decimal
    description: str | None = None


class FeeTypeCreate(BaseModel):
    name: str = Field(max_length=100)
    frequency: str = Field(max_length=20)
    account_id: str | None = None


class FeeTypeUpdate(BaseModel):
    name: str | None = None
    frequency: str | None = None
    account_id: str | None = None


class FeeTypeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    frequency: str
    school_id: str
    account_id: str | None = None
    created_at: datetime | None = None


class FeeStructureCreate(BaseModel):
    fee_type_id: str
    class_id: str | None = None
    amount: Decimal = Field(gt=0)
    due_date: str | None = None


class FeeStructureResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    fee_type_id: str
    class_id: str | None = None
    amount: Decimal
    due_date: str | None = None
    created_at: datetime | None = None


class FeeAssignmentCreate(BaseModel):
    student_id: str
    fee_structure_id: str
    amount: Decimal = Field(gt=0)
    academic_year_id: str
    is_waived: bool = False


class FeeAssignmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    student_id: str
    fee_structure_id: str
    amount: Decimal
    academic_year_id: str
    is_waived: bool
    created_at: datetime | None = None


class InvoiceLineCreate(BaseModel):
    description: str = Field(min_length=1, max_length=500)
    amount: Decimal = Field(gt=0, max_digits=15)
    fee_assignment_id: str | None = None


class InvoiceCreate(BaseModel):
    student_id: str
    academic_year_id: str
    due_date: date
    lines: list[InvoiceLineCreate] = Field(min_length=1)


class InvoiceResponse(BaseModel):
    id: str
    invoice_number: str
    student_id: str
    academic_year_id: str
    issue_date: date
    due_date: date
    total_amount: Decimal
    paid_amount: Decimal
    status: str
    school_id: str
    created_by: str
    created_at: datetime | None = None


class PaymentCreate(BaseModel):
    invoice_id: str | None = None
    student_id: str | None = None
    amount: Decimal = Field(gt=0, max_digits=15)
    payment_method: str = Field(max_length=50)
    reference: str | None = None
    payment_date: date
    idempotency_key: str | None = None


class PaymentResponse(BaseModel):
    id: str
    payment_number: str
    invoice_id: str | None = None
    student_id: str | None = None
    amount: Decimal
    payment_method: str
    reference: str | None = None
    idempotency_key: str | None = None
    payment_date: date
    school_id: str
    received_by: str
    journal_entry_id: str | None = None
    created_at: datetime | None = None


class WalletResponse(BaseModel):
    id: str
    student_id: str
    balance: Decimal
    created_at: datetime | None = None


class WalletTransactionCreate(BaseModel):
    transaction_type: str = Field(max_length=20)
    amount: Decimal = Field(gt=0)
    reference: str | None = None

    @field_validator("transaction_type")
    @classmethod
    def _validate_type(cls, v: str) -> str:
        allowed = {"top_up", "payment", "withdrawal", "refund"}
        if v not in allowed:
            raise ValueError(f"transaction_type must be one of {sorted(allowed)}")
        return v


class WalletTransactionResponse(BaseModel):
    id: str
    wallet_id: str
    transaction_type: str
    amount: Decimal
    balance_before: Decimal
    balance_after: Decimal
    reference: str | None = None
    journal_entry_id: str | None = None
    created_at: datetime | None = None


class ScholarshipCreate(BaseModel):
    student_id: str
    scholarship_type: str = Field(max_length=20)
    value: Decimal = Field(gt=0)
    academic_year_id: str


class ScholarshipResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    student_id: str
    scholarship_type: str
    value: Decimal
    academic_year_id: str
    approved_by: str | None = None
    created_at: datetime | None = None


class PeriodCreate(BaseModel):
    name: str = Field(max_length=100)
    start_date: date
    end_date: date


class PeriodResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    start_date: date
    end_date: date
    school_id: str
    is_locked: bool
    locked_by: str | None = None
    locked_at: datetime | None = None
    created_at: datetime | None = None


class PayrollRunCreate(BaseModel):
    name: str = Field(max_length=255)
    period_start: date
    period_end: date


class PayrollRunResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    period_start: date
    period_end: date
    school_id: str
    status: str
    approved_by: str | None = None
    journal_entry_id: str | None = None
    created_by: str
    created_at: datetime | None = None


class PayrollItemResponse(BaseModel):
    id: str
    payroll_run_id: str
    employee_id: str
    basic_salary: Decimal
    allowances: Decimal
    bonuses: Decimal
    overtime: Decimal
    tax: Decimal
    pension: Decimal
    loan_deduction: Decimal
    net_pay: Decimal


class BudgetCreate(BaseModel):
    name: str = Field(max_length=255)
    academic_year_id: str


class BudgetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    academic_year_id: str
    school_id: str
    total_amount: Decimal
    created_by: str
    created_at: datetime | None = None


class BudgetItemCreate(BaseModel):
    account_id: str
    description: str = Field(max_length=500)
    planned_amount: Decimal = Field(gt=0)


class BudgetItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    budget_id: str
    account_id: str
    description: str
    planned_amount: Decimal
    actual_amount: Decimal


class PurchaseRequestCreate(BaseModel):
    description: str
    department: str | None = None
    estimated_amount: Decimal | None = None


class PurchaseRequestResponse(BaseModel):
    id: str
    pr_number: str
    requested_by: str
    department: str | None = None
    description: str
    estimated_amount: Decimal | None = None
    status: str
    approved_by: str | None = None
    school_id: str
    created_at: datetime | None = None


class PurchaseOrderCreate(BaseModel):
    purchase_request_id: str | None = None
    supplier: str = Field(max_length=255)
    total_amount: Decimal | None = None


class PurchaseOrderResponse(BaseModel):
    id: str
    po_number: str
    purchase_request_id: str | None = None
    supplier: str
    total_amount: Decimal | None = None
    status: str
    school_id: str
    created_by: str
    created_at: datetime | None = None


class TrialBalanceRow(BaseModel):
    account_id: str
    account_number: str
    account_name: str
    total_debit: Decimal
    total_credit: Decimal
    balance: Decimal


class TrialBalanceResponse(BaseModel):
    rows: list[TrialBalanceRow]
    total_debit: Decimal
    total_credit: Decimal
