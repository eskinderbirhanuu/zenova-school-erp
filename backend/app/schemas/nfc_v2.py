from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StudentCardResponse(BaseModel):
    id: str
    student_id: str
    school_id: str | None = None
    card_uid: str
    card_tier: str = "standard"
    status: str
    issue_date: datetime
    expiry_date: datetime | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class StaffCardResponse(BaseModel):
    id: str
    staff_profile_id: str
    school_id: str | None = None
    card_uid: str
    card_tier: str = "standard"
    status: str
    issue_date: datetime
    expiry_date: datetime | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ParentCardResponse(BaseModel):
    id: str
    parent_id: str
    school_id: str | None = None
    card_uid: str
    card_tier: str = "standard"
    status: str
    issue_date: datetime
    expiry_date: datetime | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EmployeeCardResponse(BaseModel):
    id: str
    employee_id: str
    school_id: str | None = None
    card_uid: str
    card_tier: str = "standard"
    status: str
    issue_date: datetime
    expiry_date: datetime | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class NfcAssignRequest(BaseModel):
    card_uid: str = Field(..., min_length=5, max_length=100)
    reference_id: str
    card_tier: str = Field(default="standard", pattern="^(standard|premium)$")

    @model_validator(mode="before")
    @classmethod
    def _accept_role_field_aliases(cls, values):
        """Accept role-specific field names (student_id, staff_id, parent_id,
        employee_id) as aliases of reference_id so the registrar/corporate
        clients and the backend agree on one contract."""
        if not isinstance(values, dict):
            return values
        if not values.get("reference_id"):
            for alias in ("student_id", "staff_id", "staff_profile_id", "parent_id", "employee_id", "entity_id"):
                if values.get(alias):
                    values["reference_id"] = values[alias]
                    break
        return values


class BulkAssignItem(BaseModel):
    card_type: str = Field(..., pattern="^(student|staff|parent|employee)$")
    reference_id: str
    card_uid: str = Field(..., min_length=5, max_length=100)
    card_tier: str = Field(default="standard", pattern="^(standard|premium)$")

    @model_validator(mode="before")
    @classmethod
    def _accept_entity_aliases(cls, values):
        """Accept entity_type/entity_id (legacy client shape) as aliases of
        card_type/reference_id."""
        if not isinstance(values, dict):
            return values
        if not values.get("card_type") and values.get("entity_type"):
            values["card_type"] = values["entity_type"]
        if not values.get("reference_id") and values.get("entity_id"):
            values["reference_id"] = values["entity_id"]
        return values


class BulkAssignResult(BaseModel):
    success_count: int
    failure_count: int
    errors: list[dict] = []


class NfcScanRequest(BaseModel):
    card_uid: str = Field(..., min_length=5, max_length=100)
    scan_type: str = Field(default="verification", pattern="^(attendance|library|cafeteria|gate|verification)$")
    reader_location: str | None = None


class NfcScanResponse(BaseModel):
    success: bool
    card_uid: str
    reference_type: str
    reference_id: str
    person_name: str | None = None
    photo_url: str | None = None
    message: str


class CardPrintRequestCreate(BaseModel):
    card_type: str = Field(..., pattern="^(student|staff|parent|employee)$")
    reference_id: str
    notes: str | None = None


class PrintDeskAssignRequest(BaseModel):
    card_type: str = Field(..., pattern="^(student|staff|parent)$")
    reference_id: str
    card_uid: str = Field(..., min_length=4, max_length=255)
    card_tier: str = "standard"
    request_id: str | None = None


class CardPrintRequestResponse(BaseModel):
    id: str
    card_type: str
    reference_id: str
    school_id: str | None = None
    status: str
    requested_by: str | None
    approved_by: str | None
    printed_by: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class NfcScanLogResponse(BaseModel):
    id: str
    card_uid: str
    reference_type: str
    reference_id: str
    scan_type: str
    scanned_at: datetime
    reader_location: str | None
    school_id: str | None

    model_config = ConfigDict(from_attributes=True)
