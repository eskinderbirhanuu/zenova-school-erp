import uuid
from datetime import UTC, datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import relationship

from app.database import Base

PASSWORD_HISTORY_LIMIT = 5  # prevent reuse of last 5 passwords


class PasswordHistory(Base):
    __tablename__ = "password_history"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="password_history")


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(255), unique=True, nullable=False, index=True)
    employee_id = Column(String(50), unique=True, nullable=True, index=True, comment="Employee number for login")
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    phone = Column(String(50), nullable=True)
    photo_url = Column(String(500), nullable=True)
    national_id = Column(String(50), nullable=True)
    national_id_photo_url = Column(String(500), nullable=True)
    is_active = Column(Boolean, default=True)
    is_superuser = Column(Boolean, default=False)
    is_view_only = Column(Boolean, default=False)
    mfa_enabled = Column(Boolean, default=False)
    mfa_secret = Column(String(255), nullable=True)
    mfa_backup_codes = Column(Text, nullable=True)
    must_change_password = Column(Boolean, default=False)
    # UI audit F1-B: JSON blob of per-user appearance preferences (theme,
    # surface) so the choice follows the account across devices.
    preferences = Column(Text, nullable=True, comment="JSON per-user UI preferences (theme, surface)")
    last_login_at = Column(DateTime, nullable=True)
    role_id = Column(String(36), ForeignKey("roles.id"), nullable=True, index=True)
    school_id = Column(String(36), ForeignKey("schools.id"), nullable=True, index=True)
    branch_id = Column(String(36), ForeignKey("branches.id"), nullable=True, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(UTC))
    updated_at = Column(DateTime, default=lambda: datetime.now(UTC), onupdate=lambda: datetime.now(UTC))
    deleted_at = Column(DateTime, nullable=True)

    role = relationship("Role", back_populates="users")
    user_roles = relationship("UserRole", back_populates="user", lazy="dynamic", cascade="all, delete-orphan", foreign_keys="UserRole.user_id")
    school = relationship("School", back_populates="users", foreign_keys=[school_id])
    branch = relationship("Branch", back_populates="users")
    password_history = relationship("PasswordHistory", back_populates="user", order_by="PasswordHistory.created_at.desc()")

    @property
    def roles(self) -> list:
        if self.is_superuser:
            return []
        try:
            assignments = self.user_roles.filter_by(deleted_at=None).all()
            return [ur.role for ur in assignments if ur.role]
        except Exception:
            if self.role:
                return [self.role]
            return []

    @property
    def active_role_assignments(self):
        if self.is_superuser:
            return []
        try:
            return [ur for ur in self.user_roles.filter_by(deleted_at=None).all() if ur.role]
        except Exception:
            return []

    def get_role_names(self) -> list[str]:
        if self.is_superuser:
            return ["SUPER_ADMIN"]
        try:
            names = [r.name for r in self.roles]
            if names:
                return names
        except Exception:
            pass
        if self.role:
            return [self.role.name]
        return []

    def get_permissions(self) -> set[str]:
        from app.core.permissions import get_user_permissions
        return get_user_permissions(self)

    def can_include_deleted(self) -> bool:
        """Whether this user is allowed to see soft-deleted records."""
        if self.is_superuser:
            return True
        try:
            for r in self.roles:
                if r and r.name in ("ADMIN", "SUPER_ADMIN"):
                    return True
        except Exception:
            pass
        if self.role and self.role.name in ("ADMIN", "SUPER_ADMIN"):
            return True
        return False
