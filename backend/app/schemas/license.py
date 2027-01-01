from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class LicenseVerifyRequest(BaseModel):
    key: str = Field(..., min_length=10, max_length=255)


class LicenseVerifyResponse(BaseModel):
    valid: bool
    license_type: str | None = None
    message: str


class LicenseActivateRequest(BaseModel):
    key: str = Field(..., min_length=10, max_length=255)
    school_id: str


class LicenseActivateResponse(BaseModel):
    activated: bool
    message: str


class LicenseCreateRequest(BaseModel):
    key: str = Field(..., min_length=10, max_length=255)
    license_type: str = "trial"
    school_id: str | None = None
    valid_from: datetime | None = None
    valid_until: datetime | None = None
    max_users: int | None = None


class LicenseStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(active|expired|suspended|revoked)$")


class LicenseResponse(BaseModel):
    id: str
    key: str
    license_type: str
    status: str
    school_id: str | None
    branch_id: str | None
    valid_from: datetime
    valid_until: datetime | None
    max_users: int | None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LicenseListResponse(BaseModel):
    licenses: list[LicenseResponse]
    total: int


class SchoolCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    code: str = Field(..., min_length=2, max_length=50)
    address: str | None = None
    phone: str | None = None
    email: EmailStr | None = None
    website: str | None = None
    logo_url: str | None = None
    license_key: str | None = None


class SchoolResponse(BaseModel):
    id: str
    name: str
    code: str
    address: str | None
    phone: str | None
    email: str | None
    website: str | None
    logo_url: str | None
    main_license_key: str | None
    is_active: bool
    is_setup_complete: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SchoolBrandingResponse(BaseModel):
    name: str
    logo_url: str | None = None
    website: str | None = None
    description: str | None = None
    telegram_url: str | None = None
    instagram_url: str | None = None
    facebook_url: str | None = None
    tiktok_url: str | None = None
    youtube_url: str | None = None
    is_setup_complete: bool


class BranchCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    code: str = Field(..., min_length=2, max_length=50)
    address: str | None = None
    phone: str | None = None
    email: EmailStr | None = None


class BranchResponse(BaseModel):
    id: str
    name: str
    code: str
    address: str | None
    phone: str | None
    email: str | None
    logo_url: str | None = None
    school_id: str
    is_active: bool
    created_at: datetime
    director_id: str | None = None
    director_full_name: str | None = None
    director_email: str | None = None
    director_employee_id: str | None = None
    director_temporary_password: str | None = None

    model_config = ConfigDict(from_attributes=True)


class SetupAdminRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=255)
    email: EmailStr = Field(..., max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    phone: str | None = None


class SetupAdminResponse(BaseModel):
    user_id: str
    email: str
    full_name: str
    message: str


class SetupStatusResponse(BaseModel):
    license_verified: bool
    school_created: bool
    branch_created: bool
    admin_created: bool
    setup_complete: bool


class LicenseStatusResponse(BaseModel):
    # No `key`: the raw licence key is a secret and must never leave the school
    # in a status reply to any authenticated user (P1 finding, PROVE IT).
    license_type: str
    status: str
    valid: bool = True
    message: str = ""
    valid_from: datetime
    valid_until: datetime | None
    max_users: int | None
    days_remaining: int | None
    is_expired: bool
    # Which licence authority answered last and when (empty = offline/grace).
    authority_url: str = ""
    checked_at: str = ""


class SetupValidateRequest(BaseModel):
    main_key: str = Field(..., min_length=10, max_length=255)
    branch_key: str = Field(..., min_length=10, max_length=255)


class SetupValidateResponse(BaseModel):
    valid: bool
    main_valid: bool
    branch_valid: bool
    main_message: str
    branch_message: str


class SetupInitializeRequest(BaseModel):
    main_key: str
    branch_key: str
    school_name: str = Field(..., min_length=2, max_length=255)
    school_code: str = Field(..., min_length=2, max_length=50)
    logo_url: str | None = None
    country: str | None = None
    region: str | None = None
    city: str | None = None
    address: str | None = None
    phone: str | None = None
    email: EmailStr | None = None
    timezone: str | None = None
    admin_full_name: str = Field(..., min_length=2, max_length=255)
    admin_email: EmailStr = Field(..., max_length=255)
    admin_phone: str | None = None
    admin_password: str = Field(..., min_length=8, max_length=128)


class SetupInitializeResponse(BaseModel):
    success: bool
    school_id: str | None = None
    branch_id: str | None = None
    admin_id: str | None = None
    message: str


class ActivateValidateRequest(BaseModel):
    key: str = Field(..., min_length=10, max_length=255)


class ActivateValidateResponse(BaseModel):
    valid: bool
    license_type: str | None = None
    max_branches: str | None = None
    valid_until: datetime | None = None
    message: str


class ActivateInitializeRequest(BaseModel):
    key: str
    school_name: str = Field(..., min_length=2, max_length=255)
    school_code: str = Field(..., min_length=2, max_length=50)
    logo_url: str | None = None
    admin_full_name: str = Field(..., min_length=2, max_length=255)
    admin_email: EmailStr = Field(..., max_length=255)
    admin_phone: str | None = None
    admin_password: str = Field(..., min_length=8, max_length=128)


class ActivateInitializeResponse(BaseModel):
    success: bool
    school_id: str | None = None
    admin_id: str | None = None
    message: str


class BranchUpdateRequest(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=255)
    code: str | None = Field(None, min_length=2, max_length=50)
    address: str | None = None
    phone: str | None = None
    email: str | None = None
    logo_url: str | None = None
    is_active: bool | None = None


class BranchWithLicenseRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    code: str = Field(..., min_length=2, max_length=50)
    address: str | None = None
    phone: str | None = None
    principal: str | None = None
    logo_url: str | None = None
    # Branch director account (created with the branch, scoped to that branch)
    director_full_name: str | None = Field(None, min_length=2, max_length=255)
    director_phone: str | None = None
    director_email: EmailStr | None = None
    director_national_id: str | None = None
    director_national_id_photo_url: str | None = None
    license_key: str = Field(..., min_length=10, max_length=255)
    school_id: str | None = None


# â”€â”€â”€ Activation Flow v2 â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

class ValidateLicenseTypeRequest(BaseModel):
    key: str = Field(..., min_length=10, max_length=255)


class ValidateLicenseTypeResponse(BaseModel):
    valid: bool
    license_type: str | None = None
    is_main: bool = False
    is_branch: bool = False
    message: str


class InitializeMainRequest(BaseModel):
    key: str = Field(..., min_length=10, max_length=255)
    school_name: str = Field(..., min_length=2, max_length=255)
    school_code: str = Field(..., min_length=2, max_length=50)
    logo_url: str | None = None
    website: str | None = Field(None, max_length=255)
    description: str | None = Field(None, max_length=2000)
    telegram_url: str | None = Field(None, max_length=500)
    instagram_url: str | None = Field(None, max_length=500)
    facebook_url: str | None = Field(None, max_length=500)
    tiktok_url: str | None = Field(None, max_length=500)
    youtube_url: str | None = Field(None, max_length=500)
    admin_full_name: str = Field(..., min_length=2, max_length=255)
    admin_email: EmailStr = Field(..., max_length=255)
    admin_phone: str | None = None
    admin_national_id: str | None = Field(None, max_length=50)
    admin_photo_url: str | None = Field(None, max_length=500)
    admin_national_id_photo_url: str | None = Field(None, max_length=500)
    admin_password: str = Field(..., min_length=8, max_length=128)


class InitializeMainResponse(BaseModel):
    success: bool
    school_id: str | None = None
    admin_id: str | None = None
    admin_email: str | None = None
    admin_employee_id: str | None = None
    message: str


class InitializeBranchRequest(BaseModel):
    license_key: str = Field(..., min_length=10, max_length=255)
    school_id: str
    branch_name: str | None = Field(None, max_length=255)
    branch_logo_url: str | None = Field(None, max_length=500)
    branch_address: str | None = Field(None, max_length=500)
    director_full_name: str | None = Field(None, max_length=255)
    director_phone: str | None = Field(None, max_length=50)
    director_email: EmailStr | None = Field(None, max_length=255)
    director_national_id: str | None = Field(None, max_length=50)
    director_national_id_photo_url: str | None = Field(None, max_length=500)
    director_photo_url: str | None = Field(None, max_length=500)


class InitializeBranchResponse(BaseModel):
    success: bool
    branch_id: str | None = None
    branch_code: str | None = None
    director_employee_id: str | None = None
    director_password: str | None = None
    message: str


class CreateEmployeeRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=255)
    email: str = Field(..., max_length=255)
    password: str | None = Field(None, min_length=8, max_length=128)
    phone: str | None = None
    role_name: str = Field(..., pattern="^(TEACHER|FINANCE|HR|INVENTORY|LIBRARY|CAFETERIA|AUDITOR|REGISTRAR)$")
    branch_id: str | None = None


class CreateEmployeeResponse(BaseModel):
    success: bool
    user_id: str | None = None
    employee_id: str | None = None
    email: str | None = None
    full_name: str | None = None
    password: str | None = None
    message: str


class VerifyContactRequest(BaseModel):
    phone: str = Field(..., max_length=50)
    email: str = Field(..., max_length=255)


class VerifyContactResponse(BaseModel):
    verified: bool
    is_super_admin: bool = False
    message: str


class ResetPasswordRequest(BaseModel):
    employee_id: str = Field(..., min_length=1, max_length=50)
    # A recovery code minted by an authenticated admin (or the license server).
    # The license key alone is NO LONGER sufficient to reset a password â€” that
    # design allowed full account takeover since license keys are widely shared.
    recovery_code: str = Field(..., min_length=10, max_length=512)
    new_password: str = Field(..., min_length=8, max_length=128)


class ResetPasswordResponse(BaseModel):
    success: bool
    message: str


class IssueRecoveryCodeRequest(BaseModel):
    employee_id: str = Field(..., min_length=1, max_length=50)


class IssueRecoveryCodeResponse(BaseModel):
    success: bool
    recovery_code: str | None = None
    expires_in_seconds: int = 600
    message: str


# â”€â”€â”€ Device Change Review (Phase 2) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

class DeviceChangeRequestResponse(BaseModel):
    id: str
    license_id: str
    school_id: str | None
    match_count: int
    total_components: int
    status: str
    requested_by: str | None
    reviewed_by: str | None
    reviewed_at: datetime | None
    review_note: str | None
    expires_at: datetime
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DeviceChangeListResponse(BaseModel):
    requests: list[DeviceChangeRequestResponse]
    total: int


class DeviceChangeReviewRequest(BaseModel):
    note: str | None = None


class DeviceChangeHistoryResponse(BaseModel):
    device: str
    changes: list[DeviceChangeRequestResponse]

    model_config = ConfigDict(from_attributes=True)
