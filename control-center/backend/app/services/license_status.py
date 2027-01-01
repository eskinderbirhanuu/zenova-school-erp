"""Effective licence state for the Control Center — one rule for every surface.

The ``licenses`` table stores what an operator last set (``status``) plus a
boolean ``is_active`` and an expiry timestamp. That stored copy goes stale: a
row still marked ``active`` is really expired once ``expires_at`` passes, and
a row deactivated through the legacy endpoint keeps ``status = active`` with
``is_active = false``.

The licence server refuses all of those, so every Control Center page that
shows a school's licence state (fleet list, public resolve/heartbeat, licence
responses) derives it here instead of reading ``status`` directly.
"""
from datetime import UTC, datetime

from app.models.license import License

UNKNOWN = "unknown"
ACTIVE = "active"
EXPIRED = "expired"
SUSPENDED = "suspended"
REVOKED = "revoked"
PENDING = "pending"

# States a school cannot use: the mobile app refuses to resolve the school and
# the heartbeat tells it to lock down.
LOCKED_STATUSES = frozenset({SUSPENDED, REVOKED, EXPIRED})

_LOCK_MESSAGES = {
    EXPIRED: "License has expired.",
    SUSPENDED: "License is suspended.",
    REVOKED: "License is revoked.",
}


def _normalise(status) -> str:
    """Enum member, enum value or plain string -> lower-case status name."""
    if status is None:
        return UNKNOWN
    value = getattr(status, "value", status)
    text = str(value).strip().lower()
    return text or UNKNOWN


def _as_utc(value: datetime) -> datetime:
    """Naive datetimes from SQLite are UTC; aware ones are converted to UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _is_expired(expires_at, now: datetime | None = None) -> bool:
    if not isinstance(expires_at, datetime):
        return False
    return _as_utc(expires_at) < (now or datetime.now(UTC))


def status_of(licence, now: datetime | None = None) -> str:
    """Effective status of a licence row (ORM object or LicenseResponse).

    Order of precedence: revoked, suspended, deactivated (is_active false),
    expired on the clock, otherwise the stored status.
    """
    if licence is None:
        return UNKNOWN
    raw = _normalise(getattr(licence, "status", None))
    if raw == REVOKED:
        return REVOKED
    if raw == SUSPENDED:
        return SUSPENDED
    if getattr(licence, "is_active", True) is False:
        # Legacy deactivate leaves status=active with is_active=false.
        return SUSPENDED if raw in (ACTIVE, PENDING, UNKNOWN) else raw
    if _is_expired(getattr(licence, "expires_at", None), now):
        return EXPIRED
    return raw


def _latest_licence_for(db, customer_id: int):
    return (
        db.query(License)
        .filter(License.customer_id == customer_id)
        .order_by(License.created_at.desc(), License.id.desc())
        .first()
    )


def status_for(db, customer_id: int, now: datetime | None = None) -> str:
    """Effective status of a school's current (most recent) licence."""
    return status_of(_latest_licence_for(db, customer_id), now)


def statuses_for(db, customer_ids, now: datetime | None = None) -> dict[int, str]:
    """Effective status of many schools with one query (fleet table)."""
    ids = list(customer_ids)
    if not ids:
        return {}
    rows = (
        db.query(License)
        .filter(License.customer_id.in_(ids))
        .order_by(License.created_at.desc(), License.id.desc())
        .all()
    )
    latest: dict[int, object] = {}
    for row in rows:
        # Rows arrive newest first, so the first row per customer wins.
        latest.setdefault(row.customer_id, row)
    return {cid: status_of(latest.get(cid), now) for cid in ids}


def is_locked(status: str) -> bool:
    """True when the licence state must stop a school from being used."""
    return _normalise(status) in LOCKED_STATUSES


def lock_message(status: str) -> str:
    """Operator-facing explanation for a locked licence state."""
    key = _normalise(status)
    return _LOCK_MESSAGES.get(key, f"License is {key}.")
