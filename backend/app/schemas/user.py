from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    phone: str | None = None
    is_active: bool
    is_superuser: bool
    is_view_only: bool = False
    role_name: str | None = None
    roles: list[str] = []
    permissions: list[str] = []
    school_id: str | None = None
    branch_id: str | None = None
    created_at: datetime | None = None
    last_login_at: datetime | None = None


class UserUpdate(BaseModel):
    full_name: str | None = Field(None, max_length=255)
    phone: str | None = Field(None, max_length=50)
    is_active: bool | None = None
    role_id: str | None = None
    is_view_only: bool | None = None


class UserPreferencesUpdate(BaseModel):
    """Partial update of the signed-in user's appearance preferences
    (UI audit F1-B). Unknown keys are rejected; omitted keys are kept."""

    model_config = ConfigDict(extra="forbid")

    theme: str | None = None
    surface: str | None = None


class RoleResponse(BaseModel):
    id: str
    name: str
    level: str | None = None
    description: str | None = None
    is_active: bool
