from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def _empty_strings_to_none(cls, data):
    """HTML forms send "" for skipped optional fields; treat that as "not provided".
    Without this, Optional fields with pattern/min_length constraints reject "".
    """
    if isinstance(data, dict):
        fields = cls.model_fields
        for k, v in list(data.items()):
            f = fields.get(k)
            if f is not None and not f.is_required() and v == "":
                data[k] = None
    return data


class StudentCreate(BaseModel):
    first_name: str = Field(..., min_length=2, max_length=100)
    middle_name: str | None = Field(None, min_length=1, max_length=100)
    last_name: str = Field(..., min_length=2, max_length=100)
    gender: str = Field(..., pattern="^(male|female)$")
    date_of_birth: date
    grade_id: str | None = None
    section_id: str | None = None
    academic_year_id: str | None = None
    address: str | None = None
    nationality: str | None = None
    stream: str | None = None
    medical_notes: str | None = None
    blood_group: str | None = Field(None, pattern="^(A[+-]|B[+-]|AB[+-]|O[+-])$")
    photo_url: str | None = None
    national_id: str | None = Field(None, max_length=50)
    national_id_photo_url: str | None = Field(None, max_length=500)
    emergency_contact: str | None = None
    admission_date: date | None = None
    school_id: str | None = None
    branch_id: str | None = None

    _clean_empty = model_validator(mode="before")(_empty_strings_to_none)


class StudentsImportEnvelope(BaseModel):
    """Alternative bulk-import body shape: ``{"students": [{...}, ...]}``.

    FORM-1: the raw JSON array remains the documented primary contract, but a
    wrapper object is now accepted too so integrations using the intuitive
    envelope shape get a clean import instead of an opaque 422.
    """

    students: list[dict]


class StudentImportRow(BaseModel):
    """One row of a bulk student import (JSON or Excel).

    Only fields a school may set on a *new* student are accepted. Tenant and
    audit fields (`school_id`, `registered_by`) are deliberately absent: the
    endpoint assigns them server-side, which is the fix for VER-001. `user_id`
    is accepted only so that it can be validated against an unlinked STUDENT
    account in the same school; the service rejects any value the endpoint did
    not approve.

    Unknown keys are ignored for backward compatibility with spreadsheet
    exports that carry `school_id` or similar columns.
    """

    student_id: str | None = None
    first_name: str = Field(..., min_length=1, max_length=100)
    middle_name: str | None = Field(None, max_length=100)
    last_name: str = Field(..., min_length=1, max_length=100)
    gender: str = Field(..., pattern="^(male|female)$")
    date_of_birth: date
    grade_id: str | None = None
    section_id: str | None = None
    academic_year_id: str | None = None
    address: str | None = None
    nationality: str | None = None
    stream: str | None = None
    medical_notes: str | None = Field(None, max_length=500)
    blood_group: str | None = Field(None, pattern="^(A[+-]|B[+-]|AB[+-]|O[+-])$")
    photo_url: str | None = Field(None, max_length=500)
    emergency_contact: str | None = Field(None, max_length=50)
    admission_date: date | None = None
    status: str | None = Field(None, pattern="^(active|transferred|graduated|withdrawn)$")
    branch_id: str | None = None
    user_id: str | None = None
    parent_id: str | None = None
    relationship: str | None = Field(None, max_length=50)

    model_config = ConfigDict(extra="ignore")

    @field_validator("gender", mode="before")
    @classmethod
    def _normalise_gender(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("blood_group", mode="before")
    @classmethod
    def _normalise_blood_group(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    _clean_empty = model_validator(mode="before")(_empty_strings_to_none)


class StudentUpdate(BaseModel):
    first_name: str | None = Field(None, min_length=2, max_length=100)
    middle_name: str | None = Field(None, min_length=2, max_length=100)
    last_name: str | None = Field(None, min_length=2, max_length=100)
    gender: str | None = Field(None, pattern="^(male|female)$")
    date_of_birth: date | None = None
    grade_id: str | None = None
    section_id: str | None = None
    stream: str | None = None
    medical_notes: str | None = None
    address: str | None = None
    nationality: str | None = None
    blood_group: str | None = Field(None, pattern="^(A[+-]|B[+-]|AB[+-]|O[+-])$")
    photo_url: str | None = None
    national_id: str | None = Field(None, max_length=50)
    national_id_photo_url: str | None = Field(None, max_length=500)
    emergency_contact: str | None = None
    status: str | None = Field(None, pattern="^(active|transferred|graduated|withdrawn)$")

    _clean_empty = model_validator(mode="before")(_empty_strings_to_none)


class StudentResponse(BaseModel):
    id: str
    student_id: str
    first_name: str
    middle_name: str | None
    last_name: str
    gender: str
    date_of_birth: date
    grade_id: str | None
    section_id: str | None
    academic_year_id: str | None
    address: str | None
    nationality: str | None
    stream: str | None
    medical_notes: str | None
    blood_group: str | None
    photo_url: str | None
    national_id: str | None = None
    national_id_photo_url: str | None = None
    emergency_contact: str | None
    admission_date: date
    status: str
    school_id: str | None
    branch_id: str | None
    registered_by: str | None
    created_at: datetime
    grade_name: str | None = None
    section_name: str | None = None

    model_config = ConfigDict(from_attributes=True)

    @field_validator("status", mode="before")
    @classmethod
    def _status_default(cls, v):
        # Rows created by legacy imports/seeds may have NULL status; the model
        # default is "active". Coalesce so the list endpoint never 500s
        # (QA bug B4: /students returned 500 INT_001 on NULL status rows).
        return v if v is not None else "active"


class StudentSearchResult(BaseModel):
    id: str
    student_id: str
    full_name: str
    gender: str
    grade_name: str | None
    section_name: str | None
    status: str

    @field_validator("status", mode="before")
    @classmethod
    def _status_default(cls, v):
        # Rows created by legacy imports/seeds may have NULL status; the model
        # default is "active". Coalesce so the list/search endpoints never 500.
        return v if v is not None else "active"


class TransferRequest(BaseModel):
    grade_id: str
    section_id: str | None = None
    reason: str | None = None


class PromoteRequest(BaseModel):
    to_grade_id: str
    academic_year_id: str
