import uuid
from datetime import UTC, date, datetime

from sqlalchemy import DECIMAL, Column, Date, DateTime, ForeignKey, String, Text

from app.database import Base


class PurchaseRequest(Base):
    __tablename__ = "purchase_requests"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    pr_number = Column(String(50), nullable=False)
    requested_by = Column(String(36), ForeignKey("users.id"), nullable=False)
    department = Column(String(100), nullable=True)
    description = Column(Text, nullable=False)
    estimated_amount = Column(DECIMAL(15, 2), nullable=True)
    status = Column(String(20), default="draft")
    approved_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    po_number = Column(String(50), nullable=False)
    purchase_request_id = Column(String(36), ForeignKey("purchase_requests.id"), nullable=True)
    supplier = Column(String(255), nullable=False)
    # Optional link to the suppliers table (the free-text `supplier` name stays
    # for legacy rows and quick orders without a supplier record).
    supplier_id = Column(String(36), ForeignKey("suppliers.id"), nullable=True)
    expected_date = Column(Date, nullable=True)
    received_at = Column(DateTime, nullable=True)
    total_amount = Column(DECIMAL(15, 2), nullable=True)
    status = Column(String(20), default="draft")
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False)
    created_by = Column(String(36), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)

class PurchaseOrderItem(Base):
    __tablename__ = "purchase_order_items"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    purchase_order_id = Column(String(36), ForeignKey("purchase_orders.id"), nullable=False, index=True)
    item_id = Column(String(36), ForeignKey("inventory_items.id"), nullable=True, index=True,
                     comment="Inventory item; NULL for one-off/non-stock purchases")
    description = Column(String(255), nullable=False)
    quantity = Column(DECIMAL(15, 2), nullable=False)
    unit_cost = Column(DECIMAL(15, 2), nullable=False)
    quantity_received = Column(DECIMAL(15, 2), default=0.00)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)


class GoodsReceipt(Base):
    __tablename__ = "goods_receipts"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    gr_number = Column(String(50), nullable=False)
    purchase_order_id = Column(String(36), ForeignKey("purchase_orders.id"), nullable=False, index=True)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False)
    received_by = Column(String(36), ForeignKey("users.id"), nullable=False)
    notes = Column(Text, nullable=True)
    status = Column(String(20), default="pending")
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)


class GoodsReceiptLine(Base):
    __tablename__ = "goods_receipt_lines"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    goods_receipt_id = Column(String(36), ForeignKey("goods_receipts.id"), nullable=False, index=True)
    purchase_order_item_id = Column(String(36), ForeignKey("purchase_order_items.id"), nullable=True)
    item_id = Column(String(36), ForeignKey("inventory_items.id"), nullable=True, index=True,
                     comment="Inventory item; NULL for non-stock lines")
    description = Column(String(255), nullable=False)
    quantity = Column(DECIMAL(15, 2), nullable=False)
    unit_cost = Column(DECIMAL(15, 2), nullable=False)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)


class SupplierPayment(Base):
    """A payment made to a supplier against one purchase order.

    Completes the procurement loop: goods received on credit create a payable
    (Dr Inventory / Cr AP); a supplier payment settles part of it
    (Dr Accounts Payable / Cr Cash on Hand) and reduces the AP aging balance.
    """
    __tablename__ = "supplier_payments"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    payment_number = Column(String(50), nullable=False)
    purchase_order_id = Column(String(36), ForeignKey("purchase_orders.id"), nullable=True, index=True)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    amount = Column(DECIMAL(15, 2), nullable=False)
    payment_method = Column(String(50), nullable=False)
    payment_date = Column(Date, nullable=False)
    reference = Column(String(255), nullable=True)
    journal_entry_id = Column(String(36), ForeignKey("journal_entries.id"), nullable=True, index=True)
    created_by = Column(String(36), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)


class SupplierPaymentAllocation(Base):
    """How much of one supplier payment settles one purchase order.

    Every payment gets at least one allocation: single-PO payments allocate
    their full amount to that PO, a bulk payment carries one row per PO it
    settles. Read paths (aging, statements, per-PO payment lists) go through
    allocations so both kinds look identical.
    """
    __tablename__ = "supplier_payment_allocations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    supplier_payment_id = Column(String(36), ForeignKey("supplier_payments.id"), nullable=False, index=True)
    purchase_order_id = Column(String(36), ForeignKey("purchase_orders.id"), nullable=False, index=True)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=False, index=True)
    amount = Column(DECIMAL(15, 2), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
