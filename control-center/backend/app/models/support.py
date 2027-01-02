"""Support team — tickets and notes against a school.

Support used to have a live school list and no way to record a request. These
tables give the portal a real ticket queue: create, assign, change status,
append notes.
"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Ticket(Base):
    __tablename__ = "support_tickets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # open | in_progress | resolved | closed
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="open", index=True)
    # low | normal | high
    priority: Mapped[str] = mapped_column(String(10), nullable=False, default="normal")
    assigned_to: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
    # v1.3.0 ticket fields (additive columns, added by database._ensure_v13_columns)
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="general")
    channel: Mapped[str] = mapped_column(String(30), nullable=False, default="portal")
    sla_due: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)
    first_response_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)


class TicketNote(Base):
    __tablename__ = "support_ticket_notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ticket_id: Mapped[int] = mapped_column(Integer, ForeignKey("support_tickets.id"), nullable=False, index=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    author: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
