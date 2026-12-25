from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AnnouncementCreate(BaseModel):
    title: str = Field(max_length=500)
    message: str
    target_roles: str | None = None
    priority: str = "normal"


class AnnouncementResponse(BaseModel):
    id: str; title: str; message: str; target_roles: str | None = None
    priority: str; school_id: str; created_by: str; created_at: datetime | None = None


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    user_id: str
    school_id: str | None = None
    title: str
    message: str | None = None
    notification_type: str | None = None
    reference_type: str | None = None
    reference_id: str | None = None
    is_read: bool
    read_at: datetime | None = None
    created_at: datetime | None = None


class MessageCreate(BaseModel):
    recipient_id: str
    subject: str = Field(max_length=500)
    message: str | None = None


class MessageResponse(BaseModel):
    id: str
    sender_id: str
    recipient_id: str
    subject: str
    message: str | None = None
    is_read: bool
    read_at: datetime | None = None
    sender_name: str | None = None
    created_at: datetime | None = None
