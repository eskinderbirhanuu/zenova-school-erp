from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator, model_validator
from enum import Enum

from app.services import license_features, license_status


class LicenseType(str, Enum):
    MAIN = "main"
    BRANCH = "branch"
    TRIAL = "trial"
    MONTHLY = "monthly"
    YEARLY = "yearly"
    LIFETIME = "lifetime"


class LicenseStatus(str, Enum):
    ACTIVE = "active"
    EXPIRED = "expired"
    SUSPENDED = "suspended"
    REVOKED = "revoked"
    PENDING = "pending"


def _check_iso_datetime(value):
    """Reject unparseable expiry strings at the API boundary (422, not 500)."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    try:
        datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except (ValueError, TypeError):
        raise ValueError("must be an ISO-8601 datetime") from None
    return value


def _check_status(value):
    if value is None:
        return None
    raw = value.value if isinstance(value, LicenseStatus) else str(value).strip().lower()
    try:
        return LicenseStatus(raw).value
    except ValueError:
        valid = ", ".join(member.value for member in LicenseStatus)
        raise ValueError(f"status must be one of: {valid}") from None


class LicenseCreate(BaseModel):
    customer_id: int
    license_type: LicenseType = LicenseType.MAIN
    plan: str = "standard"
    # Optional explicit feature set; when omitted the plan's feature set is used.
    features: Optional[dict] = None
    seats: int = Field(default=500, ge=1)
    expires_at: str
    notes: str = ""

    @field_validator("expires_at")
    @classmethod
    def _validate_expires_at(cls, value):
        if value is None:
            raise ValueError("expires_at is required")
        return _check_iso_datetime(value)


class LicenseUpdate(BaseModel):
    plan: Optional[str] = None
    features: Optional[dict] = None
    seats: Optional[int] = Field(default=None, ge=1)
    expires_at: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None

    @field_validator("expires_at")
    @classmethod
    def _validate_expires_at(cls, value):
        return _check_iso_datetime(value)

    @field_validator("status")
    @classmethod
    def _validate_status(cls, value):
        return _check_status(value)


class LicenseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
    id: int
    customer_id: int
    license_key: str
    license_type: LicenseType
    status: LicenseStatus
    plan: str
    features: dict = Field(default_factory=dict)
    seats: int
    is_active: bool
    issued_at: datetime
    activated_at: Optional[datetime]
    expires_at: datetime
    revoked_at: Optional[datetime]
    last_validated: Optional[datetime]
    notes: str
    created_at: datetime
    updated_at: datetime
    # The status an operator should read. `status` is what the row stores; a row
    # still marked active past `expires_at` is expired on the clock, and the
    # licence server already refuses it. Derived with the same rule the schools
    # table and the heartbeat use, so no two pages can disagree.
    effective_status: str = "unknown"

    @field_validator("features", mode="before")
    @classmethod
    def _parse_features(cls, value):
        return license_features.parse_features(value)

    @model_validator(mode="after")
    def _derive_effective_status(self) -> "LicenseResponse":
        self.effective_status = license_status.status_of(self)  # type: ignore[arg-type]
        return self


class LicenseListResponse(BaseModel):
    items: list[LicenseResponse]
    total: int


class LicenseValidateRequest(BaseModel):
    license_key: str
    school_id: str
    domain: str
    machine_fingerprint: str | None = None


class LicenseValidateResponse(BaseModel):
    valid: bool
    plan: str = ""
    # Feature entitlements delivered to the school (empty = legacy, all allowed).
    features: dict = Field(default_factory=dict)
    seats: int = 0
    expires_at: str = ""
    license_type: str = ""
    status: str = ""
    message: str = ""
    issued_at: str = ""
    activated_at: str = ""
    revoked_at: str = ""
    seats_used: int = 0
    # School identity from the Control Center's own record. The school installer
    # needs these so its local school row gets the display name and code instead
    # of falling back to the code as the name.
    school_code: str = ""
    school_name: str = ""


class LicenseKeyGenerateRequest(BaseModel):
    customer_id: int
    license_type: LicenseType = LicenseType.MAIN
    plan: str = "standard"
    features: Optional[dict] = None
    seats: int = Field(default=500, ge=1)
    expires_at: str
    notes: str = ""

    @field_validator("expires_at")
    @classmethod
    def _validate_expires_at(cls, value):
        if value is None:
            raise ValueError("expires_at is required")
        return _check_iso_datetime(value)


class LicenseKeyGenerateResponse(BaseModel):
    license_key: str
    license: LicenseResponse