from pydantic import BaseModel

class LoginRequest(BaseModel):
    email: str
    password: str
    totp_code: str | None = None

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
