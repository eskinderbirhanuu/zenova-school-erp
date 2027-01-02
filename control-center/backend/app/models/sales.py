"""Sales team — leads and licence requests.

A lead moves through the pipeline stages. Requesting a licence creates a pending
request that Finance or the owner must approve: Sales alone cannot mint a
licence (that stays with the licence endpoints and their own permission).
"""
from datetime import date, datetime

from sqlalchemy import Date, DateTime, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Pipeline stages in order. Legacy rows stored stage values (lead/trial/paid/lost)
# and are mapped on read by the API.
PIPELINE_STAGES = ("lead", "contacted", "demo", "proposal", "negotiation", "won", "lost")


class Lead(Base):
    __tablename__ = "sales_leads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    school_name: Mapped[str] = mapped_column(String(255), nullable=False)
    contact_name: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    contact_email: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    contact_phone: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    # lead | contacted | demo | proposal | negotiation | won | lost
    stage: Mapped[str] = mapped_column(String(20), nullable=False, default="lead", index=True)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
    # v1.3.0 pipeline fields (additive columns, added by database._ensure_v13_columns)
    source: Mapped[str] = mapped_column(String(60), nullable=False, default="")
    owner: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    value: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    next_follow_up: Mapped[date | None] = mapped_column(Date, nullable=True, default=None)
    students_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    region: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    lost_reason: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    last_contact_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)


class LicenceRequest(Base):
    __tablename__ = "sales_licence_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    lead_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    plan: Mapped[str] = mapped_column(String(50), nullable=False, default="standard")
    seats: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    months: Mapped[int] = mapped_column(Integer, nullable=False, default=12)
    # pending | approved | rejected
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending", index=True)
    requested_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    decided_by: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    decided_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)
    decision_note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
