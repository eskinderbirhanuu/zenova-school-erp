"""Finance team ledger — invoices, their line items, payments, expenses, tax settings.

The Finance team portal used to show the licence ledger because no invoice or
payment table existed. These are the real tables the Finance workspace needs
(subscription invoices per school, payments received, expenses, configurable
tax rates) without touching the licence tables: Finance still cannot read keys.

Money is stored as Numeric and handled as Decimal in the API; no float
arithmetic is used for totals.
"""
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_id: Mapped[int] = mapped_column(Integer, ForeignKey("customers.id"), nullable=False, index=True)
    number: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    # Total payable (subtotal - discount + tax). Kept for compatibility with the
    # original portal; the line items below are the source of the breakdown.
    amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="ETB")
    issued_at: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    due_at: Mapped[date] = mapped_column(Date, nullable=False)
    # draft | sent | partial | paid | overdue | void
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="sent")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class InvoiceItem(Base):
    """One line on an invoice: plan, seats, add-on or discount."""

    __tablename__ = "invoice_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    invoice_id: Mapped[int] = mapped_column(Integer, ForeignKey("invoices.id"), nullable=False, index=True)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    # plan | seats | addon | discount
    kind: Mapped[str] = mapped_column(String(20), nullable=False, default="plan")
    quantity: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False, default=1)
    unit_price: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    invoice_id: Mapped[int] = mapped_column(Integer, ForeignKey("invoices.id"), nullable=False, index=True)
    customer_id: Mapped[int] = mapped_column(Integer, ForeignKey("customers.id"), nullable=False, index=True)
    amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)
    # cash | bank | telebirr | cbe | other
    method: Mapped[str] = mapped_column(String(32), nullable=False, default="bank")
    reference: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    paid_at: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    recorded_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Expense(Base):
    """Finance expense ledger. One row per paid or accrued cost."""

    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # hosting | salaries | hardware | marketing | licences_software | travel | other
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="other", index=True)
    vendor: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    description: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    tax_amount: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    spent_at: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    paid_by: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    reference: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class TaxSetting(Base):
    """Configurable tax rates. Defaults only — the owner confirms them with an accountant."""

    __tablename__ = "tax_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vat_rate: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False, default=15)
    withholding_rate: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False, default=2)
    income_tax_rate: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False, default=30)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="ETB")
    updated_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
