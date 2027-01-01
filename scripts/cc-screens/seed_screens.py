#!/usr/bin/env python3
"""Seed the SCREENING candidate Control Center with synthetic accounts and data.

Runs inside the candidate backend container (PYTHONPATH=/app):

    docker exec -i zenova-ct-backend python - < seed_screens.py

It creates one synthetic staff account per team plus the owner, all with a
known password and an authenticator secret (TOTP enabled), then writes a few
real rows (customers, invoices, payments, tickets, print jobs, incidents,
leads, licence requests, licences, heartbeats) through the public API and the
ORM. The JSON account list goes to stdout and to $ACCOUNTS_OUT.

The database is the throwaway candidate database; the live database is not
touched.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import struct
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone

from app.database import SessionLocal
from app.models.customer import Customer
from app.models.heartbeat import Heartbeat
from app.models.license import License, LicenseStatus, LicenseType
from app.models.staff import StaffUser
from app.services import admin_auth
from app.services.secret_box import encrypt_secret

API = "http://127.0.0.1:8001/api/v1"
PASSWORD = "CcScreens#2027"
TEAMS = ["printing", "finance", "support", "operations", "sales", "developer", "director", "manager"]
OUT = os.environ.get("ACCOUNTS_OUT", "/tmp/cc-screens-accounts.json")


def totp_code(secret: str, now: float | None = None) -> str:
    padded = secret + "=" * (-len(secret) % 8)
    key = base64.b32decode(padded.replace(" ", ""), casefold=True)
    counter = int((time.time() if now is None else now) // 30)
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(code % 1_000_000).zfill(6)


def api(method: str, path: str, token: str | None = None, body: dict | None = None) -> object:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(API + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            raw = res.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")[:300]
        raise SystemExit(f"{method} {path} -> HTTP {exc.code}: {detail}") from None


def make_account(db, email: str, team: str | None) -> dict:
    existing = admin_auth.find_user(db, email)
    if existing is not None:
        db.delete(existing)
        db.commit()
    secret = base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")
    user = StaffUser(
        email=email,
        role="super_admin",
        team=team,
        password_hash=admin_auth.hash_password(PASSWORD),
        must_change_password=False,
        totp_secret=encrypt_secret(secret),
        totp_enabled=True,
        recovery_codes="[]",
        failed_attempts=0,
        locked_until=None,
        is_active=True,
    )
    db.add(user)
    db.commit()
    return {"email": email, "team": team or "owner", "password": PASSWORD, "totp_secret": secret}


def wipe(db) -> None:
    """Clear the synthetic tables so a re-run starts from the same state."""
    from app.models.finance import Invoice, Payment
    from app.models.operations import Incident, PrintJob
    from app.models.sales import Lead, LicenceRequest
    from app.models.support import Ticket, TicketNote

    for model in (TicketNote, Ticket, Payment, Invoice, PrintJob, Incident, LicenceRequest, Lead,
                  Heartbeat, License, Customer):
        db.query(model).delete()
    db.commit()


def main() -> None:
    db = SessionLocal()
    wipe(db)
    accounts = [make_account(db, "owner@cc-screens.et", None)]
    for team in TEAMS:
        accounts.append(make_account(db, f"{team}@cc-screens.et", team))

    owner = accounts[0]
    login = api("POST", "/auth/login", body={
        "email": owner["email"],
        "password": owner["password"],
        "totp_code": totp_code(owner["totp_secret"]),
    })
    token = login["access_token"]

    # ── Schools (customers) ──────────────────────────────────────────────
    schools = [
        {"name": "Abyssinia Academy", "domain": "abyssinia.zenova.test", "email": "info@abyssinia-academy.et",
         "phone": "+251 911 000 101", "school_code": "CCS-001", "city": "Addis Ababa", "country": "Ethiopia"},
        {"name": "Gondar Hillside School", "domain": "gondar.zenova.test", "email": "office@gondar-hillside.et",
         "phone": "+251 911 000 102", "school_code": "CCS-002", "city": "Gondar", "country": "Ethiopia"},
        {"name": "Awassa Lore Secondary", "domain": "awassa.zenova.test", "email": "admin@awassa-lore.et",
         "phone": "+251 911 000 103", "school_code": "CCS-003", "city": "Awassa", "country": "Ethiopia"},
    ]
    customer_ids: list[int] = []
    for row in schools:
        made = api("POST", "/customers", token, row)
        customer_ids.append(int(made["id"]))
    c1, c2, c3 = customer_ids

    # Licences (ORM: the model event encrypts the key on insert).
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add_all([
        License(customer_id=c1, license_key="ZNV-CCS-0001-AAAA", license_type=LicenseType.MAIN,
                status=LicenseStatus.ACTIVE, plan="standard", seats=500, is_active=True,
                activated_at=now - timedelta(days=40), expires_at=now + timedelta(days=325), notes="Annual"),
        License(customer_id=c2, license_key="ZNV-CCS-0002-BBBB", license_type=LicenseType.MAIN,
                status=LicenseStatus.ACTIVE, plan="premium", seats=800, is_active=True,
                activated_at=now - timedelta(days=350), expires_at=now + timedelta(days=12), notes="Renews soon"),
        License(customer_id=c3, license_key="ZNV-CCS-0003-CCCC", license_type=LicenseType.BRANCH,
                status=LicenseStatus.PENDING, plan="standard", seats=300, is_active=False,
                expires_at=now + timedelta(days=365), notes="Waiting for first heartbeat"),
    ])
    db.add_all([
        Heartbeat(customer_id=c1, version="1.2.0", uptime=86400.0, cpu_percent=14.5, memory_percent=41.0,
                  disk_percent=38.2, db_status="ok", redis_status="ok", recorded_at=now - timedelta(minutes=8)),
        Heartbeat(customer_id=c2, version="1.1.4", uptime=432000.0, cpu_percent=67.0, memory_percent=72.5,
                  disk_percent=81.4, db_status="ok", redis_status="degraded", recorded_at=now - timedelta(hours=5)),
    ])
    db.commit()

    # ── Finance ──────────────────────────────────────────────────────────
    today = date.today()
    inv_ids: list[int] = []
    for customer_id, amount, due_days, notes in [
        (c1, 45000.0, 20, "Term 1 licence + onboarding"),
        (c2, 82000.0, -6, "Annual premium licence"),
        (c3, 18000.0, 10, "Branch licence (pending)"),
        (c1, 12500.0, 3, "Extra ID cards batch"),
    ]:
        made = api("POST", "/team/finance/invoices", token, {
            "customer_id": customer_id, "amount": amount,
            "due_at": (today + timedelta(days=due_days)).isoformat(), "notes": notes,
        })
        inv_ids.append(int(made["id"]))
    api("POST", f"/team/finance/invoices/{inv_ids[0]}/payments", token,
        {"amount": 25000.0, "method": "bank", "reference": "TRX-1001"})
    api("POST", f"/team/finance/invoices/{inv_ids[1]}/payments", token,
        {"amount": 82000.0, "method": "telebirr", "reference": "TRX-1002"})

    # ── Support ──────────────────────────────────────────────────────────
    tickets = [
        (c1, "Students cannot log in after update", "high", "After the 1.2.0 update the student portal shows a blank page."),
        (c2, "ID card printer shows a paper jam", "normal", "The card printer stops every second card."),
        (c3, "Request a second licence key", "low", "We opened a new branch and need another key."),
        (c1, "Payment receipt is not visible to parents", "high", "Parents report the receipt tab is empty."),
    ]
    ticket_ids: list[int] = []
    for customer_id, subject, priority, body in tickets:
        made = api("POST", "/team/support/tickets", token, {
            "subject": subject, "body": body, "customer_id": customer_id, "priority": priority,
        })
        ticket_ids.append(int(made["id"]))
    api("PATCH", f"/team/support/tickets/{ticket_ids[1]}", token,
        {"status": "in_progress", "assigned_to": "support@cc-screens.et"})
    api("POST", f"/team/support/tickets/{ticket_ids[1]}/notes", token,
        {"body": "Asked the school to send a photo of the printer panel."})

    # ── Printing ─────────────────────────────────────────────────────────
    jobs = [
        (c1, "Student ID cards (Term 1)", 250, "queued", "Colour, double sided"),
        (c2, "Staff badges", 40, "printing", "Batch 2 of 3"),
        (c3, "Certificates", 120, "done", "Signed by the director"),
        (c1, "Parent cards", 80, "queued", "Awaiting pickup"),
        (c2, "QR labels for desks", 30, "failed", "Printer offline"),
    ]
    for customer_id, item, qty, status, notes in jobs:
        made = api("POST", "/team/printing/jobs", token, {
            "item": item, "quantity": qty, "customer_id": customer_id, "notes": notes,
        })
        if status != "queued":
            api("PATCH", f"/team/printing/jobs/{made['id']}", token, {"status": status})

    # ── Operations ───────────────────────────────────────────────────────
    for customer_id, title, severity, notes in [
        (c2, "High disk usage on the school server", "high", "Disk at 81% — clean old backups."),
        (c1, "Redis connection blips", "medium", "Monitoring saw two reconnect events."),
        (c3, "Backup job missed one night", "low", "Backup ran 4 hours late."),
    ]:
        made = api("POST", "/team/operations/incidents", token, {
            "title": title, "severity": severity, "customer_id": customer_id, "notes": notes,
        })
        if severity == "high":
            api("PATCH", f"/team/operations/incidents/{made['id']}", token, {"status": "investigating"})

    # ── Sales ────────────────────────────────────────────────────────────
    for school_name, contact, email, phone, notes in [
        ("Bahir Dar Bright Stars", "Ms. Tigist", "tigist@brightstars.et", "+251 911 200 001", "Wants a demo next week."),
        ("Mekelle Sunrise School", "Mr. Dawit", "dawit@sunrise.et", "+251 911 200 002", "Comparing two vendors."),
        ("Hawassa Lakeside Academy", "Mrs. Hanna", "hanna@lakeside.et", "+251 911 200 003", "Ready to start a trial."),
    ]:
        made = api("POST", "/team/sales/leads", token, {
            "school_name": school_name, "contact_name": contact,
            "contact_email": email, "contact_phone": phone, "notes": notes,
        })
        if school_name.endswith("Academy"):
            api("POST", f"/team/sales/leads/{made['id']}/licence-requests", token,
                {"plan": "premium", "seats": 600, "months": 12})

    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump({"password": PASSWORD, "accounts": accounts}, fh, indent=2)
    print(json.dumps({"ok": True, "customers": len(customer_ids), "invoices": len(inv_ids),
                      "tickets": len(ticket_ids), "accounts_out": OUT}))


if __name__ == "__main__":
    main()
