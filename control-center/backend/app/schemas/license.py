from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator, model_validator
from enum import Enum

from app.services import license_features, license_status
from app.services.license_keys import mask_license_key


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


class LicenseCreate(BaseModel):
    customer_id: int
    license_type: LicenseType = LicenseType.MAIN
    plan: str = "standard"
    # Optional explicit feature set; when omitted the plan's feature set is used.
    features: Optional[dict] = None
    seats: int = Field(default=500, ge=1)
    expires_at: str
    notes: str = ""


class LicenseUpdate(BaseModel):
    plan: Optional[str] = None
    features: Optional[dict] = None
    seats: Optional[int] = Field(default=None, ge=1)
    expires_at: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None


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


class LicenseMaskedResponse(LicenseResponse):
    """Read model for lists, details and lifecycle replies.

    The raw key is only returned by the issue endpoints; everywhere else it is
    masked (P1 finding, PROVE IT: list/detail/dashboard showed full keys).
    """

    @field_validator("license_key", mode="after")
    @classmethod
    def _mask_key(cls, value: str) -> str:
        return mask_license_key(value)


class LicenseListResponse(BaseModel):
    items: list[LicenseMaskedResponse]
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


class LicenseKeyGenerateResponse(BaseModel):
    license_key: str
    license: LicenseResponse

class LicenseKeyRevealRequest(BaseModel):
    """Re-authentication for showing the raw licence key again.

    The key is masked on every read path; revealing it needs the caller's own
    password (or the environment admin password) — a stolen bearer token alone
    must not be enough to hand out a working key.
    """

    password: str


class LicenseKeyRevealResponse(BaseModel):
    license_key: str
