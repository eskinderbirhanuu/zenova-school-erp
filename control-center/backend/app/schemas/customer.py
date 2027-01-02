from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel, Field, EmailStr, ConfigDict, field_serializer

class CustomerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    domain: str = Field(..., pattern=r"^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$")
    email: EmailStr
    phone: str = ""
    address: str = ""
    notes: str = ""
    logo_url: str = ""
    primary_color: str = "#6366F1"
    secondary_color: str = "#8B5CF6"
    accent_color: str = "#EC4899"
    tagline: str = ""
    features: str = "{}"
    local_url: str = ""
    local_url_label: str = ""
    
    # School-specific fields
    school_code: str = Field(..., pattern=r"^[A-Z0-9-]+$", description="Unique school code (e.g., SCH-001)")
    school_type: str = "main"
    country: str = ""
    city: str = ""

class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    domain: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None
    logo_url: Optional[str] = None
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    accent_color: Optional[str] = None
    tagline: Optional[str] = None
    features: Optional[str] = None
    local_url: Optional[str] = None
    local_url_label: Optional[str] = None
    version: Optional[str] = None
    school_code: Optional[str] = None
    school_type: Optional[str] = None
    country: Optional[str] = None
    city: Optional[str] = None
    is_test: Optional[bool] = None

class CustomerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
    id: int
    name: str
    domain: str
    email: str
    phone: str
    address: str
    notes: str
    is_active: bool
    version: str
    logo_url: str
    primary_color: str
    secondary_color: str
    accent_color: str
    tagline: str
    features: str
    local_url: str
    local_url_label: str
    created_at: datetime
    updated_at: datetime
    # School-specific fields
    school_code: str
    school_type: str
    country: str
    city: str
    # Presence — written by the school's own heartbeat (see the public
    # /public/schools/heartbeat endpoint), so the fleet view can say when a
    # deployment was last heard from instead of assuming it is online.
    last_seen_at: Optional[datetime] = None
    agent_server_id: str = ""
    is_test: bool = False

    # The column stores naive UTC. A JSON timestamp with no offset is read as
    # *local* time by browsers and app runtimes, which shifted every "last seen"
    # by the viewer's UTC offset (a school that reported a minute ago showed as
    # "3 h ago" in UTC+3). Label it as UTC on the wire.
    @field_serializer("last_seen_at")
    def _serialize_last_seen_at(self, value: Optional[datetime]) -> Optional[str]:
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
    # The operator's licence view for this school, derived (not stored). Defaults
    # to "unknown" so a response built without the enrichment still validates.
    license_status: str = "unknown"


class CustomerListResponse(BaseModel):
    total: int
    items: list[CustomerResponse]


class SchoolCreateWithLicense(BaseModel):
    """Create a school and generate a license in one request."""
    # School info
    name: str = Field(..., min_length=1, max_length=255)
    domain: str = Field(..., pattern=r"^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$")
    email: EmailStr
    phone: str = ""
    address: str = ""
    notes: str = ""
    logo_url: str = ""
    primary_color: str = "#6366F1"
    secondary_color: str = "#8B5CF6"
    accent_color: str = "#EC4899"
    tagline: str = ""
    features: str = "{}"
    local_url: str = ""
    local_url_label: str = ""
    school_code: str = Field(..., pattern=r"^[A-Z0-9-]+$")
    school_type: str = "main"
    country: str = ""
    city: str = ""
    # License info
    license_type: str = "main"
    plan: str = "standard"
    # Optional explicit feature set; when omitted the plan's feature set is used.
    features: Optional[dict] = None
    seats: int = 500
    expires_at: str


class SchoolCreateWithLicenseResponse(BaseModel):
    customer: CustomerResponse
    license_key: str
    license: dict  # LicenseResponse would be circular


from typing import Optional