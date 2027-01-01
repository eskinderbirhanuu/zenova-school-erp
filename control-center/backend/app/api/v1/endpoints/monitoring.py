from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.api.v1.endpoints.auth import require_owner
from app.database import get_db
from app.models.customer import Customer
from app.models.license import License, LicenseStatus
from app.models.heartbeat import Heartbeat
from app.schemas.monitoring import HeartbeatRequest, HeartbeatResponse

router = APIRouter()

# A deployed school reports hourly (the school backend's HEARTBEAT_INTERVAL_HOURS
# is 1), so the five-minute window this dashboard used to apply counted every
# healthy school as offline. Two intervals give one missed beat of slack before
# a school reads as offline.
PRESENCE_WINDOW = timedelta(hours=2)


@router.post("/heartbeat", response_model=HeartbeatResponse)
def record_heartbeat(data: HeartbeatRequest, db: Session = Depends(get_db), _admin: dict = Depends(require_owner)):
    hb = Heartbeat(**data.model_dump())
    db.add(hb)
    customer = db.query(Customer).filter(Customer.id == data.customer_id).first()
    if customer and data.version != customer.version:
        customer.version = data.version
    db.commit()
    return HeartbeatResponse(status="ok")

@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), _admin: dict = Depends(require_owner)):
    total_customers = db.query(Customer).count()
    # Same rule as app/services/license_status.py: a licence counts as active
    # only while it is active, not deactivated, and not past its expiry. Counting
    # rows with is_active=True showed expired licences as active.
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    active_licenses = db.query(License).filter(
        License.is_active.is_(True),
        License.status == LicenseStatus.ACTIVE,
        License.expires_at > now_naive,
    ).count()
    # Presence comes from each school's own report (customers.last_seen_at, written
    # by the public heartbeat): the only writer of heartbeat rows used to be an
    # admin-authenticated endpoint a deployed school has no credentials for.
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - PRESENCE_WINDOW
    online_now = db.query(Customer).filter(
        Customer.last_seen_at.isnot(None),
        Customer.last_seen_at >= cutoff,
    ).count()
    return {
        "total_customers": total_customers,
        "active_licenses": active_licenses,
        "online_now": online_now,
        "online_window_minutes": int(PRESENCE_WINDOW.total_seconds() // 60),
    }

@router.get("/schools")
def fleet_schools(db: Session = Depends(get_db), _admin: dict = Depends(require_owner)):
    """Per-school drill-down for the operator's fleet view: presence, version, last heartbeat.

    Presence uses the same two-hour window as `/dashboard`, so the list and the
    headline count can never disagree about who is online.
    """
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - PRESENCE_WINDOW
    customers = db.query(Customer).order_by(Customer.name.asc()).all()
    schools = [
        {
            "id": c.id,
            "name": c.name,
            "school_code": c.school_code,
            "version": c.version or "",
            "is_active": bool(c.is_active),
            # Labelled UTC on the wire — a naive timestamp would be read as
            # local time and shift every relative reading.
            "last_seen_at": c.last_seen_at.isoformat() + "+00:00" if c.last_seen_at else None,
            "online": bool(c.last_seen_at and c.last_seen_at >= cutoff),
        }
        for c in customers
    ]
    return {
        "online_window_minutes": int(PRESENCE_WINDOW.total_seconds() // 60),
        "schools": schools,
    }


@router.get("/heartbeats/{customer_id}")
def customer_heartbeats(customer_id: int, limit: int = 100, db: Session = Depends(get_db), _admin: dict = Depends(require_owner)):
    return db.query(Heartbeat).filter(
        Heartbeat.customer_id == customer_id
    ).order_by(Heartbeat.recorded_at.desc()).limit(limit).all()
