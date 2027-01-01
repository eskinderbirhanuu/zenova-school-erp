"""Control Center staff accounts.

The Control Center used to have a single environment-based admin
(``SUPER_ADMIN_EMAIL`` / ``SUPER_ADMIN_PASSWORD``) with no per-user record.
This table adds DB-backed staff accounts so an administrator can be created by
the ``create-admin`` CLI command, change the one-time password at first login,
and enroll TOTP MFA with one-time recovery codes.

The environment admin path still works when this table has no super admin, so
existing deployments and tests that never ran the bootstrap keep working.
"""
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class StaffUser(Base):
    __tablename__ = "staff_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(50), nullable=False, default="super_admin")
    # Which vendor team this account belongs to (finance, printing, support,
    # operations, sales, developer). NULL = owner/admin (unrestricted).
    team: Mapped[str | None] = mapped_column(String(50), nullable=True, default=None)
    # Optional employee profile shown on the team dashboard and the owner's
    # employee list. Empty for the owner and for accounts created before these
    # columns existed.
    full_name: Mapped[str] = mapped_column(String(120), nullable=False, default="", server_default="")
    title: Mapped[str] = mapped_column(String(120), nullable=False, default="", server_default="")
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    # True after create-admin / reset-admin-password: the next login must set a
    # new password before any other action.
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Fernet-encrypted base32 TOTP secret ("" until MFA setup starts).
    totp_secret: Mapped[str] = mapped_column(Text, default="", nullable=False)
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    # JSON list of bcrypt hashes of the one-time recovery codes (shown once).
    recovery_codes: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
