from fastapi import APIRouter, Depends
import asyncio
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require_owner
from app.database import get_db
from app.models.customer import Customer
from app.services.license_server_service import ping_license_server

router = APIRouter()

@router.get("/live")
def live():
    return {"status": "ok"}

@router.get("/ready")
def ready(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "fail"
    return {"status": "ok" if db_status == "ok" else "fail", "database": db_status}

@router.get("/services")
def services(db: Session = Depends(get_db), _admin: dict = Depends(require_owner)):
    """Service-health overview for the dashboard: database, license server
    connectivity, and demo environment status. No secrets are exposed."""
    try:
        db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "fail"

    license_server = asyncio.run(ping_license_server())

    demo_school = db.query(Customer).filter(Customer.school_code == "ETA-DEMO").first()
    demo = {
        "configured": demo_school is not None,
        "school_name": demo_school.name if demo_school else None,
        "active": bool(demo_school.is_active) if demo_school else False,
    }

    return {
        "status": "ok" if db_status == "ok" else "fail",
        "database": db_status,
        "license_server": license_server,
        "demo": demo,
    }
