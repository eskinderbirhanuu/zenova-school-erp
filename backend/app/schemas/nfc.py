from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class NFCAssignRequest(BaseModel):
    card_uid: str = Field(..., min_length=5, max_length=100)
    reference_type: str = Field(..., pattern="^(student|teacher|staff)$")
    reference_id: str
    school_id: str | None = None


class NFCResponse(BaseModel):
    id: str
    card_uid: str
    reference_type: str
    reference_id: str
    issue_date: datetime
    expiry_date: datetime | None
    status: str
    school_id: str | None
    assigned_by: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NFCValidateRequest(BaseModel):
    card_uid: str = Field(..., min_length=5, max_length=100)


class NFCValidateResponse(BaseModel):
    # Optional: an unknown, inactive or expired card carries none of these.
    # Without the defaults the service's rejection dict failed validation and a
    # scan of an unregistered card answered HTTP 500 instead of `valid: false`.
    valid: bool
    reference_type: str | None = None
    reference_id: str | None = None
    status: str | None = None
    message: str


class NFCStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(active|expired|revoked|lost)$")


class NFCHistoryResponse(BaseModel):
    id: str
    card_uid: str
    reference_type: str
    reference_id: str
    status: str
    issue_date: datetime
    created_at: datetime
