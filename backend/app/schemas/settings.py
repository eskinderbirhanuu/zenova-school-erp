
from pydantic import BaseModel, ConfigDict, Field


class SchoolSettingsPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_academic_year: str | None = Field(None, description="Current active academic year identifier")
    term_start_date: str | None = Field(None, description="Start date of current term")
    term_end_date: str | None = Field(None, description="End date of current term")
    grading_scale: str | None = Field(None, description="Grading scale configuration")
    passing_grade: str | int | float | None = Field(None, description="Minimum passing grade")

    default_language: str | None = Field(None, description="Default system language")
    notification_email: str | None = Field(None, description="School notification email address")
    sms_provider: str | None = Field(None, description="SMS provider name")
    enable_email_notifications: str | bool | None = Field(None, description="Toggle email notifications")
    enable_sms_alerts: str | bool | None = Field(None, description="Toggle SMS alerts")

    allow_self_registration: str | bool | None = Field(None, description="Allow student self-registration")
    require_parent_approval: str | bool | None = Field(None, description="Require parent approval for registration")
    session_timeout: str | int | None = Field(None, description="Session timeout in minutes")
    max_login_attempts: str | int | None = Field(None, description="Maximum failed login attempts before lockout")
    two_factor_auth: str | bool | None = Field(None, description="Enable two-factor authentication")

    timezone: str | None = Field(None, description="School timezone")
    date_format: str | None = Field(None, description="Preferred date format")
    currency: str | None = Field(None, description="School currency code")
    week_start_day: str | None = Field(None, description="First day of the week")


class SchoolSettingsUpdate(BaseModel):
    settings: SchoolSettingsPayload
