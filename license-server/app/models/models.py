import json
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, Float, Integer, Text, Numeric
from app.database import Base
import enum


def _parse_features(raw):
    """JSON text -> dict (None when unset/unreadable = legacy, all allowed)."""
    if not raw:
        return None
    try:
        value = json.loads(raw) if isinstance(raw, str) else raw
    except (ValueError, TypeError):
        return None
    return value if isinstance(value, dict) else None


class SchoolTier(str, enum.Enum):
    TRIAL = "trial"
    STANDARD = "standard"
    PROFESSIONAL = "professional"
    ENTERPRISE = "enterprise"


class LicenseStatus(str, enum.Enum):
    ACTIVE = "active"
    EXPIRED = "expired"
    SUSPENDED = "suspended"
    REVOKED = "revoked"


class School(Base):
    __tablename__ = "schools"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=False, unique=True)
    password_hash = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    address = Column(Text, nullable=True)
    city = Column(String(100), nullable=True)
    country = Column(String(100), nullable=True)
    tier = Column(String(50), default=SchoolTier.TRIAL.value)
    is_active = Column(Boolean, default=True)
    registered_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    last_sync_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class SchoolLicense(Base):
    __tablename__ = "school_licenses"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), nullable=False, index=True)
    school_code = Column(String(255), nullable=True, index=True,
                         comment="Public school code (e.g. AAMA-001) the license is bound to. "
                                 "Enables wrong-school rejection on school-verify.")
    school_name = Column(String(255), nullable=True,
                         comment="School name as registered in the Control Center, so the "
                                 "school installer can create its school record from the licence.")
    plan = Column(String(50), nullable=True,
                  comment="Plan name recorded in the Control Center (standard, premium, ...).")
    features = Column(Text, nullable=True,
                      comment="JSON feature entitlements issued with the plan, e.g. "
                              "{\"qr\": true, \"nfc\": false, \"id_card\": false, \"import\": true}. "
                              "NULL means legacy (all features enabled).")
    key = Column(String(255), unique=True, nullable=False, index=True)
    license_type = Column(String(50), nullable=False)
    status = Column(String(50), default=LicenseStatus.ACTIVE.value)
    valid_from = Column(DateTime, nullable=False)
    valid_until = Column(DateTime, nullable=True)
    max_users = Column(Integer, default=100)
    max_branches = Column(Integer, default=1)
    machine_fingerprint = Column(String(128), nullable=True)
    last_verified_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            "id": self.id,
            "school_id": self.school_id,
            "school_code": self.school_code,
            "school_name": self.school_name,
            "key": self.key[:8] + "...",
            "license_type": self.license_type,
            "plan": self.plan,
            "features": _parse_features(self.features),
            "status": self.status,
            "valid_from": self.valid_from.isoformat() if self.valid_from else None,
            "valid_until": self.valid_until.isoformat() if self.valid_until else None,
            "max_users": self.max_users,
            "max_branches": self.max_branches,
            "last_verified_at": self.last_verified_at.isoformat() if self.last_verified_at else None,
        }


class Subscription(Base):
    __tablename__ = "subscriptions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), nullable=False, index=True)
    tier = Column(String(50), nullable=False)
    amount = Column(Numeric(15, 2), nullable=False)
    currency = Column(String(3), default="ETB")
    interval = Column(String(20), default="monthly")
    start_date = Column(DateTime, nullable=False)
    end_date = Column(DateTime, nullable=True)
    auto_renew = Column(Boolean, default=True)
    payment_method = Column(String(50), nullable=True)
    status = Column(String(20), default="active")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class MonitoringEvent(Base):
    __tablename__ = "monitoring_events"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    school_id = Column(String(36), nullable=False, index=True)
    event_type = Column(String(50), nullable=False)
    payload = Column(Text, nullable=True)
    reported_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class LicenseAuditEvent(Base):
    """Immutable audit trail of license state transitions.

    Records issue / activate / suspend / revoke / renew / auto-expiry so the
    lifecycle can be reconstructed; never updated or deleted in normal use.
    """

    __tablename__ = "license_audit_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    license_key = Column(String(255), nullable=False, index=True)
    license_id = Column(String(36), nullable=True, index=True)
    action = Column(String(50), nullable=False)
    previous_status = Column(String(50), nullable=True)
    new_status = Column(String(50), nullable=True)
    actor = Column(String(255), nullable=True)
    detail = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))


class HeartbeatEvent(Base):
    __tablename__ = "heartbeat_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    school_code = Column(String(255), nullable=False, index=True)
    server_id = Column(String(255), nullable=False)
    version = Column(String(50), nullable=True)
    license_key = Column(String(255), nullable=True)
    reported_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
