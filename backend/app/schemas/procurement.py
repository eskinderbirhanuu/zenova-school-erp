"""Purchase-order schemas with real line items."""
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class PurchaseOrderItemCreate(BaseModel):
    item_id: str | None = Field(default=None, description="Inventory item; NULL for one-off purchases")
    description: str = Field(min_length=1, max_length=255)
    quantity: Decimal = Field(gt=0)
    unit_cost: Decimal = Field(ge=0)


class PurchaseOrderCreate(BaseModel):
    supplier: str = Field(min_length=1, max_length=255)
    supplier_id: str | None = None
    purchase_request_id: str | None = None
    expected_date: date | None = None
    items: list[PurchaseOrderItemCreate] = Field(min_length=1)


class PurchaseOrderItemResponse(BaseModel):
    id: str
    purchase_order_id: str
    item_id: str | None
    description: str
    quantity: Decimal
    unit_cost: Decimal
    quantity_received: Decimal
    line_total: Decimal

    model_config = ConfigDict(from_attributes=True)


class PurchaseOrderResponse(BaseModel):
    id: str
    po_number: str
    purchase_request_id: str | None
    supplier: str
    supplier_id: str | None
    expected_date: date | None
    received_at: datetime | None
    total_amount: Decimal | None
    status: str
    school_id: str
    created_by: str
    created_at: datetime | None
    items: list[PurchaseOrderItemResponse] = []

    model_config = ConfigDict(from_attributes=True)


class PurchaseOrderStatusUpdate(BaseModel):
    status: str = Field(pattern="^(draft|submitted|approved|cancelled)$")


class PurchaseOrderReceiveLine(BaseModel):
    line_id: str
    quantity: Decimal = Field(gt=0)


class PurchaseOrderReceiveRequest(BaseModel):
    lines: list[PurchaseOrderReceiveLine] | None = Field(
        default=None, description="Omit to receive all outstanding quantities")
    notes: str | None = Field(default=None, max_length=2000,
                              description="Free-text condition notes stored on the goods receipt")


class SupplierPaymentCreate(BaseModel):
    amount: Decimal = Field(gt=0)
    payment_method: str = Field(min_length=1, max_length=50)
    payment_date: date
    reference: str | None = Field(default=None, max_length=255)


class SupplierPaymentAllocationCreate(BaseModel):
    """How much of a bulk payment settles one purchase order."""
    purchase_order_id: str = Field(min_length=1)
    amount: Decimal = Field(gt=0)


class SupplierBulkPaymentCreate(BaseModel):
    """One payment to a supplier, settled across one or more of their POs."""
    allocations: list[SupplierPaymentAllocationCreate] = Field(min_length=1)
    payment_method: str = Field(min_length=1, max_length=50)
    payment_date: date
    reference: str | None = Field(default=None, max_length=255)


class SupplierPaymentVoid(BaseModel):
    """Why a supplier payment is being voided (lands on the audit trail)."""
    reason: str = Field(min_length=1, max_length=500)


class SupplierPaymentResponse(BaseModel):
    id: str
    payment_number: str
    purchase_order_id: str
    amount: Decimal
    payment_method: str
    payment_date: date
    reference: str | None
    journal_entry_id: str | None
    created_by: str
    created_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
