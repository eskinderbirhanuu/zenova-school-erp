"""Timezone helpers — single source of truth for DB-datetime comparisons.

Columns stored via ``DateTime`` (no timezone) come back from Postgres as
**naive** datetimes, while ``datetime.now(UTC)`` is **aware**. Comparing the
two raises ``TypeError: can't compare offset-naive and offset-aware
datetimes`` — which surfaces as an HTTP 500 at runtime (seen in
``scan_nfc`` expired-card handling and the license validator before those
were fixed).

Rule: any Python-side comparison between a DB datetime and "now" must run
the DB value through :func:`as_utc` first (or compare against :func:`utc_now`
with both sides normalized).
"""
from datetime import UTC, datetime


def as_utc(value: datetime | None) -> datetime | None:
    """Return ``value`` as an aware UTC datetime (naive input assumed UTC)."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


def utc_now() -> datetime:
    """Current time as an aware UTC datetime."""
    return datetime.now(UTC)


def is_past(value: datetime | None) -> bool:
    """True when ``value`` (naive-UTC or aware) is strictly before now."""
    if value is None:
        return False
    return as_utc(value) < utc_now()
