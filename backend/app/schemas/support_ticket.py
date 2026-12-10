from datetime import datetime

from pydantic import BaseModel, Field


class SupportTicketCreate(BaseModel):
    subject: str = Field(max_length=500)
    description: str | None = None
    priority: str = "Medium"
    school_id: str | None = None
    school_name: str | None = None


class SupportTicketUpdate(BaseModel):
    status: str | None = None
    priority: str | None = None
    assigned_to: str | None = None


class SupportTicketResponse(BaseModel):
    id: str
    ticket_number: str
    school_id: str | None = None
    school_name: str | None = None
    subject: str
    description: str | None = None
    priority: str
    status: str
    assigned_to: str | None = None
    assigned_name: str | None = None
    created_by: str
    created_at: datetime | None = None
    updated_at: datetime | None = None
