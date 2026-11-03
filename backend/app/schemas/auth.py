from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class LoginRequest(BaseModel):
    email: str | None = Field(None, max_length=255, description="Email or employee_id")
    employee_id: str | None = Field(None, max_length=50, description="Employee number for login")
    password: str = Field(..., min_length=8, max_length=128)
    device_fingerprint: str | None = Field(None, max_length=64, description="SHA-256 device fingerprint for tracking")


class RegisterRequest(BaseModel):
    email: EmailStr = Field(..., max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=255)
    phone: str | None = Field(None, max_length=50)
    role_id: str | None = None
    school_id: str | None = None
    branch_id: str | None = None


class TokenResponse(BaseModel):
    access_token: str | None = None
    refresh_token: str | None = None
    token_type: str = "bearer"
    employee_id: str | None = None
    role_name: str | None = None
    mfa_required: bool = False
    mfa_setup_required: bool = False
    mfa_token: str | None = None


class RefreshRequest(BaseModel):
    refresh_token: str | None = None


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., max_length=255)


class ResetPasswordRequest(BaseModel):
    token: str
    password: str = Field(..., min_length=8, max_length=128)


class MFASetupResponse(BaseModel):
    secret: str
    qr_code_url: str
    backup_codes: list[str] = []


class MFAVerifyResponse(BaseModel):
    backup_codes: list[str]


class MFADisableRequest(BaseModel):
    password: str


class MFABackupCodesResponse(BaseModel):
    backup_codes: list[str]


class MFAVerifyRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=6)


class MFALoginRequest(BaseModel):
    # 6-digit TOTP or an 8-character backup code (token_hex(4))
    mfa_code: str = Field(..., min_length=6, max_length=12)
    mfa_token: str


class MFABootstrapSetupRequest(BaseModel):
    """Start MFA setup for a user who has a valid ``mfa_token`` from login."""
    mfa_token: str


class MFABootstrapVerifyRequest(BaseModel):
    """Confirm a TOTP code and enable MFA for a pending-login user."""
    mfa_token: str
    code: str = Field(..., min_length=6, max_length=6)


class UserResponse(BaseModel):
    id: str
    email: str
    employee_id: str | None = None
    full_name: str
    phone: str | None
    is_active: bool
    is_superuser: bool
    is_view_only: bool
    mfa_enabled: bool = False
    role_id: str | None
    role_name: str | None
    roles: list[str] = []
    permissions: list[str] = []
    school_id: str | None
    branch_id: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LoginAuditResponse(BaseModel):
    id: str
    user_id: str
    action: str
    ip_address: str | None
    user_agent: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
