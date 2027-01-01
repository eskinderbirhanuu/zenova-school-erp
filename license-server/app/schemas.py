from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class SchoolRegister(BaseModel):
    name: str
    email: str
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    password: str


class SchoolResponse(BaseModel):
    id: str
    name: str
    email: str
    tier: str
    is_active: bool
    registered_at: str


class LicenseKeyGenerate(BaseModel):
    school_id: str
    license_type: str = "main"
    valid_until: Optional[str] = None
    max_users: int = 100
    max_branches: int = 1
    school_code: Optional[str] = None
    school_name: Optional[str] = None
    plan: Optional[str] = None
    features: Optional[dict] = None


class LicenseVerifyRequest(BaseModel):
    key: str
    machine_fingerprint: Optional[str] = None
    tpm_sealed: Optional[str] = None
    environment: Optional[str] = None
    school_code: Optional[str] = None


class LicenseVerifyResponse(BaseModel):
    valid: bool
    license_type: Optional[str] = None
    status: Optional[str] = None
    valid_until: Optional[str] = None
    max_users: Optional[int] = None
    plan: Optional[str] = None
    # Feature entitlements from the licence (None = legacy, all features allowed).
    features: Optional[dict] = None
    school_code: Optional[str] = None
    school_name: Optional[str] = None
    message: str = ""


class LicenseActivateRequest(BaseModel):
    key: str
    machine_fingerprint: str


class LicenseActivateResponse(BaseModel):
    activated: bool
    message: str = ""


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    email: str
    password: str


class MonitoringReport(BaseModel):
    school_id: str
    event_type: str
    payload: Optional[str] = None


class LicenseStateChangeRequest(BaseModel):
    key: str
    reason: Optional[str] = None


class LicenseRenewRequest(BaseModel):
    key: str
    valid_until: str


class LicenseUpdateRequest(BaseModel):
    key: str
    max_users: Optional[int] = None
    max_branches: Optional[int] = None
    plan: Optional[str] = None
    features: Optional[dict] = None
    valid_until: Optional[str] = None
