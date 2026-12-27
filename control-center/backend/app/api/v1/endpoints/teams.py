"""Team portals — one landing endpoint per vendor team, least privilege.

Every endpoint asks `team_allows(team, permission)` before it reads anything;
the matrix lives in `app/core/team_permissions.py` and is covered by
`tests/test_team_portals.py` (team x endpoint -> allowed/denied).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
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


def _require_owner(payload: dict = Depends(verify_token), db: Session = Depends(get_db)) -> StaffUser:
    """Only the owner team may manage staff accounts."""
    user = _caller(db, payload)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown account")
    if not tp.is_owner(user.team):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner only")
    return user


class StaffCreateBody(BaseModel):
    email: str
    team: str


class StaffPatchBody(BaseModel):
    team: str | None = None
    is_active: bool | None = None


def _staff_row(u: StaffUser) -> dict:
    return {
        "id": u.id,
        "email": u.email,
        "team": tp.normalise_team(u.team) or "owner",
        "is_active": bool(u.is_active),
        "mfa_enabled": bool(u.totp_enabled),
        "must_change_password": bool(u.must_change_password),
    }


@router.get("/staff")
def list_staff(db: Session = Depends(get_db), actor: StaffUser = Depends(_require_owner)):
    rows = db.query(StaffUser).order_by(StaffUser.email).all()
    return {"items": [_staff_row(u) for u in rows]}


@router.post("/staff", status_code=status.HTTP_201_CREATED)
def create_staff(body: StaffCreateBody, db: Session = Depends(get_db), actor: StaffUser = Depends(_require_owner)):
    from app.services import admin_auth
    from app.services.audit import record_audit

    try:
        user, password = admin_auth.create_team_user(db, body.email, body.team)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc))
    record_audit(db, "staff.create", "staff_user", user.id, detail=f"team={body.team}", actor=actor.email)
    db.commit()
    # The one-time password is returned once, exactly like the CLI does.
    return {**_staff_row(user), "one_time_password": password}


@router.patch("/staff/{staff_id}")
def update_staff(staff_id: int, body: StaffPatchBody, db: Session = Depends(get_db),
                 actor: StaffUser = Depends(_require_owner)):
    from app.services.audit import record_audit

    user = db.query(StaffUser).filter(StaffUser.id == staff_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="Staff account not found")
    if user.email == actor.email and body.is_active is False:
        raise HTTPException(status_code=400, detail="You cannot disable your own account")
    changed = []
    if body.team is not None:
        normalised = tp.normalise_team(body.team)
        if normalised is not None and normalised not in tp.TEAMS:
            raise HTTPException(status_code=400, detail=f"Unknown team: {body.team}")
        user.team = normalised
        changed.append(f"team={normalised or 'owner'}")
    if body.is_active is not None:
        user.is_active = body.is_active
        changed.append(f"active={body.is_active}")
    record_audit(db, "staff.update", "staff_user", user.id, detail=", ".join(changed), actor=actor.email)
    db.commit()
    db.refresh(user)
    return _staff_row(user)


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


def _customer_names(db: Session) -> dict[int, str]:
    return {row.id: row.name for row in db.query(Customer.id, Customer.name).all()}


def _iso(value) -> str | None:
    return value.isoformat() if value else None


def _license_rows(db: Session, names: dict[int, str]) -> list[dict]:
    rows = db.query(License).order_by(License.expires_at.asc()).all()
    return [
        {
            "id": lic.id,
            "customer": names.get(lic.customer_id, f"#{lic.customer_id}"),
            "license_key": lic.license_key,
            "license_type": lic.license_type.value if hasattr(lic.license_type, "value") else str(lic.license_type),
            "status": lic.status.value if hasattr(lic.status, "value") else str(lic.status),
            "plan": lic.plan,
            "seats": lic.seats,
            "expires_at": _iso(lic.expires_at),
        }
        for lic in rows
    ]


def _renewals(db: Session, names: dict[int, str], within_days: int = 30) -> list[dict]:
    """Licences that expire inside the window — finance works off this list."""
    from datetime import datetime, timedelta

    cutoff = datetime.utcnow() + timedelta(days=within_days)
    rows = (
        db.query(License)
        .filter(License.expires_at <= cutoff, License.is_active.is_(True))
        .order_by(License.expires_at.asc())
        .all()
    )
    return [
        {
            "customer": names.get(lic.customer_id, f"#{lic.customer_id}"),
            "license_key": lic.license_key,
            "expires_at": _iso(lic.expires_at),
        }
        for lic in rows
    ]


def _fleet_rows(db: Session) -> list[dict]:
    """Each school with its most recent heartbeat — the operations view."""
    rows = []
    for customer in db.query(Customer).order_by(Customer.name).all():
        hb = (
            db.query(Heartbeat)
            .filter(Heartbeat.customer_id == customer.id)
            .order_by(Heartbeat.recorded_at.desc())
            .first()
        )
        rows.append(
            {
                "customer": customer.name,
                "school_code": customer.school_code,
                "is_active": bool(customer.is_active),
                "version": hb.version if hb else customer.version,
                "last_seen_at": _iso(customer.last_seen_at),
                "db_status": hb.db_status if hb else None,
                "redis_status": hb.redis_status if hb else None,
                "disk_percent": hb.disk_percent if hb else None,
            }
        )
    return rows


@router.get("/finance/summary")
def finance_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_FINANCE_VIEW, "finance"))):
    c = _counts(db)
    names = _customer_names(db)
    return {
        "team": "finance",
        "customers": c["customers"],
        "licenses": c["licenses"],
        # Real rows: there is no invoice table yet, so the finance team works from
        # the issue ledger (licences) and the renewal window.
        "invoices": _license_rows(db, names),
        "overdue": _renewals(db, names),
    }


@router.get("/printing/summary")
def printing_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    return {"team": "printing", "queue": [], "note": "Print jobs are not recorded in the Control Center yet"}


@router.get("/support/summary")
def support_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SUPPORT_VIEW, "support"))):
    c = _counts(db)
    return {
        "team": "support",
        "customers": c["customers"],
        "tickets": [],
        "schools": [row["customer"] for row in _fleet_rows(db)],
        "note": "Support tickets are not modelled yet; the school list is live",
    }


@router.get("/operations/summary")
def operations_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_OPS_VIEW, "operations"))):
    c = _counts(db)
    return {"team": "operations", "heartbeats": c["heartbeats"], "fleet": _fleet_rows(db)}


@router.get("/sales/summary")
def sales_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    from datetime import datetime, timedelta

    c = _counts(db)
    licensed = {row.customer_id for row in db.query(License.customer_id).all()}
    cutoff = datetime.utcnow() - timedelta(days=90)
    leads = [
        {"customer": row.name, "school_code": row.school_code, "created_at": _iso(row.created_at)}
        for row in db.query(Customer).order_by(Customer.created_at.desc()).all()
        if row.id not in licensed or (row.created_at and row.created_at >= cutoff)
    ]
    return {"team": "sales", "customers": c["customers"], "leads": leads}


@router.get("/developer/summary")
def developer_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_DEV_VIEW, "developer"))):
    c = _counts(db)
    return {"team": "developer", "customers": c["customers"], "licenses": c["licenses"], "read_only": True}
