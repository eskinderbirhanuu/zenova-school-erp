"""Team portals — one landing endpoint per vendor team, least privilege.

Every endpoint asks `team_allows(team, permission)` before it reads anything;
the matrix lives in `app/core/team_permissions.py` and is covered by
`tests/test_team_portals.py` (team x endpoint -> allowed/denied).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import verify_token
from app.core import team_permissions as tp
from app.database import get_db
from app.models.customer import Customer
from app.models.heartbeat import Heartbeat
from app.models.license import License
from app.models.staff import StaffUser

router = APIRouter(prefix="/team")


def _caller(db: Session, payload: dict) -> StaffUser | None:
    email = payload.get("email")
    if not email:
        return None
    return db.query(StaffUser).filter(StaffUser.email == email).first()


def _require(permission: str, requested_team: str | None = None):
    """Dependency factory: caller must hold the permission (and belong to the team)."""

    def check(payload: dict = Depends(verify_token), db: Session = Depends(get_db)) -> StaffUser:
        user = _caller(db, payload)
        if user is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown account")
        if not tp.team_allows(user.team, permission):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for your team")
        if requested_team is not None and not tp.is_owner(user.team):
            if tp.normalise_team(user.team) != tp.normalise_team(requested_team):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for your team")
        return user

    return check


@router.get("/me")
def team_me(payload: dict = Depends(verify_token), db: Session = Depends(get_db)):
    """Who am I, which team, and what may I open."""
    user = _caller(db, payload)
    team = tp.normalise_team(user.team) if user is not None else None
    return {
        "email": user.email if user is not None else payload.get("email"),
        "team": team or "owner",
        "is_owner": tp.is_owner(team),
        "permissions": sorted(tp.permissions_for(team)),
        "teams": sorted(tp.TEAMS),
    }


def _counts(db: Session) -> dict:
    customers = db.query(func.count(Customer.id)).scalar() or 0
    licenses = db.query(func.count(License.id)).scalar() or 0
    heartbeats = db.query(func.count(Heartbeat.id)).scalar() or 0
    return {"customers": customers, "licenses": licenses, "heartbeats": heartbeats}


@router.get("/finance/summary")
def finance_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_FINANCE_VIEW, "finance"))):
    c = _counts(db)
    return {"team": "finance", "customers": c["customers"], "licenses": c["licenses"], "invoices": [], "overdue": []}


@router.get("/printing/summary")
def printing_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    return {"team": "printing", "queue": [], "note": "No print jobs recorded yet"}


@router.get("/support/summary")
def support_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SUPPORT_VIEW, "support"))):
    c = _counts(db)
    return {"team": "support", "customers": c["customers"], "tickets": [], "note": "Tickets are not modelled yet"}


@router.get("/operations/summary")
def operations_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_OPS_VIEW, "operations"))):
    c = _counts(db)
    return {"team": "operations", "heartbeats": c["heartbeats"], "fleet": []}


@router.get("/sales/summary")
def sales_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    c = _counts(db)
    return {"team": "sales", "customers": c["customers"], "leads": []}


@router.get("/developer/summary")
def developer_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_DEV_VIEW, "developer"))):
    c = _counts(db)
    return {"team": "developer", "customers": c["customers"], "licenses": c["licenses"], "read_only": True}
