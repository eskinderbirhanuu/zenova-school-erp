from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class QRGenerateRequest(BaseModel):
    reference_type: str = Field(..., pattern="^(student|parent|teacher|staff)$")
    reference_id: str
    school_id: str | None = None
    branch_id: str | None = None


class QRResponse(BaseModel):
    id: str
    uuid: str
    encrypted_token: str
    reference_type: str
    reference_id: str
    school_id: str | None
    branch_id: str | None
    is_active: bool
    created_at: datetime
    expires_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class QRValidateResponse(BaseModel):
    valid: bool
    reference_type: str | None = None
    reference_id: str | None = None
    message: str


class QRHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    uuid: str
    reference_type: str
    reference_id: str
    is_active: bool
    created_at: datetime
