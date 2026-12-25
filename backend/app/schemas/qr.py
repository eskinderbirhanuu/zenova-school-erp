from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class QRGenerateRequest(BaseModel):
    reference_type: str = Field(..., pattern="^(student|parent|teacher|staff)$")
    reference_id: str
    school_id: str | None = None
    branch_id: str | None = None

    @model_validator(mode="before")
    @classmethod
    def _accept_entity_aliases(cls, values):
        """Accept entity_type/entity_id (legacy client shape) as aliases of
        reference_type/reference_id so both client generations work."""
        if not isinstance(values, dict):
            return values
        if not values.get("reference_type") and values.get("entity_type"):
            values["reference_type"] = values["entity_type"]
        if not values.get("reference_id") and values.get("entity_id"):
            values["reference_id"] = values["entity_id"]
        return values


class QRBatchGenerateRequest(BaseModel):
    """Batch QR generation for human-readable student IDs (STU-2026-00001).

    The backend resolves each ID to the student's UUID (school-scoped),
    reuses an existing active QR where one exists, and generates missing ones.
    """
    student_ids: list[str]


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
