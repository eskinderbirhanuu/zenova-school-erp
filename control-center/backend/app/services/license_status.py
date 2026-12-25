"""The Control Center's view of a school licence.

Three callers answer the question "may this school serve its users?" — the fleet
view table, the public school heartbeat, and the mobile resolve payload. They
must never disagree, so the rule lives here once:

- a licence with no row is `unknown` (a school can be registered before its
  licence is issued, and that is not an error),
- an inactive row keeps whatever status it carries (an operator deactivated it),
- an `is_active` row past `expires_at` reads as `expired` even if nobody has run
  the expiry sweep yet — the clock is the authority, not the last sweep.
"""
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.license import License, LicenseStatus

UNKNOWN = "unknown"

# Statuses that must stop a client from using the school. `pending` is not one of
# them: an issued-but-not-yet-activated licence is an operator-side state and the
# school may still be serving its users.
LOCKED_STATUSES = frozenset({
    LicenseStatus.SUSPENDED.value,
    LicenseStatus.REVOKED.value,
    LicenseStatus.EXPIRED.value,
})

LOCK_MESSAGES = {
    LicenseStatus.SUSPENDED.value: "This school's licence is suspended. Contact the school office.",
    LicenseStatus.REVOKED.value: "This school's licence has been revoked. Contact the school office.",
    LicenseStatus.EXPIRED.value: "This school's licence has expired. Contact the school office.",
}


def status_of(license_row: License | None) -> str:
    """Effective status for a single (possibly missing) licence row."""
    if license_row is None:
        return UNKNOWN
    if not license_row.is_active:
        return license_row.status.value
    expires = license_row.expires_at
    if expires is not None:
        # Seeded rows can carry a naive timestamp; compare in UTC rather than
        # raising on an aware/naive mismatch.
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires:
            return LicenseStatus.EXPIRED.value
    return license_row.status.value


def latest_by_customer(db: Session, customer_ids: list[int]) -> dict[int, License]:
    """Newest licence per customer, in one query (list endpoints need N rows)."""
    if not customer_ids:
        return {}
    rows = (
        db.query(License)
        .filter(License.customer_id.in_(customer_ids))
        .order_by(License.customer_id.asc(), License.id.desc())
        .all()
    )
    latest: dict[int, License] = {}
    for row in rows:
        latest.setdefault(row.customer_id, row)
    return latest


def statuses_for(db: Session, customer_ids: list[int]) -> dict[int, str]:
    """Effective status per customer, for pages that render many schools."""
    return {
        customer_id: status_of(license_row)
        for customer_id, license_row in latest_by_customer(db, customer_ids).items()
    }


def status_for(db: Session, customer_id: int) -> str:
    return status_of(latest_by_customer(db, [customer_id]).get(customer_id))


def is_locked(status: str) -> bool:
    return status in LOCKED_STATUSES


def lock_message(status: str) -> str | None:
    return LOCK_MESSAGES.get(status)
