"""Teams hub, Director (executive, read-only) and Manager (operations oversight).

Kept beside `teams.py` (same `/team` prefix) so the original portals file stays
readable. Every endpoint asks `team_allows(team, permission)` through the same
`_require` dependency factory as the other portals, and `tests/test_team_portals.py`
walks the whole matrix.
"""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.v1.endpoints.teams import (
    _customer_names,
    _enum_value,
    _fleet_rows,
    _incident_row,
    _invoice_row,
    _is_env_admin,
    _print_row,
    _renewals,
    _require,
    _caller,
    verify_token,
)
from app.core import team_permissions as tp
from app.database import get_db
from app.models.customer import Customer
from app.models.finance import Invoice, Payment
from app.models.heartbeat import Heartbeat
from app.models.license import License
from app.models.operations import Incident, PrintJob
from app.models.sales import Lead, LicenceRequest
from app.models.staff import StaffUser
from app.models.support import Ticket
from app.services.audit import record_audit

router = APIRouter(prefix="/team")


def _paid_by_invoice(db: Session) -> dict[int, float]:
    paid: dict[int, float] = {}
    for payment in db.query(Payment).all():
        paid[payment.invoice_id] = paid.get(payment.invoice_id, 0.0) + float(payment.amount or 0)
    return paid


def _team_numbers(db: Session) -> dict[str, dict]:
    """Three live numbers and one badge count per team, from the real tables."""
    from app.api.v1.endpoints.teams import _invoice_status

    today = date.today()
    names = _customer_names(db)

    invoices = db.query(Invoice).all()
    paid = _paid_by_invoice(db)
    billed = round(sum(float(i.amount or 0) for i in invoices), 2)
    collected = round(sum(paid.values()), 2)
    overdue = sum(1 for i in invoices if _invoice_status(i, paid.get(i.id, 0.0), today) == "overdue")

    jobs = db.query(PrintJob).all()
    j_queued = sum(1 for j in jobs if j.status == "queued")
    j_printing = sum(1 for j in jobs if j.status == "printing")
    j_done = sum(1 for j in jobs if j.status == "done")

    tickets = db.query(Ticket).all()
    t_open = sum(1 for t in tickets if t.status == "open")
    t_progress = sum(1 for t in tickets if t.status == "in_progress")
    t_done = sum(1 for t in tickets if t.status in ("resolved", "closed"))

    incidents = db.query(Incident).all()
    i_open = sum(1 for i in incidents if i.status == "open")
    i_investigating = sum(1 for i in incidents if i.status == "investigating")

    leads = db.query(Lead).all()
    pending_requests = sum(1 for r in db.query(LicenceRequest).all() if r.status == "pending")

    fleet = _fleet_rows(db)
    degraded = sum(
        1 for row in fleet
        if (row.get("db_status") not in (None, "ok")) or (row.get("redis_status") not in (None, "ok"))
    )
    versions = {row.get("version") or "unknown" for row in fleet}

    customers = db.query(Customer).all()
    licences = db.query(License).all()
    statuses = [_enum_value(l.status).lower() for l in licences]

    return {
        "finance": {
            "numbers": {"billed": billed, "collected": collected, "outstanding": round(billed - collected, 2)},
            "badge": overdue,
        },
        "printing": {
            "numbers": {"queued": j_queued, "printing": j_printing, "done": j_done},
            "badge": j_queued + j_printing,
        },
        "support": {
            "numbers": {"open_tickets": t_open, "in_progress": t_progress, "resolved": t_done},
            "badge": t_open,
        },
        "operations": {
            "numbers": {
                "open_incidents": i_open,
                "investigating": i_investigating,
                "heartbeats": db.query(func.count(Heartbeat.id)).scalar() or 0,
            },
            "badge": i_open + i_investigating,
        },
        "sales": {
            "numbers": {
                "leads": sum(1 for l in leads if l.stage == "lead"),
                "trials": sum(1 for l in leads if l.stage == "trial"),
                "paid": sum(1 for l in leads if l.stage == "paid"),
            },
            "badge": pending_requests,
        },
        "developer": {
            "numbers": {"degraded_schools": degraded, "versions_in_field": len(versions),
                        "schools": len(customers)},
            "badge": degraded,
        },
        "director": {
            "numbers": {
                "active_schools": sum(1 for c in customers if c.is_active),
                "active_licenses": statuses.count("active"),
                "expiring_30_days": len(_renewals(db, names, 30)),
            },
            "badge": len(_renewals(db, names, 30)),
        },
        "manager": {
            "numbers": {
                "pending_requests": pending_requests,
                "open_tickets": t_open + t_progress,
                "queued_print_jobs": j_queued,
            },
            "badge": pending_requests,
        },
    }


@router.get("/overview")
def teams_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    """Teams hub data: one card per team with three live numbers (owner only)."""
    user = _caller(db, payload)
    if user is None and not _is_env_admin(payload):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown account")
    if user is not None and not tp.is_owner(user.team):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner only")
    numbers = _team_numbers(db)
    return {
        "teams": [
            {"key": key, "title": tp.TEAM_TITLES.get(key, key), **numbers.get(key, {"numbers": {}, "badge": 0})}
            for key in tp.TEAM_ORDER
        ],
        "order": list(tp.TEAM_ORDER),
    }


# ── Director: read-only executive overview (no writes, no license keys) ────
@router.get("/director/summary")
def director_summary(db: Session = Depends(get_db),
                     _u: StaffUser | None = Depends(_require(tp.PERM_EXEC_VIEW, "director"))):
    names = _customer_names(db)
    customers = db.query(Customer).all()
    licences = db.query(License).all()
    statuses = [_enum_value(l.status).lower() for l in licences]

    today = date.today()
    rows = [_invoice_row(db, inv, names, today) for inv in db.query(Invoice).all()]
    billed = round(sum(r["amount"] for r in rows), 2)
    collected = round(sum(r["paid"] for r in rows), 2)

    fleet = _fleet_rows(db)
    versions: dict[str, int] = {}
    for row in fleet:
        key = row.get("version") or "unknown"
        versions[key] = versions.get(key, 0) + 1

    numbers = _team_numbers(db)
    print_failed = sum(1 for j in db.query(PrintJob).all() if j.status == "failed")
    return {
        "team": "director",
        "read_only": True,
        "schools": {
            "total": len(customers),
            "active": sum(1 for c in customers if c.is_active),
            "inactive": sum(1 for c in customers if not c.is_active),
        },
        "licenses": {
            "total": len(licences),
            "active": statuses.count("active"),
            "suspended": statuses.count("suspended"),
            "expired": statuses.count("expired"),
            "pending": statuses.count("pending"),
            "expiring_30_days": len(_renewals(db, names, 30)),
        },
        "revenue": {
            "billed": billed,
            "collected": collected,
            "outstanding": round(billed - collected, 2),
            "currency": rows[0]["currency"] if rows else "ETB",
        },
        "outstanding_invoices": [r for r in rows if r["status"] != "paid"],
        "support": numbers["support"]["numbers"],
        "print_backlog": {
            "queued": numbers["printing"]["numbers"]["queued"],
            "printing": numbers["printing"]["numbers"]["printing"],
            "failed": print_failed,
        },
        "incidents": numbers["operations"]["numbers"],
        "version_adoption": versions,
        "expiring_licenses": _renewals(db, names, 30),
        "fleet": fleet,
        "generated_at": date.today().isoformat(),
    }


# ── Manager: operations oversight + audited assignments ────────────────────
class AssignBody(BaseModel):
    assigned_to: str


def _brief_ticket(ticket: Ticket, names: dict[int, str]) -> dict:
    return {
        "id": ticket.id,
        "school": names.get(ticket.customer_id, f"#{ticket.customer_id}") if ticket.customer_id else "",
        "subject": ticket.subject,
        "status": ticket.status,
        "priority": ticket.priority,
        "assigned_to": ticket.assigned_to,
        "created_at": ticket.created_at.isoformat() if ticket.created_at else None,
    }


@router.get("/manager/summary")
def manager_summary(db: Session = Depends(get_db),
                    _u: StaffUser | None = Depends(_require(tp.PERM_MGMT_VIEW, "manager"))):
    names = _customer_names(db)
    tickets = db.query(Ticket).order_by(Ticket.id.desc()).all()
    jobs = db.query(PrintJob).order_by(PrintJob.id.desc()).all()

    approvals = [
        {"id": r.id, "lead_id": r.lead_id, "plan": r.plan, "seats": r.seats, "months": r.months,
         "status": r.status, "requested_by": r.requested_by,
         "created_at": r.created_at.isoformat() if r.created_at else None}
        for r in db.query(LicenceRequest).order_by(LicenceRequest.id.desc()).all()
        if r.status == "pending"
    ]

    workload: list[dict] = []
    for staff in db.query(StaffUser).order_by(StaffUser.email).all():
        team = tp.normalise_team(staff.team)
        if team is None:
            continue
        workload.append({
            "staff_email": staff.email,
            "full_name": getattr(staff, "full_name", "") or "",
            "team": team,
            "open_tickets": sum(1 for t in tickets
                                if t.assigned_to == staff.email and t.status in ("open", "in_progress")),
            "print_jobs": sum(1 for j in jobs
                              if (getattr(j, "assigned_to", "") or "") == staff.email
                              and j.status in ("queued", "printing")),
        })

    return {
        "team": "manager",
        "approvals": approvals,
        "tickets": [_brief_ticket(t, names) for t in tickets if t.status in ("open", "in_progress")],
        "print_jobs": [_print_row(db, j, names) for j in jobs if j.status in ("queued", "printing")],
        "workload": workload,
        "incidents": [_incident_row(i, names) for i in db.query(Incident).order_by(Incident.id.desc()).all()
                      if i.status != "resolved"],
    }


@router.patch("/manager/tickets/{ticket_id}/assign")
def manager_assign_ticket(ticket_id: int, body: AssignBody, db: Session = Depends(get_db),
                          user: StaffUser | None = Depends(_require(tp.PERM_MGMT_ACT, "manager"))):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    target = (body.assigned_to or "").strip()
    if not target:
        raise HTTPException(status_code=422, detail="assigned_to is required")
    ticket.assigned_to = target
    db.commit()
    db.refresh(ticket)
    record_audit(db, "manager.ticket.assign", "ticket", ticket.id, detail=f"assigned_to={target}",
                 actor=getattr(user, "email", "") or "owner")
    db.commit()
    return _brief_ticket(ticket, _customer_names(db))


@router.patch("/manager/print-jobs/{job_id}/assign")
def manager_assign_print_job(job_id: int, body: AssignBody, db: Session = Depends(get_db),
                             user: StaffUser | None = Depends(_require(tp.PERM_MGMT_ACT, "manager"))):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Print job not found")
    target = (body.assigned_to or "").strip()
    if not target:
        raise HTTPException(status_code=422, detail="assigned_to is required")
    job.assigned_to = target
    db.commit()
    db.refresh(job)
    record_audit(db, "manager.print_job.assign", "print_job", job.id, detail=f"assigned_to={target}",
                 actor=getattr(user, "email", "") or "owner")
    db.commit()
    return _print_row(db, job, _customer_names(db))
