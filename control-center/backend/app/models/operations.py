"""Printing queue, print stock, Operations incidents and Hardware inventory."""
from datetime import date, datetime

from sqlalchemy import Date, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class PrintJob(Base):
    __tablename__ = "print_jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    item: Mapped[str] = mapped_column(String(255), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    # queued | printing | quality_check | ready | delivered | failed
    # (older rows may still say "done"; the API maps it to "delivered")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="queued", index=True)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    reprint_of: Mapped[int | None] = mapped_column(Integer, nullable=True, default=None)
    requested_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
    # v1.3.0 print desk fields (additive columns)
    item_type: Mapped[str] = mapped_column(String(40), nullable=False, default="id_card")
    design_proof: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    assigned_to: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    due_at: Mapped[date | None] = mapped_column(Date, nullable=True, default=None)


class PrintStock(Base):
    """Consumables inventory for the printing desk (card blanks, ribbons ...)."""

    __tablename__ = "print_stock"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item: Mapped[str] = mapped_column(String(80), nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reorder_level: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unit: Mapped[str] = mapped_column(String(20), nullable=False, default="pcs")
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class Incident(Base):
    __tablename__ = "operations_incidents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    # low | medium | high | critical
    severity: Mapped[str] = mapped_column(String(20), nullable=False, default="medium")
    # open | investigating | resolved
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="open", index=True)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
    # v1.3.0 incident fields (additive columns)
    owner: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    postmortem_url: Mapped[str] = mapped_column(String(500), nullable=False, default="")


class HardwareDevice(Base):
    """NFC cards, readers and devices the Hardware team tracks."""

    __tablename__ = "hardware_devices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    # nfc_card | reader | device
    kind: Mapped[str] = mapped_column(String(30), nullable=False, default="device")
    serial: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    school_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    # in_stock | assigned | repair | retired
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="in_stock")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
