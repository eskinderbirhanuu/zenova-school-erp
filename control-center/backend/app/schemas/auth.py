from pydantic import BaseModel


class LoginRequest(BaseModel):
    email: str
    password: str
    # Optional: the team login page the account is signing in from. A user of
    # another team is refused with the same message as a wrong password.
    team: str | None = None
    totp_code: str | None = None
    recovery_code: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    must_change_password: bool = False
    mfa_setup_required: bool = False
    next_step: str = "done"  # done | change_password | mfa_setup | mfa_verify
    recovery_codes: list[str] | None = None
    # Filled when a full session token is issued: the account's team ("owner"
    # for the unrestricted owner/admin) and whether it has full console access.
    team: str | None = None
    is_owner: bool = True


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class MfaConfirmRequest(BaseModel):
    code: str


class MfaVerifyRequest(BaseModel):
    totp_code: str | None = None
    recovery_code: str | None = None
