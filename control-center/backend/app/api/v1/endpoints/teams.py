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


def _is_env_admin(payload: dict) -> bool:
    """The environment SUPER_ADMIN_EMAIL has no staff_users row; it is the owner."""
    from app.config import settings

    email = (payload.get("email") or "").strip().lower()
    configured = (settings.super_admin_email or "").strip().lower()
    if not email:
        return False
    return bool(configured and email == configured) or payload.get("sub") == "admin"


def _enum_value(value) -> str:
    return value.value if hasattr(value, "value") else str(value)


def _require(permission: str, requested_team: str | None = None):
    """Dependency factory: caller must hold the permission (and belong to the team)."""

    def check(payload: dict = Depends(verify_token), db: Session = Depends(get_db)) -> StaffUser | None:
        user = _caller(db, payload)
        if user is None:
            if _is_env_admin(payload):
                return None  # owner: unrestricted
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown account")
        if not tp.team_allows(user.team, permission):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for your team")
        if requested_team is not None and not tp.is_owner(user.team):
            if tp.normalise_team(user.team) != tp.normalise_team(requested_team):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for your team")
        return user

    return check


def _require_owner(payload: dict = Depends(verify_token), db: Session = Depends(get_db)) -> StaffUser | None:
    """Only the owner team may manage staff accounts."""
    user = _caller(db, payload)
    if user is None:
        if _is_env_admin(payload):
            return None  # environment super admin = owner
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown account")
    if not tp.is_owner(user.team):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner only")
    return user


class StaffCreateBody(BaseModel):
    email: str
    team: str
    full_name: str = ""
    title: str = ""


class StaffPatchBody(BaseModel):
    team: str | None = None
    is_active: bool | None = None
    full_name: str | None = None
    title: str | None = None


def _staff_row(u: StaffUser) -> dict:
    return {
        "id": u.id,
        "email": u.email,
        "team": tp.normalise_team(u.team) or "owner",
        "full_name": getattr(u, "full_name", "") or "",
        "title": getattr(u, "title", "") or "",
        "is_active": bool(u.is_active),
        "mfa_enabled": bool(u.totp_enabled),
        "must_change_password": bool(u.must_change_password),
        "last_login_at": _iso(u.last_login_at),
        "created_at": _iso(u.created_at),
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
        full_name = admin_auth.clean_profile_text(body.full_name, "Full name")
        title = admin_auth.clean_profile_text(body.title, "Job title")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    try:
        user, password = admin_auth.create_team_user(
            db, body.email, body.team, full_name=full_name, title=title
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc))
    detail = f"team={tp.normalise_team(body.team) or 'owner'}"
    if full_name:
        detail += f" name={full_name}"
    record_audit(db, "staff.create", "staff_user", user.id, detail=detail,
                 actor=getattr(actor, "email", "") or "owner")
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
    if getattr(actor, "email", None) and user.email == actor.email and body.is_active is False:
        raise HTTPException(status_code=400, detail="You cannot disable your own account")
    from app.services import admin_auth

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
    if body.full_name is not None:
        try:
            user.full_name = admin_auth.clean_profile_text(body.full_name, "Full name")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        changed.append("full_name")
    if body.title is not None:
        try:
            user.title = admin_auth.clean_profile_text(body.title, "Job title")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        changed.append("title")
    record_audit(db, "staff.update", "staff_user", user.id, detail=", ".join(changed),
                 actor=getattr(actor, "email", "") or "owner")
    db.commit()
    db.refresh(user)
    return _staff_row(user)


@router.post("/staff/{staff_id}/reset-password")
def reset_staff_password(staff_id: int, db: Session = Depends(get_db),
                         actor: StaffUser = Depends(_require_owner)):
    """Issue a new one-time password for an employee (lost-password recovery)."""
    from app.services import admin_auth
    from app.services.audit import record_audit

    user = db.query(StaffUser).filter(StaffUser.id == staff_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="Staff account not found")
    _, password = admin_auth.reset_admin_password(db, user.email)
    record_audit(db, "staff.reset_password", "staff_user", user.id,
                 detail=f"email={user.email}", actor=actor.email)
    db.commit()
    db.refresh(user)
    return {**_staff_row(user), "one_time_password": password}


@router.post("/staff/{staff_id}/reset-mfa")
def reset_staff_mfa(staff_id: int, db: Session = Depends(get_db),
                    actor: StaffUser = Depends(_require_owner)):
    """Clear MFA and recovery codes so an employee can enrol a new phone."""
    from app.services import admin_auth
    from app.services.audit import record_audit

    user = db.query(StaffUser).filter(StaffUser.id == staff_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="Staff account not found")
    admin_auth.reset_admin_mfa(db, user.email)
    record_audit(db, "staff.reset_mfa", "staff_user", user.id,
                 detail=f"email={user.email}", actor=actor.email)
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
        "team_title": tp.TEAM_TITLES.get(team) if team else "",
        "full_name": (getattr(user, "full_name", "") or "") if user is not None else "",
        "title": (getattr(user, "title", "") or "") if user is not None else "",
        "is_owner": tp.is_owner(team),
        "permissions": sorted(tp.permissions_for(team)),
        "teams": sorted(tp.TEAMS),
        "team_titles": tp.TEAM_TITLES,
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
            # never the raw key: Finance cannot read licence keys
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
            "license_id": lic.id,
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
    today = date.today()
    names = _customer_names(db)
    rows = [_invoice_row(db, inv, names, today) for inv in db.query(Invoice).order_by(Invoice.id.desc()).all()]
    billed = round(sum(r["amount"] for r in rows), 2)
    collected = round(sum(r["paid"] for r in rows), 2)
    return {
        "team": "finance",
        "customers": len(names),
        "revenue": {
            "billed": billed,
            "collected": collected,
            "outstanding": round(billed - collected, 2),
            "currency": rows[0]["currency"] if rows else "ETB",
        },
        "invoices": rows,
        "overdue": [r for r in rows if r["status"] == "overdue"],
        "renewals": {
            "30": _renewals(db, names, 30),
            "60": _renewals(db, names, 60),
            "90": _renewals(db, names, 90),
        },
    }


@router.get("/printing/summary")
def printing_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    names = _customer_names(db)
    rows = [_print_row(db, job, names) for job in db.query(PrintJob).order_by(PrintJob.id.desc()).all()]
    return {
        "team": "printing",
        "queue": [r for r in rows if r["status"] in ("queued", "printing")],
        "done": [r for r in rows if r["status"] == "done"],
        "failed": [r for r in rows if r["status"] == "failed"],
        "total": len(rows),
    }


@router.get("/support/summary")
def support_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SUPPORT_VIEW, "support"))):
    c = _counts(db)
    names = _customer_names(db)
    tickets = [_ticket_row(db, t, names) for t in db.query(Ticket).order_by(Ticket.id.desc()).all()]
    return {
        "team": "support",
        "customers": c["customers"],
        "tickets": tickets,
        "open_tickets": [t for t in tickets if t["status"] in ("open", "in_progress")],
        "schools": [row["customer"] for row in _fleet_rows(db)],
    }


@router.get("/operations/summary")
def operations_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_OPS_VIEW, "operations"))):
    c = _counts(db)
    names = _customer_names(db)
    incidents = [_incident_row(inc, names) for inc in db.query(Incident).order_by(Incident.id.desc()).all()]
    return {
        "team": "operations",
        "heartbeats": c["heartbeats"],
        "fleet": _fleet_rows(db),
        "incidents": incidents,
        "open_incidents": [i for i in incidents if i["status"] != "resolved"],
    }


@router.get("/sales/summary")
def sales_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    from datetime import datetime, timedelta

    c = _counts(db)
    licensed = {row.customer_id for row in db.query(License.customer_id).all()}
    cutoff = datetime.utcnow() - timedelta(days=90)
    prospects = [
        {"customer": row.name, "school_code": row.school_code, "created_at": _iso(row.created_at)}
        for row in db.query(Customer).order_by(Customer.created_at.desc()).all()
        if row.id not in licensed or (row.created_at and row.created_at >= cutoff)
    ]
    rows = [_lead_row(l) for l in db.query(Lead).order_by(Lead.id.desc()).all()]
    # Schools with no licence yet stay visible in the same list as "prospect" so
    # the portal does not lose the discovery view it had before leads existed.
    prospect_rows = [{**p, "stage": "prospect", "contact_name": "", "contact_email": "", "contact_phone": ""}
                     for p in prospects]
    return {
        "team": "sales",
        "customers": c["customers"],
        "leads": rows + prospect_rows,
        "pipeline": {
            "lead": [r for r in rows if r["stage"] == "lead"],
            "trial": [r for r in rows if r["stage"] == "trial"],
            "paid": [r for r in rows if r["stage"] == "paid"],
        },
        "prospects": prospects,
        "licence_requests": [_request_row(r) for r in db.query(LicenceRequest).order_by(LicenceRequest.id.desc()).all()],
    }


@router.get("/developer/summary")
def developer_summary(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_DEV_VIEW, "developer"))):
    """Read-only health: versions in the field and schools with a failing component.

    No licence keys, no signing material, no school data beyond the fleet health
    the operations team already sees.
    """
    c = _counts(db)
    fleet = _fleet_rows(db)
    versions: dict[str, int] = {}
    for row in fleet:
        version = row.get("version") or "unknown"
        versions[version] = versions.get(version, 0) + 1
    degraded = [
        row for row in fleet
        if (row.get("db_status") not in (None, "ok")) or (row.get("redis_status") not in (None, "ok"))
    ]
    return {
        "team": "developer",
        "customers": c["customers"],
        "licenses": c["licenses"],
        "heartbeats": c["heartbeats"],
        "versions": versions,
        "degraded": degraded,
        "fleet": fleet,
        "read_only": True,
    }


# ── Finance: real invoices + payments ──────────────────────────────────────
from datetime import date, timedelta  # noqa: E402

from fastapi.responses import Response  # noqa: E402

from app.models.finance import Invoice, Payment  # noqa: E402
from app.services.audit import record_audit  # noqa: E402


class InvoiceCreateBody(BaseModel):
    customer_id: int
    amount: float
    due_at: date
    currency: str = "ETB"
    issued_at: date | None = None
    notes: str = ""


class PaymentCreateBody(BaseModel):
    amount: float
    method: str = "bank"
    reference: str = ""
    paid_at: date | None = None
    notes: str = ""


def _invoice_number(db: Session) -> str:
    year = date.today().year
    existing = db.query(Invoice).all()
    return f"INV-{year}-{len(existing) + 1:04d}"


def _paid_for(db: Session, invoice_id: int) -> float:
    rows = db.query(Payment).filter(Payment.invoice_id == invoice_id).all()
    return round(sum(float(r.amount or 0) for r in rows), 2)


def _invoice_status(invoice: Invoice, paid: float, today: date) -> str:
    amount = float(invoice.amount or 0)
    if paid >= amount and amount > 0:
        return "paid"
    if paid > 0:
        return "partial"
    if invoice.due_at and invoice.due_at < today:
        return "overdue"
    return "open"


def _invoice_row(db: Session, invoice: Invoice, names: dict[int, str], today: date) -> dict:
    paid = _paid_for(db, invoice.id)
    amount = float(invoice.amount or 0)
    return {
        "id": invoice.id,
        "number": invoice.number,
        "customer_id": invoice.customer_id,
        "customer": names.get(invoice.customer_id, f"School #{invoice.customer_id}"),
        "amount": amount,
        "paid": paid,
        "balance": round(amount - paid, 2),
        "currency": invoice.currency,
        "issued_at": _iso(invoice.issued_at),
        "due_at": _iso(invoice.due_at),
        "status": _invoice_status(invoice, paid, today),
        "notes": invoice.notes,
    }


@router.get("/finance/invoices")
def finance_invoices(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_FINANCE_VIEW, "finance"))):
    names = _customer_names(db)
    today = date.today()
    rows = [_invoice_row(db, inv, names, today) for inv in db.query(Invoice).order_by(Invoice.id.desc()).all()]
    return {"team": "finance", "invoices": rows, "total": len(rows)}


@router.post("/finance/invoices", status_code=status.HTTP_201_CREATED)
def finance_create_invoice(body: InvoiceCreateBody, db: Session = Depends(get_db),
                           user: StaffUser = Depends(_require(tp.PERM_FINANCE_VIEW, "finance"))):
    customer = db.query(Customer).filter(Customer.id == body.customer_id).first()
    if customer is None:
        raise HTTPException(status_code=404, detail="School not found")
    if body.amount <= 0:
        raise HTTPException(status_code=422, detail="Amount must be greater than zero")
    invoice = Invoice(
        customer_id=body.customer_id,
        number=_invoice_number(db),
        amount=body.amount,
        currency=body.currency,
        issued_at=body.issued_at or date.today(),
        due_at=body.due_at,
        notes=body.notes,
        created_by=user.email,
    )
    db.add(invoice)
    db.commit()
    db.refresh(invoice)
    record_audit(db, "finance.invoice.create", "invoice", invoice.id,
                 detail=f"customer_id={invoice.customer_id} amount={invoice.amount} due={invoice.due_at}",
                 actor=user.email)
    db.commit()
    return _invoice_row(db, invoice, _customer_names(db), date.today())


@router.post("/finance/invoices/{invoice_id}/payments", status_code=status.HTTP_201_CREATED)
def finance_record_payment(invoice_id: int, body: PaymentCreateBody, db: Session = Depends(get_db),
                           user: StaffUser = Depends(_require(tp.PERM_FINANCE_VIEW, "finance"))):
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if body.amount <= 0:
        raise HTTPException(status_code=422, detail="Amount must be greater than zero")
    payment = Payment(
        invoice_id=invoice.id,
        customer_id=invoice.customer_id,
        amount=body.amount,
        method=body.method,
        reference=body.reference,
        paid_at=body.paid_at or date.today(),
        notes=body.notes,
        recorded_by=user.email,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    record_audit(db, "finance.payment.record", "invoice", invoice.id,
                 detail=f"customer_id={invoice.customer_id} amount={payment.amount} method={payment.method}",
                 actor=user.email)
    db.commit()
    return _invoice_row(db, invoice, _customer_names(db), date.today())


@router.get("/finance/invoices/export")
def finance_export_csv(db: Session = Depends(get_db),
                       _u: StaffUser = Depends(_require(tp.PERM_FINANCE_VIEW, "finance"))):
    import csv
    import io

    names = _customer_names(db)
    today = date.today()
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["number", "school", "amount", "paid", "balance", "currency", "issued", "due", "status"])
    for inv in db.query(Invoice).order_by(Invoice.id.desc()).all():
        row = _invoice_row(db, inv, names, today)
        writer.writerow([row["number"], row["customer"], row["amount"], row["paid"], row["balance"],
                         row["currency"], row["issued_at"], row["due_at"], row["status"]])
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="zenova-invoices.csv"'},
    )


# ── Support: real tickets + notes ──────────────────────────────────────────
from app.models.support import Ticket, TicketNote  # noqa: E402

TICKET_STATUSES = {"open", "in_progress", "resolved", "closed"}
TICKET_PRIORITIES = {"low", "normal", "high"}


class TicketCreateBody(BaseModel):
    subject: str
    body: str = ""
    customer_id: int | None = None
    priority: str = "normal"


class TicketPatchBody(BaseModel):
    status: str | None = None
    assigned_to: str | None = None
    priority: str | None = None


class TicketNoteBody(BaseModel):
    body: str


def _ticket_row(db: Session, ticket: Ticket, names: dict[int, str]) -> dict:
    notes = db.query(TicketNote).filter(TicketNote.ticket_id == ticket.id).order_by(TicketNote.id.asc()).all()
    return {
        "id": ticket.id,
        "customer_id": ticket.customer_id,
        "school": names.get(ticket.customer_id, f"#{ticket.customer_id}") if ticket.customer_id else "",
        "subject": ticket.subject,
        "body": ticket.body,
        "status": ticket.status,
        "priority": ticket.priority,
        "assigned_to": ticket.assigned_to,
        "created_by": ticket.created_by,
        "created_at": _iso(ticket.created_at),
        "updated_at": _iso(ticket.updated_at),
        "notes": [
            {"id": n.id, "body": n.body, "author": n.author, "created_at": _iso(n.created_at)}
            for n in notes
        ],
    }


@router.get("/support/tickets")
def support_tickets(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SUPPORT_VIEW, "support"))):
    names = _customer_names(db)
    rows = [_ticket_row(db, t, names) for t in db.query(Ticket).order_by(Ticket.id.desc()).all()]
    return {"team": "support", "tickets": rows, "total": len(rows)}


@router.post("/support/tickets", status_code=status.HTTP_201_CREATED)
def support_create_ticket(body: TicketCreateBody, db: Session = Depends(get_db),
                          user: StaffUser = Depends(_require(tp.PERM_SUPPORT_VIEW, "support"))):
    if not body.subject.strip():
        raise HTTPException(status_code=422, detail="Subject is required")
    if body.priority not in TICKET_PRIORITIES:
        raise HTTPException(status_code=422, detail="Unknown priority")
    if body.customer_id is not None:
        customer = db.query(Customer).filter(Customer.id == body.customer_id).first()
        if customer is None:
            raise HTTPException(status_code=404, detail="School not found")
    ticket = Ticket(
        customer_id=body.customer_id,
        subject=body.subject.strip(),
        body=body.body,
        priority=body.priority,
        created_by=user.email,
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    record_audit(db, "support.ticket.create", "ticket", ticket.id,
                 detail=f"subject={ticket.subject}", actor=user.email)
    db.commit()
    return _ticket_row(db, ticket, _customer_names(db))


@router.patch("/support/tickets/{ticket_id}")
def support_update_ticket(ticket_id: int, body: TicketPatchBody, db: Session = Depends(get_db),
                          user: StaffUser = Depends(_require(tp.PERM_SUPPORT_VIEW, "support"))):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if body.status is not None:
        if body.status not in TICKET_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status")
        ticket.status = body.status
    if body.priority is not None:
        if body.priority not in TICKET_PRIORITIES:
            raise HTTPException(status_code=422, detail="Unknown priority")
        ticket.priority = body.priority
    if body.assigned_to is not None:
        ticket.assigned_to = body.assigned_to
    db.commit()
    db.refresh(ticket)
    record_audit(db, "support.ticket.update", "ticket", ticket.id,
                 detail=f"status={ticket.status} assigned_to={ticket.assigned_to}", actor=user.email)
    db.commit()
    return _ticket_row(db, ticket, _customer_names(db))


@router.post("/support/tickets/{ticket_id}/notes", status_code=status.HTTP_201_CREATED)
def support_add_note(ticket_id: int, body: TicketNoteBody, db: Session = Depends(get_db),
                     user: StaffUser = Depends(_require(tp.PERM_SUPPORT_VIEW, "support"))):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    if not body.body.strip():
        raise HTTPException(status_code=422, detail="Note body is required")
    note = TicketNote(ticket_id=ticket.id, body=body.body.strip(), author=user.email)
    db.add(note)
    db.commit()
    db.refresh(note)
    record_audit(db, "support.ticket.note", "ticket", ticket.id, detail="note added", actor=user.email)
    db.commit()
    return _ticket_row(db, ticket, _customer_names(db))


# ── Sales: leads, pipeline, licence requests ───────────────────────────────
from app.models.sales import Lead, LicenceRequest  # noqa: E402

LEAD_STAGES = {"lead", "trial", "paid", "lost"}
REQUEST_STATUSES = {"pending", "approved", "rejected"}


class LeadCreateBody(BaseModel):
    school_name: str
    contact_name: str = ""
    contact_email: str = ""
    contact_phone: str = ""
    notes: str = ""


class LeadPatchBody(BaseModel):
    stage: str | None = None
    notes: str | None = None
    contact_name: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None


class LicenceRequestBody(BaseModel):
    plan: str = "standard"
    seats: int = 100
    months: int = 12


class LicenceDecisionBody(BaseModel):
    approve: bool
    note: str = ""


def _lead_row(lead: Lead) -> dict:
    return {
        "id": lead.id,
        "school_name": lead.school_name,
        "contact_name": lead.contact_name,
        "contact_email": lead.contact_email,
        "contact_phone": lead.contact_phone,
        "stage": lead.stage,
        "notes": lead.notes,
        "created_by": lead.created_by,
        "created_at": _iso(lead.created_at),
    }


def _request_row(req: LicenceRequest) -> dict:
    return {
        "id": req.id,
        "lead_id": req.lead_id,
        "plan": req.plan,
        "seats": req.seats,
        "months": req.months,
        "status": req.status,
        "requested_by": req.requested_by,
        "decided_by": req.decided_by,
        "decided_at": _iso(req.decided_at),
        "decision_note": req.decision_note,
        "created_at": _iso(req.created_at),
    }


@router.get("/sales/leads")
def sales_leads(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    rows = [_lead_row(l) for l in db.query(Lead).order_by(Lead.id.desc()).all()]
    return {"team": "sales", "leads": rows, "total": len(rows)}


@router.post("/sales/leads", status_code=status.HTTP_201_CREATED)
def sales_create_lead(body: LeadCreateBody, db: Session = Depends(get_db),
                      user: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    if not body.school_name.strip():
        raise HTTPException(status_code=422, detail="School name is required")
    lead = Lead(
        school_name=body.school_name.strip(),
        contact_name=body.contact_name,
        contact_email=body.contact_email,
        contact_phone=body.contact_phone,
        notes=body.notes,
        created_by=user.email,
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    record_audit(db, "sales.lead.create", "lead", lead.id, detail=f"school={lead.school_name}", actor=user.email)
    db.commit()
    return _lead_row(lead)


@router.patch("/sales/leads/{lead_id}")
def sales_update_lead(lead_id: int, body: LeadPatchBody, db: Session = Depends(get_db),
                      user: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    if body.stage is not None:
        if body.stage not in LEAD_STAGES:
            raise HTTPException(status_code=422, detail="Unknown stage")
        lead.stage = body.stage
    for field in ("notes", "contact_name", "contact_email", "contact_phone"):
        value = getattr(body, field)
        if value is not None:
            setattr(lead, field, value)
    db.commit()
    db.refresh(lead)
    record_audit(db, "sales.lead.update", "lead", lead.id, detail=f"stage={lead.stage}", actor=user.email)
    db.commit()
    return _lead_row(lead)


@router.post("/sales/leads/{lead_id}/licence-requests", status_code=status.HTTP_201_CREATED)
def sales_request_licence(lead_id: int, body: LicenceRequestBody, db: Session = Depends(get_db),
                          user: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    if body.seats <= 0 or body.months <= 0:
        raise HTTPException(status_code=422, detail="Seats and months must be positive")
    req = LicenceRequest(
        lead_id=lead.id, plan=body.plan, seats=body.seats, months=body.months,
        requested_by=user.email,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    record_audit(db, "sales.licence_request.create", "licence_request", req.id,
                 detail=f"lead_id={lead.id} plan={req.plan} seats={req.seats}", actor=user.email)
    db.commit()
    return _request_row(req)


def _require_licence_approver(payload: dict = Depends(verify_token), db: Session = Depends(get_db)) -> StaffUser:
    """Only the owner team or Finance may approve/reject a licence request."""
    user = _caller(db, payload)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown account")
    team = tp.normalise_team(user.team)
    if team is not None and team != "finance":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner or Finance only")
    return user


@router.get("/sales/licence-requests")
def sales_list_requests(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_SALES_VIEW, "sales"))):
    rows = [_request_row(r) for r in db.query(LicenceRequest).order_by(LicenceRequest.id.desc()).all()]
    return {"team": "sales", "licence_requests": rows, "total": len(rows)}


@router.patch("/sales/licence-requests/{request_id}")
def sales_decide_request(request_id: int, body: LicenceDecisionBody, db: Session = Depends(get_db),
                         user: StaffUser = Depends(_require_licence_approver)):
    req = db.query(LicenceRequest).filter(LicenceRequest.id == request_id).first()
    if req is None:
        raise HTTPException(status_code=404, detail="Licence request not found")
    if req.status != "pending":
        raise HTTPException(status_code=409, detail="Request already decided")
    from datetime import datetime as _dt

    req.status = "approved" if body.approve else "rejected"
    req.decided_by = user.email
    req.decided_at = _dt.utcnow()
    req.decision_note = body.note
    db.commit()
    db.refresh(req)
    record_audit(db, f"sales.licence_request.{req.status}", "licence_request", req.id,
                 detail=f"lead_id={req.lead_id}", actor=user.email)
    db.commit()
    return _request_row(req)


# ── Printing: print-job queue (ID cards, printed material) ─────────────────
from app.models.operations import Incident, PrintJob  # noqa: E402

PRINT_STATUSES = {"queued", "printing", "done", "failed"}


class PrintJobBody(BaseModel):
    item: str
    quantity: int = 1
    customer_id: int | None = None
    notes: str = ""


class PrintJobPatchBody(BaseModel):
    status: str | None = None
    notes: str | None = None


def _print_row(db: Session, job: PrintJob, names: dict[int, str]) -> dict:
    return {
        "id": job.id,
        "customer_id": job.customer_id,
        "school": names.get(job.customer_id, f"#{job.customer_id}") if job.customer_id else "",
        "item": job.item,
        "quantity": job.quantity,
        "status": job.status,
        "notes": job.notes,
        "reprint_of": job.reprint_of,
        "requested_by": job.requested_by,
        "assigned_to": getattr(job, "assigned_to", "") or "",
        "created_at": _iso(job.created_at),
        "updated_at": _iso(job.updated_at),
    }


def _check_school(db: Session, customer_id: int | None) -> None:
    if customer_id is None:
        return
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if customer is None:
        raise HTTPException(status_code=404, detail="School not found")


@router.get("/printing/jobs")
def printing_jobs(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    names = _customer_names(db)
    rows = [_print_row(db, job, names) for job in db.query(PrintJob).order_by(PrintJob.id.desc()).all()]
    return {"team": "printing", "jobs": rows, "total": len(rows)}


@router.post("/printing/jobs", status_code=status.HTTP_201_CREATED)
def printing_create_job(body: PrintJobBody, db: Session = Depends(get_db),
                        user: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    if not body.item.strip():
        raise HTTPException(status_code=422, detail="Item is required")
    if body.quantity <= 0:
        raise HTTPException(status_code=422, detail="Quantity must be positive")
    _check_school(db, body.customer_id)
    job = PrintJob(
        customer_id=body.customer_id, item=body.item.strip(), quantity=body.quantity,
        notes=body.notes, requested_by=user.email,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    record_audit(db, "printing.job.create", "print_job", job.id,
                 detail=f"item={job.item} qty={job.quantity}", actor=user.email)
    db.commit()
    return _print_row(db, job, _customer_names(db))


@router.patch("/printing/jobs/{job_id}")
def printing_update_job(job_id: int, body: PrintJobPatchBody, db: Session = Depends(get_db),
                        user: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Print job not found")
    if body.status is not None:
        if body.status not in PRINT_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status")
        job.status = body.status
    if body.notes is not None:
        job.notes = body.notes
    db.commit()
    db.refresh(job)
    record_audit(db, "printing.job.update", "print_job", job.id, detail=f"status={job.status}", actor=user.email)
    db.commit()
    return _print_row(db, job, _customer_names(db))


@router.post("/printing/jobs/{job_id}/reprint", status_code=status.HTTP_201_CREATED)
def printing_reprint(job_id: int, db: Session = Depends(get_db),
                     user: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Print job not found")
    copy = PrintJob(
        customer_id=job.customer_id, item=job.item, quantity=job.quantity,
        notes=job.notes, reprint_of=job.id, requested_by=user.email,
    )
    db.add(copy)
    db.commit()
    db.refresh(copy)
    record_audit(db, "printing.job.reprint", "print_job", copy.id,
                 detail=f"reprint_of={job.id}", actor=user.email)
    db.commit()
    return _print_row(db, copy, _customer_names(db))


@router.get("/printing/jobs/batch")
def printing_batch(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_PRINT_VIEW, "printing"))):
    """Batch manifest for the printer: every queued job, one row each."""
    import csv
    import io

    names = _customer_names(db)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["job_id", "school", "item", "quantity", "status", "notes"])
    for job in db.query(PrintJob).filter(PrintJob.status == "queued").order_by(PrintJob.id.asc()).all():
        writer.writerow([job.id, names.get(job.customer_id, ""), job.item, job.quantity, job.status, job.notes])
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="zenova-print-batch.csv"'},
    )


# ── Operations: incidents ──────────────────────────────────────────────────
INCIDENT_SEVERITIES = {"low", "medium", "high", "critical"}
INCIDENT_STATUSES = {"open", "investigating", "resolved"}


class IncidentBody(BaseModel):
    title: str
    severity: str = "medium"
    customer_id: int | None = None
    notes: str = ""


class IncidentPatchBody(BaseModel):
    status: str | None = None
    severity: str | None = None
    notes: str | None = None


def _incident_row(inc: Incident, names: dict[int, str]) -> dict:
    return {
        "id": inc.id,
        "customer_id": inc.customer_id,
        "school": names.get(inc.customer_id, f"#{inc.customer_id}") if inc.customer_id else "",
        "title": inc.title,
        "severity": inc.severity,
        "status": inc.status,
        "notes": inc.notes,
        "created_by": inc.created_by,
        "resolved_at": _iso(inc.resolved_at),
        "created_at": _iso(inc.created_at),
    }


@router.get("/operations/incidents")
def operations_incidents(db: Session = Depends(get_db), _u: StaffUser = Depends(_require(tp.PERM_OPS_VIEW, "operations"))):
    names = _customer_names(db)
    rows = [_incident_row(i, names) for i in db.query(Incident).order_by(Incident.id.desc()).all()]
    return {"team": "operations", "incidents": rows, "total": len(rows)}


@router.post("/operations/incidents", status_code=status.HTTP_201_CREATED)
def operations_create_incident(body: IncidentBody, db: Session = Depends(get_db),
                               user: StaffUser = Depends(_require(tp.PERM_OPS_VIEW, "operations"))):
    if not body.title.strip():
        raise HTTPException(status_code=422, detail="Title is required")
    if body.severity not in INCIDENT_SEVERITIES:
        raise HTTPException(status_code=422, detail="Unknown severity")
    _check_school(db, body.customer_id)
    incident = Incident(
        customer_id=body.customer_id, title=body.title.strip(),
        severity=body.severity, notes=body.notes, created_by=user.email,
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    record_audit(db, "operations.incident.create", "incident", incident.id,
                 detail=f"severity={incident.severity}", actor=user.email)
    db.commit()
    return _incident_row(incident, _customer_names(db))


@router.patch("/operations/incidents/{incident_id}")
def operations_update_incident(incident_id: int, body: IncidentPatchBody, db: Session = Depends(get_db),
                               user: StaffUser = Depends(_require(tp.PERM_OPS_VIEW, "operations"))):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    from datetime import datetime as _dt

    if body.status is not None:
        if body.status not in INCIDENT_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status")
        incident.status = body.status
        incident.resolved_at = _dt.utcnow() if body.status == "resolved" else None
    if body.severity is not None:
        if body.severity not in INCIDENT_SEVERITIES:
            raise HTTPException(status_code=422, detail="Unknown severity")
        incident.severity = body.severity
    if body.notes is not None:
        incident.notes = body.notes
    db.commit()
    db.refresh(incident)
    record_audit(db, "operations.incident.update", "incident", incident.id,
                 detail=f"status={incident.status}", actor=user.email)
    db.commit()
    return _incident_row(incident, _customer_names(db))
