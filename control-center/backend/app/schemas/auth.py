from pydantic import BaseModel


class LoginRequest(BaseModel):
    email: str
    password: str
    totp_code: str | None = None
    recovery_code: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    must_change_password: bool = False
    mfa_setup_required: bool = False
    next_step: str = "done"  # done | change_password | mfa_setup | mfa_verify
    recovery_codes: list[str] | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class MfaConfirmRequest(BaseModel):
    code: str


class MfaVerifyRequest(BaseModel):
    totp_code: str | None = None
    recovery_code: str | None = None
