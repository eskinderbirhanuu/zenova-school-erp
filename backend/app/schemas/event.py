from datetime import datetime

from pydantic import BaseModel, ConfigDict


class EventCreate(BaseModel):
    title: str
    description: str | None = None
    event_type: str = "general"
    event_date: datetime
    end_date: datetime | None = None
    location: str | None = None


class EventUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    event_type: str | None = None
    event_date: datetime | None = None
    end_date: datetime | None = None
    location: str | None = None


class EventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str; title: str; description: str | None = None
    event_type: str; event_date: datetime | None = None; end_date: datetime | None = None
    location: str | None = None; school_id: str; created_by: str | None = None
    created_at: datetime | None = None
