"""v1.3.0 team workspaces and owner console extras.

One router holding the real dashboards the Control Center v1.3.0 exposes:

* `/workspace/<team>/overview` — the single read endpoint behind each team
  dashboard (KPIs, charts, lists), computed from the real tables.
* `/workspace/finance/*` — invoices with line items, payments, expenses,
  configurable tax settings, tax summary, reports, CSV export.
* `/workspace/sales/*`, `/workspace/support/*`, `/workspace/operations/*`,
  `/workspace/developer/*`, `/workspace/printing/*`, `/workspace/manager/*`,
  `/workspace/hardware/*` — the write paths behind those dashboards.
* `/admin/*` — owner-only helpers for the rebuilt admin area: dashboard
  overview, humanised audit log, school picker, test-data marking.

Security: every endpoint calls `_authorize()` which checks the existing
`team_permissions` matrix and refuses a member of another team with 403.
Money uses `Decimal` with `ROUND_HALF_UP`; no float arithmetic is used for
totals. The licence signing key and licence keys are never touched here.
"""
from __future__ import annotations

import csv
import io
import json
import os
import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require_owner, verify_token
from app.api.v1.endpoints.teams import _caller, _enum_value, _is_env_admin
from app.core import team_permissions as tp
from app.database import get_db
from app.models.audit_log import AuditLog
from app.models.customer import Customer
from app.models.finance import Expense, Invoice, InvoiceItem, Payment, TaxSetting
from app.models.heartbeat import Heartbeat
from app.models.license import License, LicenseStatus
from app.models.operations import HardwareDevice, Incident, PrintJob, PrintStock
from app.models.sales import Lead, LicenceRequest
from app.models.staff import StaffUser
from app.models.support import Ticket, TicketNote
from app.models.update import Update
from app.services.audit import record_audit, redact_license_keys
from app.version import VERSION

router = APIRouter()

CENT = Decimal("0.01")
ZERO = Decimal("0.00")
ONLINE_MINUTES = 120
STALE_HOURS = 24
PIPELINE_STAGES = ("lead", "contacted", "demo", "proposal", "negotiation", "won", "lost")
PRINT_STAGES = ("queued", "printing", "quality_check", "ready", "delivered", "failed")
TICKET_STATUSES = ("open", "in_progress", "resolved", "closed")
TICKET_PRIORITIES = ("low", "normal", "high")
INCIDENT_SEVERITIES = ("low", "medium", "high", "critical")
INCIDENT_STATUSES = ("open", "investigating", "resolved")
EXPENSE_CATEGORIES = ("hosting", "salaries", "hardware", "marketing", "licences_software", "travel", "other")
PAYMENT_METHODS = ("bank", "telebirr", "cbe", "cash", "other")
SEMVER_RE = re.compile(r"^\d+\.\d+\.\d+([-.+][0-9A-Za-z.+-]+)?$")
TEST_CODE_PREFIXES = ("AUDIT-", "PI-", "TS", "HS", "OLD-", "APP-TEST")
TEST_NAME_PREFIXES = ("audit school", "old test", "pi-test", "radical")


# ── small helpers ────────────────────────────────────────────────────────
def _now() -> datetime:
    """Naive UTC 'now' — matches how every Control Center timestamp is stored."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _iso(value) -> str | None:
    if value is None:
        return None
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return str(value)


def _dec(value) -> Decimal:
    if value is None or value == "":
        return ZERO
    if isinstance(value, Decimal):
        return value.quantize(CENT, rounding=ROUND_HALF_UP)
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)


def _money(value) -> float:
    return float(_dec(value))


def _num(value) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _actor(user: StaffUser | None, payload: dict) -> str:
    if user is not None and getattr(user, "email", ""):
        return user.email
    return str(payload.get("email") or payload.get("sub") or "admin")


def _authorize(db: Session, payload: dict, team: str) -> StaffUser | None:
    """Caller must hold the team's workspace permission and belong to that team."""
    team = (team or "").strip().lower()
    permission = tp.workspace_permission(team)
    if permission is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown team")
    user = _caller(db, payload)
    if user is None:
        if _is_env_admin(payload):
            return None  # environment admin = owner, unrestricted
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unknown account")
    if not tp.team_allows(user.team, permission):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for your team")
    if not tp.is_owner(user.team) and tp.normalise_team(user.team) != team:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed for your team")
    return user


def _schools(db: Session, include_test: bool = True) -> list[Customer]:
    rows = db.query(Customer).all()
    rows.sort(key=lambda c: (c.name or "").lower())
    if not include_test:
        rows = [c for c in rows if not bool(getattr(c, "is_test", False))]
    return rows


def _school_names(db: Session) -> dict[int, str]:
    return {c.id: c.name for c in db.query(Customer).all()}


def _school_picker_rows(db: Session) -> list[dict]:
    return [
        {
            "id": c.id,
            "name": c.name,
            "school_code": c.school_code or "",
            "is_test": bool(getattr(c, "is_test", False)),
            "is_active": bool(c.is_active),
        }
        for c in _schools(db)
    ]


def _license_rows(db: Session) -> list[dict]:
    names = _school_names(db)
    rows = []
    for lic in db.query(License).all():
        rows.append({
            "id": lic.id,
            "customer_id": lic.customer_id,
            "school": names.get(lic.customer_id, f"#{lic.customer_id}"),
            "status": _enum_value(lic.status).lower(),
            "plan": lic.plan or "standard",
            "seats": int(lic.seats or 0),
            "issued_at": _iso(lic.issued_at),
            "expires_at": _iso(lic.expires_at),
            "is_active": bool(lic.is_active),
        })
    return rows


def _license_state_by_customer(db: Session) -> dict[int, dict]:
    """Best licence state per school (active > trial/pending > suspended > expired)."""
    now = _now()
    rank = {"active": 5, "pending": 3, "suspended": 2, "expired": 1, "revoked": 0}
    best: dict[int, dict] = {}
    for row in _license_rows(db):
        raw = row["expires_at"]
        expires = _parse_dt(raw)
        effective = row["status"]
        if effective == "active" and expires is not None and expires < now:
            effective = "expired"
        entry = {**row, "effective_status": effective}
        current = best.get(row["customer_id"])
        if current is None or rank.get(effective, 0) > rank.get(current["effective_status"], 0):
            best[row["customer_id"]] = entry
    return best


def _parse_dt(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        value = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if value.tzinfo is not None:
            value = value.astimezone(timezone.utc).replace(tzinfo=None)
        return value
    except ValueError:
        return None


def _fleet(db: Session) -> list[dict]:
    """Fleet row per school: presence, version, licence state."""
    now = _now()
    online_cut = now - timedelta(minutes=ONLINE_MINUTES)
    stale_cut = now - timedelta(hours=STALE_HOURS)
    licences = _license_state_by_customer(db)
    rows = []
    for c in _schools(db):
        seen = c.last_seen_at
        if seen is not None and seen >= online_cut:
            presence = "online"
        elif seen is not None and seen >= stale_cut:
            presence = "stale"
        else:
            presence = "offline"
        lic = licences.get(c.id)
        rows.append({
            "id": c.id,
            "name": c.name,
            "school_code": c.school_code or "",
            "version": c.version or "",
            "is_active": bool(c.is_active),
            "is_test": bool(getattr(c, "is_test", False)),
            "last_seen_at": _iso(seen),
            "presence": presence,
            "online": presence == "online",
            "licence_status": lic["effective_status"] if lic else "none",
            "licence_expires_at": lic["expires_at"] if lic else None,
            "plan": lic["plan"] if lic else "",
        })
    return rows


def _month_key(value: date | datetime) -> str:
    return f"{value.year:04d}-{value.month:02d}"


def _last_months(count: int = 12) -> list[str]:
    today = date.today()
    keys = []
    year, month = today.year, today.month
    for _ in range(count):
        keys.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    return list(reversed(keys))


def _version_key(version: str | None) -> tuple[int, ...]:
    nums = [int(part) for part in re.findall(r"\d+", version or "")]
    return tuple(nums) if nums else (0,)


# ── Finance ──────────────────────────────────────────────────────────────
def _tax_row(db: Session) -> TaxSetting | None:
    rows = db.query(TaxSetting).all()
    rows.sort(key=lambda r: r.id)
    return rows[0] if rows else None


def _tax_settings(db: Session) -> dict:
    row = _tax_row(db)
    if row is None:
        return {"vat_rate": 15.0, "withholding_rate": 2.0, "income_tax_rate": 30.0, "currency": "ETB", "updated_at": None, "updated_by": "", "is_default": True}
    return {
        "vat_rate": _num(row.vat_rate),
        "withholding_rate": _num(row.withholding_rate),
        "income_tax_rate": _num(row.income_tax_rate),
        "currency": row.currency or "ETB",
        "updated_at": _iso(row.updated_at),
        "updated_by": row.updated_by or "",
        "is_default": False,
    }


def _invoice_status(stored: str, amount: Decimal, paid: Decimal, due_at: date | None, today: date) -> str:
    stored = (stored or "sent").lower()
    if stored == "void":
        return "void"
    if stored == "draft":
        return "draft"
    if amount > ZERO and paid >= amount:
        return "paid"
    if due_at is not None and due_at < today:
        return "overdue"
    if paid > ZERO:
        return "partial"
    return "sent"


def _invoice_rows(db: Session) -> list[dict]:
    today = date.today()
    names = _school_names(db)
    schools = {c.id: c for c in db.query(Customer).all()}
    items_by: dict[int, list[InvoiceItem]] = {}
    for it in db.query(InvoiceItem).all():
        items_by.setdefault(it.invoice_id, []).append(it)
    paid_by: dict[int, Decimal] = {}
    for p in db.query(Payment).all():
        paid_by[p.invoice_id] = paid_by.get(p.invoice_id, ZERO) + _dec(p.amount)

    rows = []
    for inv in db.query(Invoice).all():
        amount = _dec(inv.amount)
        paid = paid_by.get(inv.id, ZERO)
        balance = amount - paid
        items = items_by.get(inv.id, [])
        if items:
            subtotal = sum((_dec(i.amount) for i in items if i.kind not in ("discount", "tax")), ZERO)
            discount = -sum((_dec(i.amount) for i in items if i.kind == "discount"), ZERO)
            tax = sum((_dec(i.amount) for i in items if i.kind == "tax"), ZERO)
            item_rows = [
                {"id": i.id, "description": i.description, "kind": i.kind, "quantity": _num(i.quantity),
                 "unit_price": _money(i.unit_price), "amount": _money(i.amount)}
                for i in items
            ]
        else:
            subtotal, discount, tax = amount, ZERO, ZERO
            item_rows = [{"id": None, "description": "Subscription", "kind": "plan", "quantity": 1.0,
                          "unit_price": _money(amount), "amount": _money(amount)}]
        derived = _invoice_status(inv.status, amount, paid, inv.due_at, today)
        cust = schools.get(inv.customer_id)
        rows.append({
            "id": inv.id,
            "number": inv.number,
            "customer_id": inv.customer_id,
            "school": names.get(inv.customer_id, f"#{inv.customer_id}"),
            "school_is_test": bool(getattr(cust, "is_test", False)) if cust else False,
            "currency": inv.currency or "ETB",
            "issued_at": _iso(inv.issued_at),
            "due_at": _iso(inv.due_at),
            "status": derived,
            "subtotal": _money(subtotal),
            "discount": _money(discount),
            "tax": _money(tax),
            "amount": _money(amount),
            "paid": _money(paid),
            "balance": _money(balance if balance > ZERO else ZERO),
            "days_overdue": max(0, (today - inv.due_at).days) if inv.due_at and balance > ZERO and derived not in ("paid", "draft", "void") else 0,
            "notes": inv.notes or "",
            "created_by": inv.created_by or "",
            "created_at": _iso(inv.created_at),
            "items": item_rows,
        })
    rows.sort(key=lambda r: (r["issued_at"] or "", r["id"]), reverse=True)
    return rows


def _expense_rows(db: Session) -> list[dict]:
    rows = [
        {
            "id": e.id,
            "category": e.category or "other",
            "vendor": e.vendor or "",
            "description": e.description or "",
            "amount": _money(e.amount),
            "tax_amount": _money(e.tax_amount),
            "spent_at": _iso(e.spent_at),
            "paid_by": e.paid_by or "",
            "reference": e.reference or "",
            "notes": e.notes or "",
            "created_by": e.created_by or "",
            "created_at": _iso(e.created_at),
        }
        for e in db.query(Expense).all()
    ]
    rows.sort(key=lambda r: (r["spent_at"] or "", r["id"]), reverse=True)
    return rows


def _aging(invoices: list[dict]) -> list[dict]:
    today = date.today()
    buckets = {"0-30": ZERO, "31-60": ZERO, "61-90": ZERO, "90+": ZERO}
    for inv in invoices:
        if inv["status"] in ("draft", "void", "paid") or inv["balance"] <= 0:
            continue
        due = inv["due_at"]
        days = (today - date.fromisoformat(due)).days if due else 0
        if days <= 30:
            buckets["0-30"] += _dec(inv["balance"])
        elif days <= 60:
            buckets["31-60"] += _dec(inv["balance"])
        elif days <= 90:
            buckets["61-90"] += _dec(inv["balance"])
        else:
            buckets["90+"] += _dec(inv["balance"])
    return [{"bucket": key, "amount": _money(value)} for key, value in buckets.items()]


def _tax_summary(db: Session, year: int | None = None) -> dict:
    settings = _tax_settings(db)
    year = year or date.today().year
    invoices = [i for i in _invoice_rows(db) if i["status"] not in ("void", "draft") and (i["issued_at"] or "").startswith(str(year))]
    expenses = [e for e in _expense_rows(db) if (e["spent_at"] or "").startswith(str(year))]
    gross_billed = sum((_dec(i["amount"]) for i in invoices), ZERO)
    output_vat = sum((_dec(i["tax"]) for i in invoices), ZERO)
    revenue_net = gross_billed - output_vat
    expenses_net = sum((_dec(e["amount"]) for e in expenses), ZERO)
    input_vat = sum((_dec(e["tax_amount"]) for e in expenses), ZERO)
    vat_rate = _dec(settings["vat_rate"])
    withholding_rate = _dec(settings["withholding_rate"])
    income_tax_rate = _dec(settings["income_tax_rate"])
    vat_due = output_vat - input_vat
    withholding = (revenue_net * withholding_rate / Decimal("100")).quantize(CENT, rounding=ROUND_HALF_UP)
    net_profit = revenue_net - expenses_net
    income_tax = (max(net_profit, ZERO) * income_tax_rate / Decimal("100")).quantize(CENT, rounding=ROUND_HALF_UP)
    collected = sum((_dec(i["paid"]) for i in invoices), ZERO)
    billed = gross_billed
    return {
        "year": year,
        "currency": settings["currency"],
        "rates": {"vat_rate": settings["vat_rate"], "withholding_rate": settings["withholding_rate"], "income_tax_rate": settings["income_tax_rate"]},
        "invoices": len(invoices),
        "billed": _money(billed),
        "collected": _money(collected),
        "output_vat": _money(output_vat),
        "input_vat": _money(input_vat),
        "vat_due": _money(vat_due),
        "revenue_net": _money(revenue_net),
        "expenses_net": _money(expenses_net),
        "net_profit": _money(net_profit),
        "withholding_estimate": _money(withholding),
        "taxable_profit": _money(max(net_profit, ZERO)),
        "income_tax_estimate": _money(income_tax),
        "profit_after_tax": _money(net_profit - income_tax),
        "collection_rate": round(float(collected / billed * 100), 1) if billed > ZERO else 0.0,
        "vat_rate": _num(vat_rate),
        "income_tax_rate": _num(income_tax_rate),
    }


def _finance_overview(db: Session) -> dict:
    invoices = _invoice_rows(db)
    expenses = _expense_rows(db)
    active = [i for i in invoices if i["status"] not in ("void", "draft")]
    billed = sum((_dec(i["amount"]) for i in active), ZERO)
    collected = sum((_dec(i["paid"]) for i in active), ZERO)
    outstanding = sum((_dec(i["balance"]) for i in active), ZERO)
    overdue = [i for i in active if i["status"] == "overdue"]
    overdue_amount = sum((_dec(i["balance"]) for i in overdue), ZERO)

    today = date.today()
    month_start = today.replace(day=1)
    expenses_total = sum((_dec(e["amount"]) for e in expenses), ZERO)
    expenses_month = sum((_dec(e["amount"]) for e in expenses if e["spent_at"] and e["spent_at"] >= month_start.isoformat()), ZERO)
    tax = _tax_summary(db)
    net_profit = _dec(tax["net_profit"])

    # MRR estimate: average monthly billing over the last 90 days of invoices.
    cut = (today - timedelta(days=90)).isoformat()
    recent = [i for i in active if (i["issued_at"] or "") >= cut]
    avg_monthly = (sum((_dec(i["amount"]) for i in recent), ZERO) / Decimal("3")).quantize(CENT, rounding=ROUND_HALF_UP)

    months = _last_months(12)
    cash_in = {m: ZERO for m in months}
    cash_out = {m: ZERO for m in months}
    for p in db.query(Payment).all():
        key = _month_key(p.paid_at)
        if key in cash_in:
            cash_in[key] += _dec(p.amount)
    for e in expenses:
        key = (e["spent_at"] or "")[:7]
        if key in cash_out:
            cash_out[key] += _dec(e["amount"])
    cashflow = [
        {"month": m, "inflow": _money(cash_in[m]), "outflow": _money(cash_out[m]), "net": _money(cash_in[m] - cash_out[m])}
        for m in months
    ]

    monthly_billed = {m: ZERO for m in months}
    monthly_collected = {m: ZERO for m in _last_months(6)}
    for i in active:
        key = (i["issued_at"] or "")[:7]
        if key in monthly_billed:
            monthly_billed[key] += _dec(i["amount"])
    for p in db.query(Payment).all():
        key = _month_key(p.paid_at)
        if key in monthly_collected:
            monthly_collected[key] += _dec(p.amount)

    by_school: dict[str, dict] = {}
    for i in active:
        row = by_school.setdefault(i["school"], {"school": i["school"], "billed": ZERO, "collected": ZERO, "balance": ZERO})
        row["billed"] += _dec(i["amount"])
        row["collected"] += _dec(i["paid"])
        row["balance"] += _dec(i["balance"])
    revenue_by_school = sorted(
        ({"school": v["school"], "billed": _money(v["billed"]), "collected": _money(v["collected"]), "balance": _money(v["balance"])} for v in by_school.values()),
        key=lambda r: r["billed"], reverse=True,
    )[:8]

    debtors: dict[str, dict] = {}
    for i in active:
        if i["balance"] <= 0:
            continue
        row = debtors.setdefault(i["school"], {"school": i["school"], "balance": ZERO, "oldest_due": i["due_at"], "invoices": 0})
        row["balance"] += _dec(i["balance"])
        row["invoices"] += 1
        if i["due_at"] and (row["oldest_due"] is None or i["due_at"] < row["oldest_due"]):
            row["oldest_due"] = i["due_at"]
    top_debtors = sorted(
        ({"school": v["school"], "balance": _money(v["balance"]), "oldest_due": v["oldest_due"], "invoices": v["invoices"]} for v in debtors.values()),
        key=lambda r: r["balance"], reverse=True,
    )[:5]

    payments = db.query(Payment).all()
    names = _school_names(db)
    recent_payments = sorted(
        ({"id": p.id, "invoice_id": p.invoice_id, "school": names.get(p.customer_id, f"#{p.customer_id}"),
          "amount": _money(p.amount), "method": p.method, "reference": p.reference or "", "paid_at": _iso(p.paid_at)}
         for p in payments),
        key=lambda r: (r["paid_at"] or "", r["id"]), reverse=True,
    )[:8]

    return {
        "team": "finance",
        "generated_at": _iso(_now()),
        "currency": tax["currency"],
        "kpis": {
            "billed": _money(billed),
            "collected": _money(collected),
            "outstanding": _money(outstanding),
            "expenses": _money(expenses_total),
            "expenses_month": _money(expenses_month),
            "net_profit": _money(net_profit),
            "collection_rate": round(float(collected / billed * 100), 1) if billed > ZERO else 0.0,
            "mrr_estimate": _money(avg_monthly),
            "arr_estimate": _money(avg_monthly * 12),
            "overdue_count": len(overdue),
            "overdue_amount": _money(overdue_amount),
            "invoice_count": len(active),
        },
        "cashflow": cashflow,
        "monthly_billing": [{"month": m, "billed": _money(monthly_billed[m]), "collected": _money(monthly_collected[m])} for m in _last_months(6)],
        "revenue_by_school": revenue_by_school,
        "aging": _aging(active),
        "top_debtors": top_debtors,
        "expense_by_category": _expense_by_category(expenses),
        "recent_payments": recent_payments,
        "recent_invoices": invoices[:6],
        "tax": tax,
    }


def _expense_by_category(expenses: list[dict]) -> list[dict]:
    totals: dict[str, Decimal] = {}
    for e in expenses:
        totals[e["category"]] = totals.get(e["category"], ZERO) + _dec(e["amount"])
    return sorted(({"category": k, "amount": _money(v)} for k, v in totals.items()), key=lambda r: r["amount"], reverse=True)


@router.get("/workspace/finance/overview")
def finance_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "finance")
    return _finance_overview(db)


@router.get("/workspace/finance/invoices")
def finance_invoices(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "finance")
    rows = _invoice_rows(db)
    return {"items": rows, "total": len(rows)}


@router.get("/workspace/finance/schools")
def finance_schools(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    """School picker for the invoice form (finance only)."""
    _authorize(db, payload, "finance")
    rows = _school_picker_rows(db)
    return {"items": rows, "total": len(rows)}


class InvoiceItemBody(BaseModel):
    description: str = Field(..., min_length=1, max_length=255)
    kind: str = "plan"
    quantity: float = Field(default=1, gt=0)
    unit_price: float = Field(default=0, ge=0)


class InvoiceCreateBody(BaseModel):
    customer_id: int
    due_at: date
    issued_at: date | None = None
    notes: str = ""
    discount: float = Field(default=0, ge=0)
    tax_rate: float | None = Field(default=None, ge=0, le=100)
    items: list[InvoiceItemBody] = Field(..., min_length=1)


def _next_invoice_number(db: Session) -> str:
    year = date.today().year
    existing = {i.number for i in db.query(Invoice).all()}
    seq = len(existing) + 1
    while True:
        candidate = f"INV-{year}-{seq:04d}"
        if candidate not in existing:
            return candidate
        seq += 1


@router.post("/workspace/finance/invoices", status_code=status.HTTP_201_CREATED)
def finance_create_invoice(body: InvoiceCreateBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "finance")
    school = db.query(Customer).filter(Customer.id == body.customer_id).first()
    if school is None:
        raise HTTPException(status_code=400, detail="School not found")
    subtotal = ZERO
    for item in body.items:
        if item.kind not in ("plan", "seats", "addon", "discount"):
            raise HTTPException(status_code=422, detail="Unknown line kind")
        subtotal += _dec(Decimal(str(item.quantity)) * Decimal(str(item.unit_price)))
    if subtotal <= ZERO:
        raise HTTPException(status_code=422, detail="Invoice total must be greater than zero")
    discount = _dec(body.discount)
    if discount > subtotal:
        raise HTTPException(status_code=422, detail="Discount cannot exceed the subtotal")
    settings = _tax_settings(db)
    rate = _dec(body.tax_rate if body.tax_rate is not None else settings["vat_rate"])
    taxable = subtotal - discount
    tax = (taxable * rate / Decimal("100")).quantize(CENT, rounding=ROUND_HALF_UP)
    total = taxable + tax

    invoice = Invoice(
        customer_id=school.id,
        number=_next_invoice_number(db),
        amount=total,
        currency=settings["currency"],
        issued_at=body.issued_at or date.today(),
        due_at=body.due_at,
        status="sent",
        notes=body.notes,
        created_by=_actor(user, payload),
    )
    db.add(invoice)
    db.flush()
    for item in body.items:
        amount = _dec(Decimal(str(item.quantity)) * Decimal(str(item.unit_price)))
        db.add(InvoiceItem(
            invoice_id=invoice.id, description=item.description, kind=item.kind,
            quantity=Decimal(str(item.quantity)), unit_price=_dec(item.unit_price),
            amount=amount if item.kind != "discount" else -amount,
        ))
    if discount > ZERO:
        db.add(InvoiceItem(invoice_id=invoice.id, description="Discount", kind="discount", quantity=Decimal("1"), unit_price=-discount, amount=-discount))
    if tax > ZERO:
        db.add(InvoiceItem(invoice_id=invoice.id, description=f"VAT {float(rate):g}%", kind="tax", quantity=Decimal("1"), unit_price=tax, amount=tax))
    record_audit(db, "invoice.create", "invoice", invoice.id, detail=f"number={invoice.number} total={_money(total)} school={school.name}", actor=_actor(user, payload))
    db.commit()
    row = next((r for r in _invoice_rows(db) if r["id"] == invoice.id), None)
    return row or {"id": invoice.id, "number": invoice.number}


class PaymentBody(BaseModel):
    amount: float = Field(..., gt=0)
    method: str = "bank"
    reference: str = ""
    paid_at: date | None = None
    notes: str = ""


@router.post("/workspace/finance/invoices/{invoice_id}/payments", status_code=status.HTTP_201_CREATED)
def finance_record_payment(invoice_id: int, body: PaymentBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "finance")
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if (invoice.status or "").lower() == "void":
        raise HTTPException(status_code=400, detail="A void invoice cannot take payments")
    if body.method not in PAYMENT_METHODS:
        raise HTTPException(status_code=422, detail="Unknown payment method")
    paid = sum((_dec(p.amount) for p in db.query(Payment).all() if p.invoice_id == invoice_id), ZERO)
    balance = _dec(invoice.amount) - paid
    amount = _dec(body.amount)
    if amount > balance:
        raise HTTPException(status_code=400, detail="Payment exceeds the outstanding balance")
    payment = Payment(
        invoice_id=invoice.id, customer_id=invoice.customer_id, amount=amount, method=body.method,
        reference=body.reference, paid_at=body.paid_at or date.today(), notes=body.notes,
        recorded_by=_actor(user, payload),
    )
    db.add(payment)
    if paid + amount >= _dec(invoice.amount):
        invoice.status = "paid"
    else:
        invoice.status = "partial"
    record_audit(db, "payment.create", "invoice", invoice.id, detail=f"number={invoice.number} amount={_money(amount)} method={body.method}", actor=_actor(user, payload))
    db.commit()
    return next((r for r in _invoice_rows(db) if r["id"] == invoice.id), {"id": invoice.id})


@router.get("/workspace/finance/expenses")
def finance_expenses(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "finance")
    rows = _expense_rows(db)
    months = _last_months(6)
    by_month = {m: ZERO for m in months}
    for e in rows:
        key = (e["spent_at"] or "")[:7]
        if key in by_month:
            by_month[key] += _dec(e["amount"])
    return {
        "items": rows,
        "total": _money(sum((_dec(e["amount"]) for e in rows), ZERO)),
        "by_category": _expense_by_category(rows),
        "by_month": [{"month": m, "amount": _money(by_month[m])} for m in months],
        "categories": list(EXPENSE_CATEGORIES),
    }


class ExpenseBody(BaseModel):
    category: str = "other"
    vendor: str = ""
    description: str = Field(..., min_length=1, max_length=255)
    amount: float = Field(..., gt=0)
    tax_amount: float = Field(default=0, ge=0)
    spent_at: date | None = None
    paid_by: str = ""
    reference: str = ""
    notes: str = ""


@router.post("/workspace/finance/expenses", status_code=status.HTTP_201_CREATED)
def finance_create_expense(body: ExpenseBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "finance")
    if body.category not in EXPENSE_CATEGORIES:
        raise HTTPException(status_code=422, detail="Unknown expense category")
    expense = Expense(
        category=body.category, vendor=body.vendor, description=body.description, amount=_dec(body.amount),
        tax_amount=_dec(body.tax_amount), spent_at=body.spent_at or date.today(), paid_by=body.paid_by,
        reference=body.reference, notes=body.notes, created_by=_actor(user, payload),
    )
    db.add(expense)
    record_audit(db, "expense.create", "expense", 0, detail=f"category={body.category} amount={_money(body.amount)}", actor=_actor(user, payload))
    db.commit()
    db.refresh(expense)
    return next((r for r in _expense_rows(db) if r["id"] == expense.id), {"id": expense.id})


@router.get("/workspace/finance/tax-settings")
def finance_tax_settings(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "finance")
    return _tax_settings(db)


class TaxSettingsBody(BaseModel):
    vat_rate: float = Field(..., ge=0, le=100)
    withholding_rate: float = Field(..., ge=0, le=100)
    income_tax_rate: float = Field(..., ge=0, le=100)
    currency: str = "ETB"


@router.put("/workspace/finance/tax-settings")
def finance_update_tax_settings(body: TaxSettingsBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "finance")
    row = _tax_row(db)
    if row is None:
        row = TaxSetting()
        db.add(row)
    row.vat_rate = _dec(body.vat_rate)
    row.withholding_rate = _dec(body.withholding_rate)
    row.income_tax_rate = _dec(body.income_tax_rate)
    row.currency = body.currency or "ETB"
    row.updated_by = _actor(user, payload)
    record_audit(db, "tax.update", "tax_settings", 0, detail=f"vat={body.vat_rate} withholding={body.withholding_rate} income={body.income_tax_rate}", actor=_actor(user, payload))
    db.commit()
    return _tax_settings(db)


@router.get("/workspace/finance/tax-summary")
def finance_tax_summary(year: int | None = None, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "finance")
    return _tax_summary(db, year)


@router.get("/workspace/finance/reports")
def finance_reports(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "finance")
    invoices = [i for i in _invoice_rows(db) if i["status"] not in ("void", "draft")]
    expenses = _expense_rows(db)
    tax = _tax_summary(db)
    plans_by_school: dict[int, str] = {}
    for lic in db.query(License).all():
        plans_by_school.setdefault(lic.customer_id, lic.plan or "standard")
    by_plan: dict[str, Decimal] = {}
    for inv in invoices:
        plan = plans_by_school.get(inv["customer_id"], "standard")
        by_plan[plan] = by_plan.get(plan, ZERO) + _dec(inv["amount"])
    months = _last_months(6)
    rev_by_month = {m: ZERO for m in months}
    exp_by_month = {m: ZERO for m in months}
    for inv in invoices:
        key = (inv["issued_at"] or "")[:7]
        if key in rev_by_month:
            rev_by_month[key] += _dec(inv["amount"])
    for e in expenses:
        key = (e["spent_at"] or "")[:7]
        if key in exp_by_month:
            exp_by_month[key] += _dec(e["amount"])
    return {
        "generated_at": _iso(_now()),
        "currency": tax["currency"],
        "pnl": {
            "revenue_gross": tax["billed"],
            "revenue_net": tax["revenue_net"],
            "expenses_net": tax["expenses_net"],
            "net_profit": tax["net_profit"],
            "income_tax_estimate": tax["income_tax_estimate"],
            "profit_after_tax": tax["profit_after_tax"],
            "margin_pct": round(tax["net_profit"] / tax["revenue_net"] * 100, 1) if tax["revenue_net"] else 0.0,
        },
        "monthly": [{"month": m, "revenue": _money(rev_by_month[m]), "expenses": _money(exp_by_month[m])} for m in months],
        "revenue_by_school": _finance_overview(db)["revenue_by_school"],
        "revenue_by_plan": sorted(({"plan": k, "amount": _money(v)} for k, v in by_plan.items()), key=lambda r: r["amount"], reverse=True),
        "aging": _aging(invoices),
        "expense_by_category": _expense_by_category(expenses),
        "tax": tax,
    }


@router.get("/workspace/finance/export")
def finance_export(kind: str = "invoices", db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "finance")
    buf = io.StringIO()
    writer = csv.writer(buf)
    if kind == "expenses":
        writer.writerow(["id", "date", "category", "vendor", "description", "amount", "tax", "paid_by", "reference"])
        for e in _expense_rows(db):
            writer.writerow([e["id"], e["spent_at"], e["category"], e["vendor"], e["description"], e["amount"], e["tax_amount"], e["paid_by"], e["reference"]])
    else:
        writer.writerow(["number", "school", "issued_at", "due_at", "status", "currency", "subtotal", "discount", "tax", "total", "paid", "balance"])
        for i in _invoice_rows(db):
            writer.writerow([i["number"], i["school"], i["issued_at"], i["due_at"], i["status"], i["currency"], i["subtotal"], i["discount"], i["tax"], i["amount"], i["paid"], i["balance"]])
    return Response(content=buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="finance-{kind}.csv"'})


# ── Sales ────────────────────────────────────────────────────────────────
_STAGE_MAP = {"trial": "demo", "paid": "won"}


def _stage(value: str | None) -> str:
    raw = (value or "lead").lower()
    raw = _STAGE_MAP.get(raw, raw)
    return raw if raw in PIPELINE_STAGES else "lead"


def _lead_row(lead: Lead) -> dict:
    return {
        "id": lead.id,
        "school_name": lead.school_name,
        "contact_name": lead.contact_name or "",
        "contact_email": lead.contact_email or "",
        "contact_phone": lead.contact_phone or "",
        "stage": _stage(lead.stage),
        "source": lead.source or "",
        "owner": lead.owner or lead.created_by or "",
        "value": _money(lead.value),
        "next_follow_up": _iso(lead.next_follow_up),
        "students_count": int(lead.students_count or 0),
        "region": lead.region or "",
        "lost_reason": lead.lost_reason or "",
        "last_contact_at": _iso(lead.last_contact_at),
        "notes": lead.notes or "",
        "created_by": lead.created_by or "",
        "created_at": _iso(lead.created_at),
        "updated_at": _iso(lead.updated_at),
    }


def _leads(db: Session) -> list[dict]:
    rows = [_lead_row(lead) for lead in db.query(Lead).all()]
    rows.sort(key=lambda r: (r["created_at"] or "", r["id"]), reverse=True)
    return rows


def _sales_overview(db: Session) -> dict:
    leads = _leads(db)
    today = date.today()
    month_key = _month_key(today)
    open_stages = ("lead", "contacted", "demo", "proposal", "negotiation")
    open_leads = [l for l in leads if l["stage"] in open_stages]
    pipeline_value = sum((_dec(l["value"]) for l in open_leads), ZERO)
    won = [l for l in leads if l["stage"] == "won"]
    won_month = [l for l in won if (l["updated_at"] or l["created_at"] or "")[:7] == month_key]
    lost = [l for l in leads if l["stage"] == "lost"]
    closed = len(won) + len(lost)
    funnel = [{"stage": s, "count": sum(1 for l in leads if l["stage"] == s),
               "value": _money(sum((_dec(l["value"]) for l in leads if l["stage"] == s), ZERO))}
              for s in PIPELINE_STAGES]
    reasons: dict[str, int] = {}
    for l in lost:
        key = l["lost_reason"] or "unspecified"
        reasons[key] = reasons.get(key, 0) + 1
    sources: dict[str, int] = {}
    for l in leads:
        key = l["source"] or "unspecified"
        sources[key] = sources.get(key, 0) + 1
    followups = [l for l in open_leads if l["next_follow_up"] and l["next_follow_up"] <= today.isoformat()]
    return {
        "team": "sales",
        "generated_at": _iso(_now()),
        "kpis": {
            "pipeline_value": _money(pipeline_value),
            "open_leads": len(open_leads),
            "won_count": len(won),
            "won_this_month": _money(sum((_dec(l["value"]) for l in won_month), ZERO)),
            "won_this_month_count": len(won_month),
            "win_rate": round(len(won) / closed * 100, 1) if closed else 0.0,
            "followups_due": len(followups),
            "total_leads": len(leads),
        },
        "stages": list(PIPELINE_STAGES),
        "leads": leads,
        "funnel": funnel,
        "lost_reasons": sorted(({"reason": k, "count": v} for k, v in reasons.items()), key=lambda r: r["count"], reverse=True),
        "sources": sorted(({"source": k, "count": v} for k, v in sources.items()), key=lambda r: r["count"], reverse=True),
        "followups": followups[:8],
    }


@router.get("/workspace/sales/overview")
def sales_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "sales")
    return _sales_overview(db)


@router.get("/workspace/sales/leads")
def sales_leads(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "sales")
    rows = _leads(db)
    return {"items": rows, "total": len(rows), "stages": list(PIPELINE_STAGES)}


class LeadBody(BaseModel):
    school_name: str = Field(..., min_length=1, max_length=255)
    contact_name: str = ""
    contact_email: str = ""
    contact_phone: str = ""
    region: str = ""
    students_count: int = Field(default=0, ge=0)
    source: str = ""
    owner: str = ""
    value: float = Field(default=0, ge=0)
    next_follow_up: date | None = None
    notes: str = ""
    stage: str = "lead"


class LeadPatchBody(BaseModel):
    school_name: str | None = None
    contact_name: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    region: str | None = None
    students_count: int | None = Field(default=None, ge=0)
    source: str | None = None
    owner: str | None = None
    value: float | None = Field(default=None, ge=0)
    next_follow_up: date | None = None
    notes: str | None = None
    stage: str | None = None
    lost_reason: str | None = None


@router.post("/workspace/sales/leads", status_code=status.HTTP_201_CREATED)
def sales_create_lead(body: LeadBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "sales")
    stage = _stage(body.stage)
    if body.stage.lower() not in PIPELINE_STAGES:
        raise HTTPException(status_code=422, detail="Unknown pipeline stage")
    lead = Lead(
        school_name=body.school_name.strip(), contact_name=body.contact_name, contact_email=body.contact_email,
        contact_phone=body.contact_phone, stage=stage, notes=body.notes, created_by=_actor(user, payload),
        source=body.source, owner=body.owner, value=_dec(body.value), next_follow_up=body.next_follow_up,
        students_count=body.students_count, region=body.region,
    )
    db.add(lead)
    record_audit(db, "lead.create", "lead", 0, detail=f"school={lead.school_name} stage={stage}", actor=_actor(user, payload))
    db.commit()
    db.refresh(lead)
    return _lead_row(lead)


@router.patch("/workspace/sales/leads/{lead_id}")
def sales_update_lead(lead_id: int, body: LeadPatchBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "sales")
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    data = body.model_dump(exclude_unset=True)
    if "stage" in data and data["stage"] is not None:
        if data["stage"].lower() not in PIPELINE_STAGES:
            raise HTTPException(status_code=422, detail="Unknown pipeline stage")
        lead.stage = data["stage"].lower()
        lead.last_contact_at = _now()
    for field in ("school_name", "contact_name", "contact_email", "contact_phone", "region", "source", "owner", "notes", "lost_reason"):
        if field in data and data[field] is not None:
            setattr(lead, field, data[field])
    if "students_count" in data and data["students_count"] is not None:
        lead.students_count = int(data["students_count"])
    if "value" in data and data["value"] is not None:
        lead.value = _dec(data["value"])
    if "next_follow_up" in data:
        lead.next_follow_up = data["next_follow_up"]
    record_audit(db, "lead.update", "lead", lead.id, detail=f"stage={lead.stage}", actor=_actor(user, payload))
    db.commit()
    db.refresh(lead)
    return _lead_row(lead)


@router.post("/workspace/sales/leads/{lead_id}/convert", status_code=status.HTTP_201_CREATED)
def sales_convert_lead(lead_id: int, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    """Turn a won lead into a school record. Licensing stays in Licences (owner)."""
    user = _authorize(db, payload, "sales")
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    slug = re.sub(r"[^a-z0-9]+", "-", lead.school_name.lower()).strip("-") or "school"
    existing_domains = {c.domain for c in db.query(Customer).all()}
    domain = f"{slug}.et"
    suffix = 1
    while domain in existing_domains:
        suffix += 1
        domain = f"{slug}-{suffix}.et"
    existing_codes = {c.school_code for c in db.query(Customer).all()}
    code = f"SCH-{(db.query(Customer).count() + 1):04d}"
    while code in existing_codes:
        code = f"SCH-{int(code.split('-')[1]) + 1:04d}"
    school = Customer(
        name=lead.school_name, domain=domain, email=lead.contact_email or f"office@{domain}",
        phone=lead.contact_phone or "", school_code=code, school_type="main",
        city=lead.region or "", notes=f"Converted from lead #{lead.id}",
    )
    db.add(school)
    db.flush()
    lead.stage = "won"
    lead.last_contact_at = _now()
    record_audit(db, "lead.convert", "lead", lead.id, detail=f"school={lead.school_name} code={code}", actor=_actor(user, payload))
    db.commit()
    return {"lead_id": lead.id, "customer_id": school.id, "school_code": code, "domain": domain, "stage": "won"}


# ── Support ──────────────────────────────────────────────────────────────
_SLA_HOURS = {"high": 4, "normal": 24, "low": 48}


def _ticket_row(ticket: Ticket, names: dict[int, str], notes_count: int = 0) -> dict:
    now = _now()
    status = (ticket.status or "open").lower()
    sla_due = ticket.sla_due
    if sla_due is None and ticket.created_at is not None:
        sla_due = ticket.created_at + timedelta(hours=_SLA_HOURS.get(ticket.priority or "normal", 24))
    overdue = bool(status in ("open", "in_progress") and sla_due is not None and sla_due < now)
    return {
        "id": ticket.id,
        "customer_id": ticket.customer_id,
        "school": names.get(ticket.customer_id, "") if ticket.customer_id else "",
        "subject": ticket.subject,
        "body": ticket.body or "",
        "status": status,
        "priority": ticket.priority or "normal",
        "category": ticket.category or "general",
        "channel": ticket.channel or "portal",
        "assigned_to": ticket.assigned_to or "",
        "created_by": ticket.created_by or "",
        "sla_due": _iso(sla_due),
        "sla_overdue": overdue,
        "first_response_at": _iso(ticket.first_response_at),
        "resolved_at": _iso(ticket.resolved_at),
        "created_at": _iso(ticket.created_at),
        "updated_at": _iso(ticket.updated_at),
        "notes_count": notes_count,
    }


def _tickets(db: Session) -> list[dict]:
    names = _school_names(db)
    counts: dict[int, int] = {}
    for n in db.query(TicketNote).all():
        counts[n.ticket_id] = counts.get(n.ticket_id, 0) + 1
    rows = [_ticket_row(t, names, counts.get(t.id, 0)) for t in db.query(Ticket).all()]
    rows.sort(key=lambda r: (r["created_at"] or "", r["id"]), reverse=True)
    return rows


def _support_overview(db: Session) -> dict:
    tickets = _tickets(db)
    opened = [t for t in tickets if t["status"] in ("open", "in_progress")]
    overdue = [t for t in opened if t["sla_overdue"]]
    week = (date.today() - timedelta(days=6)).isoformat()
    volume: dict[str, dict] = {}
    for offset in range(7):
        day = (date.today() - timedelta(days=6 - offset)).isoformat()
        volume[day] = {"day": day, "opened": 0, "resolved": 0}
    for t in tickets:
        created = (t["created_at"] or "")[:10]
        if created in volume:
            volume[created]["opened"] += 1
        resolved = (t["resolved_at"] or "")[:10]
        if resolved in volume:
            volume[resolved]["resolved"] += 1
    return {
        "team": "support",
        "generated_at": _iso(_now()),
        "kpis": {
            "open": sum(1 for t in tickets if t["status"] == "open"),
            "in_progress": sum(1 for t in tickets if t["status"] == "in_progress"),
            "resolved": sum(1 for t in tickets if t["status"] in ("resolved", "closed")),
            "total": len(tickets),
            "sla_breaches": len(overdue),
            "unassigned": sum(1 for t in opened if not t["assigned_to"]),
            "high_priority_open": sum(1 for t in opened if t["priority"] == "high"),
        },
        "tickets": tickets,
        "by_status": [{"status": s, "count": sum(1 for t in tickets if t["status"] == s)} for s in TICKET_STATUSES],
        "by_priority": [{"priority": p, "count": sum(1 for t in opened if t["priority"] == p)} for p in TICKET_PRIORITIES],
        "volume": list(volume.values()),
        "schools": _school_picker_rows(db),
    }


@router.get("/workspace/support/overview")
def support_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "support")
    return _support_overview(db)


@router.get("/workspace/support/tickets")
def support_tickets(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "support")
    rows = _tickets(db)
    return {"items": rows, "total": len(rows)}


@router.get("/workspace/support/tickets/{ticket_id}")
def support_ticket_detail(ticket_id: int, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "support")
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    names = _school_names(db)
    notes = [n for n in db.query(TicketNote).all() if n.ticket_id == ticket_id]
    notes.sort(key=lambda n: (n.created_at or datetime.min, n.id), reverse=True)
    row = _ticket_row(ticket, names, len(notes))
    row["notes"] = [{"id": n.id, "body": n.body, "author": n.author or "", "created_at": _iso(n.created_at)} for n in notes]
    return row


def _validate_school(db: Session, customer_id: int | None) -> Customer | None:
    if customer_id is None:
        return None
    school = db.query(Customer).filter(Customer.id == customer_id).first()
    if school is None:
        raise HTTPException(status_code=400, detail="School not found")
    return school


class TicketBody(BaseModel):
    customer_id: int | None = None
    subject: str = Field(..., min_length=1, max_length=255)
    body: str = ""
    priority: str = "normal"
    category: str = "general"
    channel: str = "portal"
    assigned_to: str = ""


class TicketPatchBody(BaseModel):
    status: str | None = None
    priority: str | None = None
    assigned_to: str | None = None
    category: str | None = None
    channel: str | None = None


class NoteBody(BaseModel):
    body: str = Field(..., min_length=1)


@router.post("/workspace/support/tickets", status_code=status.HTTP_201_CREATED)
def support_create_ticket(body: TicketBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "support")
    _validate_school(db, body.customer_id)
    if body.priority not in TICKET_PRIORITIES:
        raise HTTPException(status_code=422, detail="Unknown priority")
    now = _now()
    ticket = Ticket(
        customer_id=body.customer_id, subject=body.subject.strip(), body=body.body, status="open",
        priority=body.priority, assigned_to=body.assigned_to, created_by=_actor(user, payload),
        category=body.category, channel=body.channel,
        sla_due=now + timedelta(hours=_SLA_HOURS.get(body.priority, 24)),
    )
    db.add(ticket)
    record_audit(db, "ticket.create", "ticket", 0, detail=f"subject={ticket.subject}", actor=_actor(user, payload))
    db.commit()
    db.refresh(ticket)
    return _ticket_row(ticket, _school_names(db))


@router.patch("/workspace/support/tickets/{ticket_id}")
def support_update_ticket(ticket_id: int, body: TicketPatchBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "support")
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    data = body.model_dump(exclude_unset=True)
    if "priority" in data and data["priority"] is not None:
        if data["priority"] not in TICKET_PRIORITIES:
            raise HTTPException(status_code=422, detail="Unknown priority")
        ticket.priority = data["priority"]
        ticket.sla_due = (ticket.created_at or _now()) + timedelta(hours=_SLA_HOURS[data["priority"]])
    if "status" in data and data["status"] is not None:
        if data["status"] not in TICKET_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status")
        if ticket.first_response_at is None and data["status"] != "open":
            ticket.first_response_at = _now()
        ticket.status = data["status"]
        if data["status"] in ("resolved", "closed"):
            ticket.resolved_at = _now()
        else:
            ticket.resolved_at = None
    for field in ("assigned_to", "category", "channel"):
        if field in data and data[field] is not None:
            setattr(ticket, field, data[field])
    record_audit(db, "ticket.update", "ticket", ticket.id, detail=f"status={ticket.status}", actor=_actor(user, payload))
    db.commit()
    db.refresh(ticket)
    return _ticket_row(ticket, _school_names(db))


@router.post("/workspace/support/tickets/{ticket_id}/notes", status_code=status.HTTP_201_CREATED)
def support_add_note(ticket_id: int, body: NoteBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "support")
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    note = TicketNote(ticket_id=ticket.id, body=body.body, author=_actor(user, payload))
    db.add(note)
    if ticket.first_response_at is None:
        ticket.first_response_at = _now()
    record_audit(db, "ticket.note", "ticket", ticket.id, detail="note added", actor=_actor(user, payload))
    db.commit()
    db.refresh(note)
    return {"id": note.id, "ticket_id": ticket.id, "body": note.body, "author": note.author, "created_at": _iso(note.created_at)}


@router.get("/workspace/support/schools")
def support_schools(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    """Typed school objects for the picker — never a string rendered as a list."""
    _authorize(db, payload, "support")
    rows = _school_picker_rows(db)
    return {"items": rows, "total": len(rows)}


# ── Operations ───────────────────────────────────────────────────────────
def _incident_rows(db: Session) -> list[dict]:
    names = _school_names(db)
    rows = [
        {
            "id": i.id,
            "customer_id": i.customer_id,
            "school": names.get(i.customer_id, "") if i.customer_id else "",
            "title": i.title,
            "severity": i.severity or "medium",
            "status": i.status or "open",
            "notes": i.notes or "",
            "owner": getattr(i, "owner", "") or "",
            "postmortem_url": getattr(i, "postmortem_url", "") or "",
            "created_by": i.created_by or "",
            "created_at": _iso(i.created_at),
            "updated_at": _iso(i.updated_at),
            "resolved_at": _iso(i.resolved_at),
        }
        for i in db.query(Incident).all()
    ]
    rows.sort(key=lambda r: (r["created_at"] or "", r["id"]), reverse=True)
    return rows


def _behind_minimum(db: Session) -> tuple[str | None, list[dict]]:
    updates = db.query(Update).all()
    minimum = "0.0.0"
    for u in updates:
        if u.min_version and _version_key(u.min_version) > _version_key(minimum):
            minimum = u.min_version
    if _version_key(minimum) <= (0, 0, 0):
        return None, []
    fleet = _fleet(db)
    behind = [f for f in fleet if f["version"] and _version_key(f["version"]) < _version_key(minimum)]
    return minimum, behind


def _operations_overview(db: Session) -> dict:
    fleet = _fleet(db)
    incidents = _incident_rows(db)
    now = _now()
    licences = _license_state_by_customer(db)
    online = sum(1 for f in fleet if f["presence"] == "online")
    stale = sum(1 for f in fleet if f["presence"] == "stale")
    offline = sum(1 for f in fleet if f["presence"] == "offline")
    open_incidents = [i for i in incidents if i["status"] in ("open", "investigating")]

    alerts: list[dict] = []
    for f in fleet:
        if f["presence"] == "offline":
            alerts.append({"kind": "offline", "severity": "high", "title": f["name"], "detail": f["last_seen_at"] or "", "school_id": f["id"]})
    for row in licences.values():
        expires = _parse_dt(row["expires_at"])
        if row["effective_status"] == "active" and expires and expires <= now + timedelta(days=30):
            alerts.append({"kind": "licence_expiring", "severity": "medium", "title": row["school"], "detail": row["expires_at"] or "", "school_id": row["customer_id"]})
    minimum = (_behind_minimum(db)[0])
    if minimum:
        for f in _behind_minimum(db)[1]:
            alerts.append({"kind": "version_behind", "severity": "low", "title": f["name"], "detail": f["version"], "school_id": f["id"]})

    heartbeats = db.query(Heartbeat).all()
    days = _last_days(14)
    seen_by_day: dict[str, set[int]] = {d: set() for d in days}
    for hb in heartbeats:
        if hb.recorded_at is None:
            continue
        key = hb.recorded_at.date().isoformat()
        if key in seen_by_day:
            seen_by_day[key].add(hb.customer_id)
    total_schools = len(fleet) or 1
    uptime = [{"day": d, "online_pct": round(len(seen_by_day[d]) / total_schools * 100, 1), "schools": len(seen_by_day[d])} for d in days if seen_by_day[d]]

    return {
        "team": "operations",
        "generated_at": _iso(_now()),
        "kpis": {
            "schools": len(fleet),
            "online": online,
            "stale": stale,
            "offline": offline,
            "open_incidents": len(open_incidents),
            "critical_incidents": sum(1 for i in open_incidents if i["severity"] == "critical"),
            "alerts": len(alerts),
        },
        "fleet": fleet,
        "incidents": incidents,
        "alerts": alerts[:30],
        "uptime": uptime,
        "schools": _school_picker_rows(db),
    }


def _last_days(count: int) -> list[str]:
    today = date.today()
    return [(today - timedelta(days=count - 1 - i)).isoformat() for i in range(count)]


@router.get("/workspace/operations/overview")
def operations_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "operations")
    return _operations_overview(db)


@router.get("/workspace/operations/incidents")
def operations_incidents(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "operations")
    rows = _incident_rows(db)
    return {"items": rows, "total": len(rows)}


class IncidentBody(BaseModel):
    customer_id: int | None = None
    title: str = Field(..., min_length=1, max_length=255)
    severity: str = "medium"
    notes: str = ""
    owner: str = ""
    postmortem_url: str = ""


class IncidentPatchBody(BaseModel):
    status: str | None = None
    severity: str | None = None
    owner: str | None = None
    notes: str | None = None
    postmortem_url: str | None = None


@router.post("/workspace/operations/incidents", status_code=status.HTTP_201_CREATED)
def operations_create_incident(body: IncidentBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "operations")
    _validate_school(db, body.customer_id)
    if body.severity not in INCIDENT_SEVERITIES:
        raise HTTPException(status_code=422, detail="Unknown severity")
    incident = Incident(
        customer_id=body.customer_id, title=body.title.strip(), severity=body.severity, notes=body.notes,
        created_by=_actor(user, payload), owner=body.owner, postmortem_url=body.postmortem_url,
    )
    db.add(incident)
    record_audit(db, "incident.create", "incident", 0, detail=f"title={incident.title} severity={body.severity}", actor=_actor(user, payload))
    db.commit()
    db.refresh(incident)
    return next((r for r in _incident_rows(db) if r["id"] == incident.id), {"id": incident.id})


@router.patch("/workspace/operations/incidents/{incident_id}")
def operations_update_incident(incident_id: int, body: IncidentPatchBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "operations")
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    data = body.model_dump(exclude_unset=True)
    if "severity" in data and data["severity"] is not None:
        if data["severity"] not in INCIDENT_SEVERITIES:
            raise HTTPException(status_code=422, detail="Unknown severity")
        incident.severity = data["severity"]
    if "status" in data and data["status"] is not None:
        if data["status"] not in INCIDENT_STATUSES:
            raise HTTPException(status_code=422, detail="Unknown status")
        incident.status = data["status"]
        incident.resolved_at = _now() if data["status"] == "resolved" else None
    for field in ("owner", "notes", "postmortem_url"):
        if field in data and data[field] is not None:
            setattr(incident, field, data[field])
    record_audit(db, "incident.update", "incident", incident.id, detail=f"status={incident.status}", actor=_actor(user, payload))
    db.commit()
    db.refresh(incident)
    return next((r for r in _incident_rows(db) if r["id"] == incident.id), {"id": incident.id})


# ── Developer ────────────────────────────────────────────────────────────
def _release_rows(db: Session, fleet: list[dict]) -> list[dict]:
    adoption: dict[str, int] = {}
    for f in fleet:
        adoption[f["version"]] = adoption.get(f["version"], 0) + 1
    rows = []
    for u in db.query(Update).all():
        rows.append({
            "id": u.id,
            "version": u.version,
            "changelog": u.changelog or "",
            "file_size": int(u.file_size or 0),
            "checksum": u.checksum or "",
            "is_mandatory": bool(u.is_mandatory),
            "min_version": u.min_version or "0.0.0",
            "rollout_percent": int(getattr(u, "rollout_percent", 100) if getattr(u, "rollout_percent", None) is not None else 100),
            "channel": getattr(u, "channel", "") or "stable",
            "created_at": _iso(u.created_at),
            "released_at": _iso(getattr(u, "released_at", None)),
            "adoption": adoption.get(u.version, 0),
            "has_package": bool(u.file_size),
        })
    rows.sort(key=lambda r: (_version_key(r["version"]), r["id"]), reverse=True)
    return rows


def _developer_overview(db: Session) -> dict:
    fleet = _fleet(db)
    releases = _release_rows(db, fleet)
    latest = releases[0]["version"] if releases else None
    adoption_map: dict[str, int] = {}
    for f in fleet:
        key = f["version"] or "unknown"
        adoption_map[key] = adoption_map.get(key, 0) + 1
    adoption = sorted(({"version": k, "schools": v} for k, v in adoption_map.items()),
                      key=lambda r: _version_key(r["version"] if r["version"] != "unknown" else "0"), reverse=True)
    up_to_date = sum(1 for f in fleet if latest and f["version"] == latest)
    behind = sum(1 for f in fleet if latest and f["version"] and _version_key(f["version"]) < _version_key(latest))
    return {
        "team": "developer",
        "generated_at": _iso(_now()),
        "kpis": {
            "releases": len(releases),
            "latest_version": latest or "",
            "schools": len(fleet),
            "up_to_date": up_to_date,
            "behind": behind,
            "mandatory_releases": sum(1 for r in releases if r["is_mandatory"]),
        },
        "releases": releases,
        "adoption": adoption,
        "fleet": fleet,
        "service": {"database": "ok", "control_center_version": VERSION},
    }


@router.get("/workspace/developer/overview")
def developer_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "developer")
    return _developer_overview(db)


@router.get("/workspace/developer/releases")
def developer_releases(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "developer")
    rows = _release_rows(db, _fleet(db))
    return {"items": rows, "total": len(rows)}


class ReleaseBody(BaseModel):
    version: str = Field(..., min_length=5, max_length=50)
    min_version: str = "0.0.0"
    changelog: str = ""
    is_mandatory: bool = False
    rollout_percent: int = Field(default=100, ge=0, le=100)
    channel: str = "stable"


class ReleasePatchBody(BaseModel):
    rollout_percent: int | None = Field(default=None, ge=0, le=100)
    channel: str | None = None
    is_mandatory: bool | None = None
    changelog: str | None = None
    min_version: str | None = None


@router.post("/workspace/developer/releases", status_code=status.HTTP_201_CREATED)
def developer_create_release(body: ReleaseBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "developer")
    version = body.version.strip()
    if not SEMVER_RE.match(version):
        raise HTTPException(status_code=422, detail="Version must look like 1.4.0 (semver: major.minor.patch)")
    if not SEMVER_RE.match(body.min_version.strip() or "0.0.0"):
        raise HTTPException(status_code=422, detail="Minimum version must look like 1.2.0")
    if body.channel not in ("stable", "beta"):
        raise HTTPException(status_code=422, detail="Channel must be stable or beta")
    existing = {u.version for u in db.query(Update).all()}
    if version in existing:
        raise HTTPException(status_code=400, detail="Version already exists")
    release = Update(
        version=version, changelog=body.changelog, file_path=f"staged/zenova-{version}.tar.gz",
        file_size=0, checksum="", is_mandatory=body.is_mandatory, min_version=body.min_version.strip() or "0.0.0",
        rollout_percent=body.rollout_percent, channel=body.channel,
        released_at=_now() if body.rollout_percent > 0 else None,
    )
    db.add(release)
    record_audit(db, "release.create", "release", 0, detail=f"version={version} rollout={body.rollout_percent}", actor=_actor(user, payload))
    db.commit()
    db.refresh(release)
    return next((r for r in _release_rows(db, _fleet(db)) if r["id"] == release.id), {"id": release.id})


@router.patch("/workspace/developer/releases/{release_id}")
def developer_update_release(release_id: int, body: ReleasePatchBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "developer")
    release = db.query(Update).filter(Update.id == release_id).first()
    if release is None:
        raise HTTPException(status_code=404, detail="Release not found")
    data = body.model_dump(exclude_unset=True)
    if "channel" in data and data["channel"] is not None:
        if data["channel"] not in ("stable", "beta"):
            raise HTTPException(status_code=422, detail="Channel must be stable or beta")
        release.channel = data["channel"]
    if "min_version" in data and data["min_version"] is not None:
        if not SEMVER_RE.match(data["min_version"]):
            raise HTTPException(status_code=422, detail="Minimum version must look like 1.2.0")
        release.min_version = data["min_version"]
    if "rollout_percent" in data and data["rollout_percent"] is not None:
        release.rollout_percent = int(data["rollout_percent"])
        if release.rollout_percent > 0 and release.released_at is None:
            release.released_at = _now()
    if "is_mandatory" in data and data["is_mandatory"] is not None:
        release.is_mandatory = bool(data["is_mandatory"])
    if "changelog" in data and data["changelog"] is not None:
        release.changelog = data["changelog"]
    record_audit(db, "release.update", "release", release.id, detail=f"version={release.version} rollout={getattr(release, 'rollout_percent', 100)}", actor=_actor(user, payload))
    db.commit()
    return next((r for r in _release_rows(db, _fleet(db)) if r["id"] == release.id), {"id": release.id})


# ── Printing ─────────────────────────────────────────────────────────────
def _print_stage(value: str | None) -> str:
    raw = (value or "queued").lower()
    if raw == "done":
        return "delivered"
    return raw if raw in PRINT_STAGES else "queued"


def _job_rows(db: Session) -> list[dict]:
    names = _school_names(db)
    rows = [
        {
            "id": j.id,
            "customer_id": j.customer_id,
            "school": names.get(j.customer_id, "") if j.customer_id else "",
            "item": j.item,
            "item_type": getattr(j, "item_type", "") or "id_card",
            "quantity": int(j.quantity or 0),
            "status": _print_stage(j.status),
            "design_proof": getattr(j, "design_proof", "") or "",
            "assigned_to": getattr(j, "assigned_to", "") or "",
            "due_at": _iso(getattr(j, "due_at", None)),
            "notes": j.notes or "",
            "reprint_of": j.reprint_of,
            "requested_by": j.requested_by or "",
            "created_at": _iso(j.created_at),
            "updated_at": _iso(j.updated_at),
        }
        for j in db.query(PrintJob).all()
    ]
    rows.sort(key=lambda r: (r["created_at"] or "", r["id"]), reverse=True)
    return rows


def _stock_rows(db: Session) -> list[dict]:
    return [
        {"id": s.id, "item": s.item, "label": s.label or s.item, "quantity": int(s.quantity or 0),
         "reorder_level": int(s.reorder_level or 0), "unit": s.unit or "pcs",
         "low": int(s.quantity or 0) <= int(s.reorder_level or 0), "updated_at": _iso(s.updated_at)}
        for s in db.query(PrintStock).all()
    ]


def _printing_overview(db: Session) -> dict:
    jobs = _job_rows(db)
    week_cut = (date.today() - timedelta(days=6)).isoformat()
    delivered_week = [j for j in jobs if j["status"] == "delivered" and (j["updated_at"] or j["created_at"] or "")[:10] >= week_cut]
    days = _last_days(14)
    throughput = {d: 0 for d in days}
    for j in jobs:
        if j["status"] == "delivered":
            key = (j["updated_at"] or j["created_at"] or "")[:10]
            if key in throughput:
                throughput[key] += 1
    return {
        "team": "printing",
        "generated_at": _iso(_now()),
        "kpis": {
            "queued": sum(1 for j in jobs if j["status"] == "queued"),
            "in_progress": sum(1 for j in jobs if j["status"] in ("printing", "quality_check")),
            "ready": sum(1 for j in jobs if j["status"] == "ready"),
            "delivered_week": len(delivered_week),
            "failed": sum(1 for j in jobs if j["status"] == "failed"),
            "total": len(jobs),
            "cards_this_week": sum(j["quantity"] for j in delivered_week),
        },
        "jobs": jobs,
        "by_stage": [{"stage": s, "count": sum(1 for j in jobs if j["status"] == s)} for s in PRINT_STAGES],
        "throughput": [{"day": d, "delivered": throughput[d]} for d in days],
        "stock": _stock_rows(db),
        "schools": _school_picker_rows(db),
    }


@router.get("/workspace/printing/overview")
def printing_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "printing")
    return _printing_overview(db)


@router.get("/workspace/printing/jobs")
def printing_jobs(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "printing")
    rows = _job_rows(db)
    return {"items": rows, "total": len(rows)}


class PrintJobBody(BaseModel):
    item: str = Field(..., min_length=1, max_length=255)
    item_type: str = "id_card"
    quantity: int = Field(default=1, gt=0)
    customer_id: int | None = None
    notes: str = ""
    design_proof: str = ""
    assigned_to: str = ""
    due_at: date | None = None


class PrintJobPatchBody(BaseModel):
    status: str | None = None
    assigned_to: str | None = None
    notes: str | None = None
    design_proof: str | None = None
    due_at: date | None = None


@router.post("/workspace/printing/jobs", status_code=status.HTTP_201_CREATED)
def printing_create_job(body: PrintJobBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "printing")
    _validate_school(db, body.customer_id)
    job = PrintJob(
        customer_id=body.customer_id, item=body.item.strip(), quantity=body.quantity, status="queued",
        notes=body.notes, requested_by=_actor(user, payload), item_type=body.item_type,
        design_proof=body.design_proof, assigned_to=body.assigned_to, due_at=body.due_at,
    )
    db.add(job)
    record_audit(db, "print.create", "print_job", 0, detail=f"item={job.item} qty={job.quantity}", actor=_actor(user, payload))
    db.commit()
    db.refresh(job)
    return next((r for r in _job_rows(db) if r["id"] == job.id), {"id": job.id})


@router.patch("/workspace/printing/jobs/{job_id}")
def printing_update_job(job_id: int, body: PrintJobPatchBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "printing")
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Print job not found")
    data = body.model_dump(exclude_unset=True)
    if "status" in data and data["status"] is not None:
        if data["status"] not in PRINT_STAGES:
            raise HTTPException(status_code=422, detail="Unknown print stage")
        job.status = data["status"]
    for field in ("assigned_to", "notes", "design_proof"):
        if field in data and data[field] is not None:
            setattr(job, field, data[field])
    if "due_at" in data:
        job.due_at = data["due_at"]
    record_audit(db, "print.update", "print_job", job.id, detail=f"status={job.status}", actor=_actor(user, payload))
    db.commit()
    db.refresh(job)
    return next((r for r in _job_rows(db) if r["id"] == job.id), {"id": job.id})


class ReprintBody(BaseModel):
    reason: str = ""


@router.post("/workspace/printing/jobs/{job_id}/reprint", status_code=status.HTTP_201_CREATED)
def printing_reprint(job_id: int, body: ReprintBody | None = None, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "printing")
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="Print job not found")
    reason = (body.reason if body else "").strip()
    copy = PrintJob(
        customer_id=job.customer_id, item=job.item, quantity=job.quantity, status="queued",
        notes=f"Reprint: {reason}" if reason else "Reprint", reprint_of=job.id, requested_by=_actor(user, payload),
        item_type=getattr(job, "item_type", "") or "id_card",
        design_proof=getattr(job, "design_proof", "") or "", due_at=getattr(job, "due_at", None),
    )
    db.add(copy)
    record_audit(db, "print.reprint", "print_job", job.id, detail=f"reason={reason or 'unspecified'}", actor=_actor(user, payload))
    db.commit()
    db.refresh(copy)
    return next((r for r in _job_rows(db) if r["id"] == copy.id), {"id": copy.id})


@router.get("/workspace/printing/stock")
def printing_stock(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "printing")
    rows = _stock_rows(db)
    return {"items": rows, "total": len(rows)}


class StockBody(BaseModel):
    item: str = Field(..., min_length=1, max_length=80)
    label: str = ""
    quantity: int = Field(default=0, ge=0)
    reorder_level: int = Field(default=0, ge=0)
    unit: str = "pcs"


class StockPatchBody(BaseModel):
    label: str | None = None
    quantity: int | None = Field(default=None, ge=0)
    reorder_level: int | None = Field(default=None, ge=0)
    unit: str | None = None


@router.post("/workspace/printing/stock", status_code=status.HTTP_201_CREATED)
def printing_create_stock(body: StockBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "printing")
    stock = PrintStock(item=body.item.strip(), label=body.label or body.item.strip(), quantity=body.quantity,
                       reorder_level=body.reorder_level, unit=body.unit or "pcs")
    db.add(stock)
    record_audit(db, "print.stock", "print_stock", 0, detail=f"item={stock.item} qty={body.quantity}", actor=_actor(user, payload))
    db.commit()
    db.refresh(stock)
    return next((r for r in _stock_rows(db) if r["id"] == stock.id), {"id": stock.id})


@router.patch("/workspace/printing/stock/{stock_id}")
def printing_update_stock(stock_id: int, body: StockPatchBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "printing")
    stock = db.query(PrintStock).filter(PrintStock.id == stock_id).first()
    if stock is None:
        raise HTTPException(status_code=404, detail="Stock item not found")
    data = body.model_dump(exclude_unset=True)
    for field in ("label", "quantity", "reorder_level", "unit"):
        if field in data and data[field] is not None:
            setattr(stock, field, data[field])
    record_audit(db, "print.stock", "print_stock", stock.id, detail=f"item={stock.item} qty={stock.quantity}", actor=_actor(user, payload))
    db.commit()
    return next((r for r in _stock_rows(db) if r["id"] == stock.id), {"id": stock.id})


# ── Manager ──────────────────────────────────────────────────────────────
def _manager_overview(db: Session) -> dict:
    tickets = _tickets(db)
    jobs = _job_rows(db)
    incidents = _incident_rows(db)
    staff = db.query(StaffUser).all()
    requests = db.query(LicenceRequest).all()
    names = _school_names(db)
    leads = {l.id: l for l in db.query(Lead).all()}
    open_tickets = [t for t in tickets if t["status"] in ("open", "in_progress")]
    breaches = [t for t in open_tickets if t["sla_overdue"]]
    open_jobs = [j for j in jobs if j["status"] not in ("delivered", "failed")]
    open_incidents = [i for i in incidents if i["status"] in ("open", "investigating")]

    workload: dict[str, dict] = {}
    def _slot(person: str) -> dict:
        key = person or "unassigned"
        return workload.setdefault(key, {"person": key, "open_tickets": 0, "print_jobs": 0, "incidents": 0, "total": 0})
    for t in open_tickets:
        row = _slot(t["assigned_to"])
        row["open_tickets"] += 1
        row["total"] += 1
    for j in open_jobs:
        row = _slot(j["assigned_to"])
        row["print_jobs"] += 1
        row["total"] += 1
    for i in open_incidents:
        row = _slot(i["owner"])
        row["incidents"] += 1
        row["total"] += 1

    approvals = []
    for r in requests:
        lead = leads.get(r.lead_id)
        approvals.append({
            "id": r.id, "lead_id": r.lead_id, "school_name": lead.school_name if lead else f"Lead #{r.lead_id}",
            "contact_name": (lead.contact_name or lead.contact_email) if lead else "",
            "plan": r.plan, "seats": r.seats, "months": r.months, "status": r.status,
            "requested_by": r.requested_by or "", "created_at": _iso(r.created_at),
            "decided_by": r.decided_by or "", "decided_at": _iso(r.decided_at), "decision_note": r.decision_note or "",
        })
    approvals.sort(key=lambda r: (r["status"] != "pending", r["created_at"] or ""), reverse=False)

    week_cut = (date.today() - timedelta(days=6)).isoformat()
    week = {
        "tickets_resolved": sum(1 for t in tickets if t["status"] in ("resolved", "closed") and (t["resolved_at"] or t["updated_at"] or "")[:10] >= week_cut),
        "jobs_delivered": sum(1 for j in jobs if j["status"] == "delivered" and (j["updated_at"] or j["created_at"] or "")[:10] >= week_cut),
        "incidents_resolved": sum(1 for i in incidents if i["status"] == "resolved" and (i["resolved_at"] or i["updated_at"] or "")[:10] >= week_cut),
        "new_leads": sum(1 for l in leads.values() if _stage(l.stage) not in ("won", "lost")),
    }
    staff_rows = [
        {"id": u.id, "email": u.email, "team": tp.normalise_team(u.team) or "owner",
         "is_active": bool(u.is_active), "mfa_enabled": bool(u.totp_enabled),
         "last_login_at": _iso(u.last_login_at)}
        for u in staff
    ]
    staff_rows.sort(key=lambda r: (r["team"], r["email"]))
    return {
        "team": "manager",
        "generated_at": _iso(_now()),
        "kpis": {
            "open_tickets": len(open_tickets),
            "sla_breaches": len(breaches),
            "open_incidents": len(open_incidents),
            "pending_approvals": sum(1 for a in approvals if a["status"] == "pending"),
            "open_print_jobs": len(open_jobs),
            "staff": len(staff_rows),
            "staff_without_mfa": sum(1 for s in staff_rows if not s["mfa_enabled"]),
        },
        "workload": sorted(workload.values(), key=lambda r: r["total"], reverse=True),
        "sla_breaches": breaches,
        "approvals": approvals,
        "staff": staff_rows,
        "weekly": week,
        "tickets": open_tickets[:12],
        "print_jobs": open_jobs[:12],
    }


@router.get("/workspace/manager/overview")
def manager_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "manager")
    return _manager_overview(db)


class ApprovalBody(BaseModel):
    decision: str
    note: str = ""


@router.patch("/workspace/manager/approvals/{request_id}")
def manager_decide_approval(request_id: int, body: ApprovalBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "manager")
    if body.decision not in ("approved", "rejected"):
        raise HTTPException(status_code=422, detail="Decision must be approved or rejected")
    request = db.query(LicenceRequest).filter(LicenceRequest.id == request_id).first()
    if request is None:
        raise HTTPException(status_code=404, detail="Request not found")
    if request.status != "pending":
        raise HTTPException(status_code=400, detail="Request was already decided")
    request.status = body.decision
    request.decided_by = _actor(user, payload)
    request.decided_at = _now()
    request.decision_note = body.note
    record_audit(db, "approval.decide", "licence_request", request.id, detail=f"decision={body.decision}", actor=_actor(user, payload))
    db.commit()
    return {"id": request.id, "status": request.status}


# ── Director ─────────────────────────────────────────────────────────────
def _team_titles() -> dict[str, str]:
    return {key: tp.TEAM_TITLES.get(key, key) for key in tp.TEAM_ORDER}


def _director_overview(db: Session) -> dict:
    fleet = _fleet(db)
    licences = _license_state_by_customer(db)
    invoices = [i for i in _invoice_rows(db) if i["status"] not in ("void", "draft")]
    tax = _tax_summary(db)
    real_fleet = [f for f in fleet if not f["is_test"]]
    now = _now()
    today = date.today()

    active_schools = sum(1 for f in real_fleet if f["licence_status"] == "active")
    trial_schools = sum(1 for f in real_fleet if f["licence_status"] == "pending")
    at_risk = sum(1 for f in real_fleet if f["presence"] == "offline" or f["licence_status"] in ("suspended", "expired"))
    churned = sum(1 for f in real_fleet if not f["is_active"])
    expiring30 = sum(1 for row in licences.values() if row["effective_status"] == "active" and _parse_dt(row["expires_at"]) and _parse_dt(row["expires_at"]) <= now + timedelta(days=30))

    cut90 = (today - timedelta(days=90)).isoformat()
    recent = [i for i in invoices if (i["issued_at"] or "") >= cut90]
    avg_monthly = (sum((_dec(i["amount"]) for i in recent), ZERO) / Decimal("3")).quantize(CENT, rounding=ROUND_HALF_UP)

    billed = sum((_dec(i["amount"]) for i in invoices), ZERO)
    collected = sum((_dec(i["paid"]) for i in invoices), ZERO)
    outstanding = sum((_dec(i["balance"]) for i in invoices), ZERO)
    overdue = [i for i in invoices if i["status"] == "overdue"]
    overdue_amount = sum((_dec(i["balance"]) for i in overdue), ZERO)

    months = _last_months(6)
    growth = {m: {"month": m, "schools": 0, "billed": ZERO, "collected": ZERO} for m in months}
    schools_by_month: dict[str, int] = {}
    for c in db.query(Customer).all():
        if c.created_at is not None:
            key = _month_key(c.created_at)
            schools_by_month[key] = schools_by_month.get(key, 0) + 1
    running = 0
    for m in months:
        running += schools_by_month.get(m, 0)
        growth[m]["schools"] = running
    for inv in invoices:
        key = (inv["issued_at"] or "")[:7]
        if key in growth:
            growth[key]["billed"] += _dec(inv["amount"])
    for p in db.query(Payment).all():
        key = _month_key(p.paid_at)
        if key in growth:
            growth[key]["collected"] += _dec(p.amount)
    growth_rows = [{"month": m, "schools": growth[m]["schools"], "billed": _money(growth[m]["billed"]), "collected": _money(growth[m]["collected"])} for m in months]

    by_school: dict[str, Decimal] = {}
    for inv in invoices:
        by_school[inv["school"]] = by_school.get(inv["school"], ZERO) + _dec(inv["amount"])
    top_schools = sorted(({"school": k, "revenue": _money(v)} for k, v in by_school.items()), key=lambda r: r["revenue"], reverse=True)[:8]

    risks: list[dict] = []
    for row in licences.values():
        expires = _parse_dt(row["expires_at"])
        if row["effective_status"] == "active" and expires and expires <= now + timedelta(days=30):
            risks.append({"kind": "licence_expiring", "severity": "high", "title": row["school"], "detail": row["expires_at"] or ""})
    for inv in overdue[:10]:
        risks.append({"kind": "invoice_overdue", "severity": "medium", "title": inv["school"], "detail": str(inv["days_overdue"])})
    for f in real_fleet:
        if f["presence"] == "offline":
            risks.append({"kind": "school_offline", "severity": "medium", "title": f["name"], "detail": f["last_seen_at"] or ""})

    return {
        "team": "director",
        "generated_at": _iso(_now()),
        "read_only": True,
        "currency": tax["currency"],
        "kpis": {
            "arr_estimate": _money(avg_monthly * 12),
            "mrr_estimate": _money(avg_monthly),
            "schools_total": len(real_fleet),
            "schools_active": active_schools,
            "schools_trial": trial_schools,
            "schools_at_risk": at_risk,
            "schools_churned": churned,
            "billed": _money(billed),
            "collected": _money(collected),
            "outstanding": _money(outstanding),
            "collection_rate": round(float(collected / billed * 100), 1) if billed > ZERO else 0.0,
            "expiring_30_days": expiring30,
            "overdue_amount": _money(overdue_amount),
            "net_profit": tax["net_profit"],
        },
        "growth": growth_rows,
        "top_schools": top_schools,
        "risks": risks[:20],
        "licence_mix": [
            {"status": st, "count": sum(1 for row in licences.values() if row["effective_status"] == st)}
            for st in ("active", "pending", "suspended", "expired", "revoked")
        ],
        "team_titles": _team_titles(),
    }


@router.get("/workspace/director/overview")
def director_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "director")
    return _director_overview(db)


# ── New teams: implementation, customer-success, security, marketing, hardware ──
@router.get("/workspace/implementation/overview")
def implementation_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "implementation")
    fleet = _fleet(db)
    cut = (date.today() - timedelta(days=30)).isoformat()
    schools = []
    for f in fleet:
        if f["licence_status"] == "active" and f["presence"] == "online":
            stage = "live"
        elif f["presence"] in ("online", "stale"):
            stage = "installed"
        elif f["licence_status"] == "active":
            stage = "onboarding"
        else:
            stage = "not_started"
        schools.append({"id": f["id"], "name": f["name"], "school_code": f["school_code"], "stage": stage,
                        "presence": f["presence"], "licence_status": f["licence_status"], "last_seen_at": f["last_seen_at"]})
    stage_order = ("live", "installed", "onboarding", "not_started")
    recent_schools = [c for c in db.query(Customer).all() if c.created_at is not None and c.created_at.date().isoformat() >= cut and not bool(getattr(c, "is_test", False))]
    return {
        "team": "implementation",
        "generated_at": _iso(_now()),
        "kpis": {
            "schools": len(schools),
            "live": sum(1 for s in schools if s["stage"] == "live"),
            "in_progress": sum(1 for s in schools if s["stage"] in ("installed", "onboarding")),
            "not_started": sum(1 for s in schools if s["stage"] == "not_started"),
            "new_last_30_days": len(recent_schools),
        },
        "by_stage": [{"stage": s, "count": sum(1 for x in schools if x["stage"] == s)} for s in stage_order],
        "schools": schools,
        "note": "Onboarding stages are derived from heartbeat presence and licence state; install dates are not recorded yet.",
    }


def _health_rows(db: Session) -> list[dict]:
    fleet = [f for f in _fleet(db) if not f["is_test"]]
    tickets = _tickets(db)
    licences = _license_state_by_customer(db)
    now = _now()
    rows = []
    for f in fleet:
        score = 100
        reasons: list[str] = []
        if f["presence"] == "offline":
            score -= 40
            reasons.append("offline")
        elif f["presence"] == "stale":
            score -= 15
            reasons.append("stale")
        open_tickets = sum(1 for t in tickets if t["customer_id"] == f["id"] and t["status"] in ("open", "in_progress"))
        if open_tickets:
            penalty = min(30, open_tickets * 10)
            score -= penalty
            reasons.append(f"{open_tickets} open ticket(s)")
        lic = licences.get(f["id"])
        expires = _parse_dt(lic["expires_at"]) if lic else None
        if f["licence_status"] in ("expired", "suspended", "revoked", "none"):
            score -= 20
            reasons.append("licence " + f["licence_status"])
        elif expires and expires <= now + timedelta(days=30):
            score -= 10
            reasons.append("renewal due")
        rows.append({
            "id": f["id"], "name": f["name"], "health_score": max(0, min(100, score)),
            "reasons": reasons, "presence": f["presence"], "open_tickets": open_tickets,
            "licence_status": f["licence_status"], "licence_expires_at": f["licence_expires_at"],
            "last_seen_at": f["last_seen_at"],
        })
    rows.sort(key=lambda r: r["health_score"])
    return rows


@router.get("/workspace/customer-success/overview")
def customer_success_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "customer-success")
    rows = _health_rows(db)
    now = _now()
    renewals = []
    for row in _license_rows(db):
        expires = _parse_dt(row["expires_at"])
        if expires is None or row["status"] not in ("active",):
            continue
        days = (expires - now).days
        if days <= 90:
            renewals.append({"licence_id": row["id"], "school": row["school"], "plan": row["plan"],
                             "expires_at": row["expires_at"], "days_left": days, "seats": row["seats"]})
    renewals.sort(key=lambda r: r["days_left"])
    return {
        "team": "customer-success",
        "generated_at": _iso(_now()),
        "kpis": {
            "schools": len(rows),
            "healthy": sum(1 for r in rows if r["health_score"] >= 80),
            "watch": sum(1 for r in rows if 50 <= r["health_score"] < 80),
            "at_risk": sum(1 for r in rows if r["health_score"] < 50),
            "renewals_30": sum(1 for r in renewals if r["days_left"] <= 30),
            "renewals_90": len(renewals),
        },
        "renewals": renewals,
        "health": rows,
    }


@router.get("/workspace/security/overview")
def security_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "security")
    staff = db.query(StaffUser).all()
    active = [u for u in staff if u.is_active]
    enrolled = [u for u in active if u.totp_enabled]
    without_mfa = [{"id": u.id, "email": u.email, "team": tp.normalise_team(u.team) or "owner"} for u in active if not u.totp_enabled]
    events = _audit_rows(db, limit=400)
    failed_logins = [e for e in events if "login_failed" in (e["action"] or "") or "login.failed" in (e["action"] or "")]
    privileged = [e for e in events if any(k in (e["action"] or "") for k in ("reveal", "reissue", "revoke", "suspend", "staff.", "reset", "delete", "tax.", "release."))]
    from app.config import settings as app_settings
    env_mfa = bool((app_settings.super_admin_totp_secret or "").strip())
    coverage = round(len(enrolled) / len(active) * 100, 1) if active else 100.0
    return {
        "team": "security",
        "generated_at": _iso(_now()),
        "kpis": {
            "staff": len(staff),
            "staff_active": len(active),
            "mfa_enrolled": len(enrolled),
            "mfa_coverage": coverage,
            "without_mfa": len(without_mfa),
            "failed_logins_30d": len(failed_logins),
            "privileged_events": len(privileged),
        },
        "staff": [{"id": u.id, "email": u.email, "team": tp.normalise_team(u.team) or "owner",
                   "is_active": bool(u.is_active), "mfa_enabled": bool(u.totp_enabled),
                   "last_login_at": _iso(u.last_login_at)} for u in staff],
        "without_mfa": without_mfa,
        "failed_logins": failed_logins[:10],
        "recent_privileged": privileged[:20],
        "checklist": [
            {"key": "env_admin_mfa", "ok": env_mfa},
            {"key": "staff_mfa", "ok": len(without_mfa) == 0},
            {"key": "licence_keys_encrypted", "ok": True},
            {"key": "audit_log_active", "ok": len(events) > 0},
        ],
    }


@router.get("/workspace/marketing/overview")
def marketing_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "marketing")
    partners = _partners_list()
    leads = _leads(db)
    sources: dict[str, int] = {}
    for l in leads:
        key = l["source"] or "unspecified"
        sources[key] = sources.get(key, 0) + 1
    return {
        "team": "marketing",
        "generated_at": _iso(_now()),
        "kpis": {
            "partners": len(partners),
            "leads": len(leads),
            "leads_last_30d": sum(1 for l in leads if (l["created_at"] or "")[:10] >= (date.today() - timedelta(days=30)).isoformat()),
            "sources": len(sources),
        },
        "partners": partners,
        "by_source": sorted(({"source": k, "count": v} for k, v in sources.items()), key=lambda r: r["count"], reverse=True),
        "recent_leads": leads[:10],
        "schools_online": sum(1 for f in _fleet(db) if f["online"] and not f["is_test"]),
    }


def _partners_list() -> list[dict]:
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))), "partners.json")
    try:
        with open(path, "r", encoding="utf-8") as fh:
            body = json.load(fh)
        if isinstance(body, dict):
            body = body.get("partners", [])
        return body if isinstance(body, list) else []
    except (OSError, ValueError):
        return []


def _device_rows(db: Session) -> list[dict]:
    names = _school_names(db)
    return [
        {"id": d.id, "name": d.name, "kind": d.kind or "device", "serial": d.serial or "",
         "school_id": d.school_id, "school": names.get(d.school_id, "") if d.school_id else "",
         "status": d.status or "in_stock", "notes": d.notes or "", "created_at": _iso(d.created_at)}
        for d in db.query(HardwareDevice).all()
    ]


@router.get("/workspace/hardware/overview")
def hardware_overview(db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    _authorize(db, payload, "hardware")
    devices = _device_rows(db)
    return {
        "team": "hardware",
        "generated_at": _iso(_now()),
        "kpis": {
            "total": len(devices),
            "in_stock": sum(1 for d in devices if d["status"] == "in_stock"),
            "assigned": sum(1 for d in devices if d["status"] == "assigned"),
            "repair": sum(1 for d in devices if d["status"] == "repair"),
            "readers": sum(1 for d in devices if d["kind"] == "reader"),
            "cards": sum(1 for d in devices if d["kind"] == "nfc_card"),
        },
        "devices": devices,
        "schools": _school_picker_rows(db),
    }


class DeviceBody(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    kind: str = "device"
    serial: str = ""
    school_id: int | None = None
    status: str = "in_stock"
    notes: str = ""


class DevicePatchBody(BaseModel):
    name: str | None = None
    kind: str | None = None
    serial: str | None = None
    school_id: int | None = None
    status: str | None = None
    notes: str | None = None


@router.post("/workspace/hardware/devices", status_code=status.HTTP_201_CREATED)
def hardware_create_device(body: DeviceBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "hardware")
    _validate_school(db, body.school_id)
    if body.kind not in ("nfc_card", "reader", "device"):
        raise HTTPException(status_code=422, detail="Unknown device kind")
    if body.status not in ("in_stock", "assigned", "repair", "retired"):
        raise HTTPException(status_code=422, detail="Unknown device status")
    device = HardwareDevice(name=body.name.strip(), kind=body.kind, serial=body.serial, school_id=body.school_id,
                            status=body.status, notes=body.notes)
    db.add(device)
    record_audit(db, "device.create", "hardware_device", 0, detail=f"name={device.name} kind={body.kind}", actor=_actor(user, payload))
    db.commit()
    db.refresh(device)
    return next((r for r in _device_rows(db) if r["id"] == device.id), {"id": device.id})


@router.patch("/workspace/hardware/devices/{device_id}")
def hardware_update_device(device_id: int, body: DevicePatchBody, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "hardware")
    device = db.query(HardwareDevice).filter(HardwareDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Device not found")
    data = body.model_dump(exclude_unset=True)
    if "kind" in data and data["kind"] is not None and data["kind"] not in ("nfc_card", "reader", "device"):
        raise HTTPException(status_code=422, detail="Unknown device kind")
    if "status" in data and data["status"] is not None and data["status"] not in ("in_stock", "assigned", "repair", "retired"):
        raise HTTPException(status_code=422, detail="Unknown device status")
    if "school_id" in data:
        _validate_school(db, data["school_id"])
        device.school_id = data["school_id"]
    for field in ("name", "kind", "serial", "status", "notes"):
        if field in data and data[field] is not None:
            setattr(device, field, data[field])
    record_audit(db, "device.update", "hardware_device", device.id, detail=f"status={device.status}", actor=_actor(user, payload))
    db.commit()
    return next((r for r in _device_rows(db) if r["id"] == device.id), {"id": device.id})


@router.delete("/workspace/hardware/devices/{device_id}")
def hardware_delete_device(device_id: int, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    user = _authorize(db, payload, "hardware")
    device = db.query(HardwareDevice).filter(HardwareDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Device not found")
    db.delete(device)
    record_audit(db, "device.delete", "hardware_device", device_id, detail="deleted", actor=_actor(user, payload))
    db.commit()
    return {"ok": True, "id": device_id}


# ── Generic /workspace/{team}/overview dispatch ─────────────────────────
_OVERVIEWS = {
    "finance": _finance_overview,
    "sales": _sales_overview,
    "support": _support_overview,
    "operations": _operations_overview,
    "developer": _developer_overview,
    "printing": _printing_overview,
    "manager": _manager_overview,
    "director": _director_overview,
}

_NEW_OVERVIEWS = {
    "implementation": implementation_overview,
    "customer-success": customer_success_overview,
    "security": security_overview,
    "marketing": marketing_overview,
    "hardware": hardware_overview,
}


@router.get("/workspace/{team}/overview")
def workspace_overview(team: str, db: Session = Depends(get_db), payload: dict = Depends(verify_token)):
    key = (team or "").strip().lower()
    _authorize(db, payload, key)
    if key in _OVERVIEWS:
        return _OVERVIEWS[key](db)
    # The five new teams have their own functions with their own dependencies;
    # call the computation directly (the permission check above already passed).
    handler = {
        "implementation": lambda: _impl_data(db, payload),
        "customer-success": lambda: _cs_data(db, payload),
        "security": lambda: _security_data(db, payload),
        "marketing": lambda: _marketing_data(db, payload),
        "hardware": lambda: _hardware_data(db, payload),
    }.get(key)
    if handler is None:
        raise HTTPException(status_code=404, detail="Unknown team")
    return handler()


def _impl_data(db: Session, payload: dict) -> dict:
    # Direct computation (already authorised above).
    fleet = _fleet(db)
    cut = (date.today() - timedelta(days=30)).isoformat()
    schools = []
    for f in fleet:
        if f["licence_status"] == "active" and f["presence"] == "online":
            stage = "live"
        elif f["presence"] in ("online", "stale"):
            stage = "installed"
        elif f["licence_status"] == "active":
            stage = "onboarding"
        else:
            stage = "not_started"
        schools.append({"id": f["id"], "name": f["name"], "school_code": f["school_code"], "stage": stage,
                        "presence": f["presence"], "licence_status": f["licence_status"], "last_seen_at": f["last_seen_at"]})
    recent = [c for c in db.query(Customer).all() if c.created_at is not None and c.created_at.date().isoformat() >= cut and not bool(getattr(c, "is_test", False))]
    return {
        "team": "implementation", "generated_at": _iso(_now()),
        "kpis": {"schools": len(schools), "live": sum(1 for s in schools if s["stage"] == "live"),
                 "in_progress": sum(1 for s in schools if s["stage"] in ("installed", "onboarding")),
                 "not_started": sum(1 for s in schools if s["stage"] == "not_started"), "new_last_30_days": len(recent)},
        "by_stage": [{"stage": s, "count": sum(1 for x in schools if x["stage"] == s)} for s in ("live", "installed", "onboarding", "not_started")],
        "schools": schools,
        "note": "Onboarding stages are derived from heartbeat presence and licence state; install dates are not recorded yet.",
    }


def _cs_data(db: Session, payload: dict) -> dict:
    rows = _health_rows(db)
    now = _now()
    renewals = []
    for row in _license_rows(db):
        expires = _parse_dt(row["expires_at"])
        if expires is None or row["status"] != "active":
            continue
        days = (expires - now).days
        if days <= 90:
            renewals.append({"licence_id": row["id"], "school": row["school"], "plan": row["plan"],
                             "expires_at": row["expires_at"], "days_left": days, "seats": row["seats"]})
    renewals.sort(key=lambda r: r["days_left"])
    return {
        "team": "customer-success", "generated_at": _iso(_now()),
        "kpis": {"schools": len(rows), "healthy": sum(1 for r in rows if r["health_score"] >= 80),
                 "watch": sum(1 for r in rows if 50 <= r["health_score"] < 80),
                 "at_risk": sum(1 for r in rows if r["health_score"] < 50),
                 "renewals_30": sum(1 for r in renewals if r["days_left"] <= 30), "renewals_90": len(renewals)},
        "renewals": renewals, "health": rows,
    }


def _security_data(db: Session, payload: dict) -> dict:
    staff = db.query(StaffUser).all()
    active = [u for u in staff if u.is_active]
    enrolled = [u for u in active if u.totp_enabled]
    without_mfa = [{"id": u.id, "email": u.email, "team": tp.normalise_team(u.team) or "owner"} for u in active if not u.totp_enabled]
    events = _audit_rows(db, limit=400)
    failed_logins = [e for e in events if "login_failed" in (e["action"] or "") or "login.failed" in (e["action"] or "")]
    privileged = [e for e in events if any(k in (e["action"] or "") for k in ("reveal", "reissue", "revoke", "suspend", "staff.", "reset", "delete", "tax.", "release."))]
    from app.config import settings as app_settings
    env_mfa = bool((app_settings.super_admin_totp_secret or "").strip())
    coverage = round(len(enrolled) / len(active) * 100, 1) if active else 100.0
    return {
        "team": "security", "generated_at": _iso(_now()),
        "kpis": {"staff": len(staff), "staff_active": len(active), "mfa_enrolled": len(enrolled),
                 "mfa_coverage": coverage, "without_mfa": len(without_mfa),
                 "failed_logins_30d": len(failed_logins), "privileged_events": len(privileged)},
        "staff": [{"id": u.id, "email": u.email, "team": tp.normalise_team(u.team) or "owner",
                   "is_active": bool(u.is_active), "mfa_enabled": bool(u.totp_enabled),
                   "last_login_at": _iso(u.last_login_at)} for u in staff],
        "without_mfa": without_mfa, "failed_logins": failed_logins[:10], "recent_privileged": privileged[:20],
        "checklist": [{"key": "env_admin_mfa", "ok": env_mfa}, {"key": "staff_mfa", "ok": len(without_mfa) == 0},
                      {"key": "licence_keys_encrypted", "ok": True}, {"key": "audit_log_active", "ok": len(events) > 0}],
    }


def _marketing_data(db: Session, payload: dict) -> dict:
    partners = _partners_list()
    leads = _leads(db)
    sources: dict[str, int] = {}
    for l in leads:
        key = l["source"] or "unspecified"
        sources[key] = sources.get(key, 0) + 1
    return {
        "team": "marketing", "generated_at": _iso(_now()),
        "kpis": {"partners": len(partners), "leads": len(leads),
                 "leads_last_30d": sum(1 for l in leads if (l["created_at"] or "")[:10] >= (date.today() - timedelta(days=30)).isoformat()),
                 "sources": len(sources)},
        "partners": partners,
        "by_source": sorted(({"source": k, "count": v} for k, v in sources.items()), key=lambda r: r["count"], reverse=True),
        "recent_leads": leads[:10],
        "schools_online": sum(1 for f in _fleet(db) if f["online"] and not f["is_test"]),
    }


def _hardware_data(db: Session, payload: dict) -> dict:
    devices = _device_rows(db)
    return {
        "team": "hardware", "generated_at": _iso(_now()),
        "kpis": {"total": len(devices), "in_stock": sum(1 for d in devices if d["status"] == "in_stock"),
                 "assigned": sum(1 for d in devices if d["status"] == "assigned"),
                 "repair": sum(1 for d in devices if d["status"] == "repair"),
                 "readers": sum(1 for d in devices if d["kind"] == "reader"),
                 "cards": sum(1 for d in devices if d["kind"] == "nfc_card")},
        "devices": devices, "schools": _school_picker_rows(db),
    }


# ── Owner console extras ─────────────────────────────────────────────────
_ACTION_VERBS = {
    "school.create": "created school",
    "school.update": "updated school",
    "school.delete": "deleted school",
    "school.test_flag": "changed the test flag for",
    "license.create": "created a licence",
    "license.generate_key": "generated a licence key",
    "license.generate": "generated a licence key",
    "license.update": "updated a licence",
    "license.activate": "activated a licence",
    "license.activated": "activated a licence",
    "license.suspend": "suspended a licence",
    "license.suspended": "suspended a licence",
    "license.revoke": "revoked a licence",
    "license.revoked": "revoked a licence",
    "license.renew": "renewed a licence",
    "license.renewed": "renewed a licence",
    "license.deactivate": "deactivated a licence",
    "license.reveal": "revealed a licence key",
    "license.reveal_key": "revealed a licence key",
    "license.reissue": "reissued a licence key",
    "staff.create": "invited a team member",
    "staff.update": "updated a team member",
    "staff.reset_password": "reset the password for a team member",
    "staff.reset_mfa": "reset MFA for a team member",
    "auth.login": "signed in",
    "auth.logout": "signed out",
    "auth.login_failed": "failed to sign in",
    "auth.mfa_enrolled": "enrolled MFA",
    "auth.password_changed": "changed the password",
    "update.upload": "uploaded a release",
    "update.create": "created a release",
    "release.create": "created a release",
    "release.update": "updated a release",
    "partner.create": "added a partner",
    "partner.update": "updated a partner",
    "partner.delete": "removed a partner",
    "partners.replace": "updated the partner strip",
    "invoice.create": "created invoice",
    "payment.create": "recorded a payment on",
    "expense.create": "recorded an expense",
    "tax.update": "updated tax settings",
    "lead.create": "added a lead",
    "lead.update": "updated a lead",
    "lead.convert": "converted a lead into a school",
    "ticket.create": "opened a ticket",
    "ticket.update": "updated a ticket",
    "ticket.note": "added a note to",
    "incident.create": "raised an incident",
    "incident.update": "updated an incident",
    "print.create": "queued a print job",
    "print.update": "updated a print job",
    "print.reprint": "requested a reprint of a print job",
    "print.stock": "updated print stock",
    "device.create": "added a hardware item",
    "device.update": "updated a hardware item",
    "device.delete": "removed a hardware item",
    "approval.decide": "decided a licence request",
    "test_data.mark": "marked test data",
}

_ENTITY_FORMS = {
    "school": "school", "license": "licence", "staff": "team member", "update": "release",
    "partner": "partner", "invoice": "invoice", "expense": "expense", "lead": "lead",
    "ticket": "ticket", "incident": "incident", "print_job": "print job", "release": "release",
    "hardware_device": "hardware item", "licence_request": "licence request", "tax_settings": "tax settings",
}


def _humanise(action: str, actor: str, entity_type: str, entity_id: str, detail: str) -> str:
    verb = _ACTION_VERBS.get(action)
    if verb is None:
        verb = action.replace(".", " ").replace("_", " ") if action else "made a change"
    noun = _ENTITY_FORMS.get(entity_type, entity_type.replace("_", " ") if entity_type else "record")
    who = actor or "admin"
    target = f" {noun} #{entity_id}" if entity_id else ""
    clean_detail = redact_license_keys(detail or "").strip()
    tail = f" ({clean_detail})" if clean_detail else ""
    return f"{who} {verb}{target}{tail}"


def _audit_rows(db: Session, limit: int = 100, actor: str = "", q: str = "") -> list[dict]:
    logs = db.query(AuditLog).all()
    logs.sort(key=lambda e: (e.created_at or datetime.min, e.id), reverse=True)
    rows = []
    needle = (q or "").strip().lower()
    for e in logs:
        if actor and actor.lower() not in (e.actor or "").lower():
            continue
        sentence = _humanise(e.action, e.actor, e.entity_type, e.entity_id, e.detail)
        if needle and needle not in sentence.lower() and needle not in (e.action or "").lower():
            continue
        rows.append({
            "id": e.id, "actor": e.actor, "action": e.action, "entity_type": e.entity_type,
            "entity_id": e.entity_id, "detail": redact_license_keys(e.detail), "ip": e.ip or "",
            "created_at": _iso(e.created_at), "sentence": sentence,
        })
        if len(rows) >= limit:
            break
    return rows


def _admin_overview(db: Session) -> dict:
    fleet = _fleet(db)
    real = [f for f in fleet if not f["is_test"]]
    test_count = sum(1 for f in fleet if f["is_test"])
    invoices = [i for i in _invoice_rows(db) if i["status"] not in ("void", "draft")]
    licences = _license_rows(db)
    now = _now()
    lic_state = _license_state_by_customer(db)
    active_licences = sum(1 for row in lic_state.values() if row["effective_status"] == "active")
    tax = _tax_summary(db)
    invoice_tax = [i for i in invoices if not i.get("school_is_test")]

    billed = sum((_dec(i["amount"]) for i in invoice_tax), ZERO)
    collected = sum((_dec(i["paid"]) for i in invoice_tax), ZERO)
    outstanding = sum((_dec(i["balance"]) for i in invoice_tax), ZERO)
    today = date.today()
    cut90 = (today - timedelta(days=90)).isoformat()
    recent = [i for i in invoice_tax if (i["issued_at"] or "") >= cut90]
    avg_monthly = (sum((_dec(i["amount"]) for i in recent), ZERO) / Decimal("3")).quantize(CENT, rounding=ROUND_HALF_UP)

    months = _last_months(6)
    growth = {m: 0 for m in months}
    schools_by_month: dict[str, int] = {}
    all_customers = [c for c in db.query(Customer).all() if not bool(getattr(c, "is_test", False))]
    for c in all_customers:
        if c.created_at is not None:
            key = _month_key(c.created_at)
            schools_by_month[key] = schools_by_month.get(key, 0) + 1
    running = len(all_customers) - sum(schools_by_month.get(m, 0) for m in months)
    for m in months:
        running += schools_by_month.get(m, 0)
        growth[m] = running
    rev_by_month = {m: ZERO for m in months}
    col_by_month = {m: ZERO for m in months}
    for i in invoice_tax:
        key = (i["issued_at"] or "")[:7]
        if key in rev_by_month:
            rev_by_month[key] += _dec(i["amount"])
    for p in db.query(Payment).all():
        key = _month_key(p.paid_at)
        if key in col_by_month:
            col_by_month[key] += _dec(p.amount)

    licence_status_counts = [
        {"status": s, "count": sum(1 for l in licences if l["status"] == s)}
        for s in ("active", "pending", "suspended", "expired", "revoked")
    ]
    expiring = sum(1 for row in lic_state.values() if row["effective_status"] == "active" and _parse_dt(row["expires_at"]) and _parse_dt(row["expires_at"]) <= now + timedelta(days=30))
    overdue = [i for i in invoice_tax if i["status"] == "overdue"]
    return {
        "generated_at": _iso(_now()),
        "currency": tax["currency"],
        "kpis": {
            "schools": len(real),
            "test_schools": test_count,
            "active_licences": active_licences,
            "online_now": sum(1 for f in real if f["presence"] == "online"),
            "offline": sum(1 for f in real if f["presence"] == "offline"),
            "mrr_estimate": _money(avg_monthly),
            "billed": _money(billed),
            "collected": _money(collected),
            "outstanding": _money(outstanding),
            "overdue_count": len(overdue),
            "expiring_30_days": expiring,
            "net_profit": tax["net_profit"],
        },
        "schools_growth": [{"month": m, "schools": growth[m]} for m in months],
        "revenue": [{"month": m, "billed": _money(rev_by_month[m]), "collected": _money(col_by_month[m])} for m in months],
        "licence_mix": licence_status_counts,
        "activity": _audit_rows(db, limit=12),
        "risks": (
            [{"kind": "licence_expiring", "severity": "high", "title": row["school"], "detail": row["expires_at"] or ""}
             for row in lic_state.values()
             if row["effective_status"] == "active" and _parse_dt(row["expires_at"]) and _parse_dt(row["expires_at"]) <= now + timedelta(days=30)][:8]
            + [{"kind": "invoice_overdue", "severity": "medium", "title": inv["school"], "detail": f"{inv['days_overdue']} days"} for inv in overdue[:8]]
            + [{"kind": "school_offline", "severity": "low", "title": f["name"], "detail": f["last_seen_at"] or ""} for f in real if f["presence"] == "offline"][:8]
        )[:20],
        "fleet": real[:10],
    }


@router.get("/admin/overview")
def admin_overview(db: Session = Depends(get_db), _owner: dict = Depends(require_owner)):
    return _admin_overview(db)


@router.get("/admin/audit-log")
def admin_audit_log(actor: str = "", q: str = "", limit: int = 100, db: Session = Depends(get_db), _owner: dict = Depends(require_owner)):
    limit = max(1, min(limit, 500))
    rows = _audit_rows(db, limit=limit, actor=actor, q=q)
    return {"items": rows, "total": len(rows)}


@router.get("/admin/schools/picker")
def admin_schools_picker(search: str = "", include_test: bool = True, db: Session = Depends(get_db), _owner: dict = Depends(require_owner)):
    rows = _school_picker_rows(db)
    if not include_test:
        rows = [r for r in rows if not r["is_test"]]
    needle = (search or "").strip().lower()
    if needle:
        rows = [r for r in rows if needle in r["name"].lower() or needle in r["school_code"].lower()]
    return {"items": rows, "total": len(rows)}


def _looks_like_test(c: Customer) -> bool:
    code = (c.school_code or "").upper().strip()
    name = (c.name or "").strip().lower()
    if any(code.startswith(prefix) for prefix in TEST_CODE_PREFIXES):
        return True
    return any(name.startswith(prefix) for prefix in TEST_NAME_PREFIXES)


class MarkTestBody(BaseModel):
    mark: bool = True


@router.post("/admin/test-data/mark")
def admin_mark_test_data(body: MarkTestBody | None = None, db: Session = Depends(get_db), _owner: dict = Depends(require_owner)):
    """Flag matching schools as test data. Never deletes rows, never touches licences."""
    mark = body.mark if body else True
    changed = 0
    for c in db.query(Customer).all():
        if _looks_like_test(c):
            if bool(getattr(c, "is_test", False)) != mark:
                c.is_test = mark
                changed += 1
    record_audit(db, "test_data.mark", "school", "", detail=f"mark={mark} changed={changed}", actor="admin")
    db.commit()
    total = db.query(Customer).all()
    return {"marked": sum(1 for c in total if bool(getattr(c, "is_test", False))), "changed": changed, "schools": len(total)}


class TestFlagBody(BaseModel):
    is_test: bool


@router.patch("/admin/schools/{school_id}/test")
def admin_set_school_test(school_id: int, body: TestFlagBody, db: Session = Depends(get_db), _owner: dict = Depends(require_owner)):
    school = db.query(Customer).filter(Customer.id == school_id).first()
    if school is None:
        raise HTTPException(status_code=404, detail="School not found")
    school.is_test = bool(body.is_test)
    record_audit(db, "school.test_flag", "school", school.id, detail=f"is_test={body.is_test}", actor="admin")
    db.commit()
    return {"id": school.id, "is_test": school.is_test}
