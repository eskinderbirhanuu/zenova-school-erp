"""Seed payment sessions for the three gateway-return outcomes.

The payment result pages (/parent/payment/success and /failed) render whatever
the session actually says, so they need one session per outcome to be testable
or demoable:

  E2E-PAY-PENDING  pending, no gateway reference yet (webhook hasn't arrived)
  E2E-PAY-PAID     completed, with the Payment + Receipt the webhook creates
  E2E-PAY-FAILED   failed, with a provider error message

Owned by the E2E parent (roleparent@zenova.app), so signing in as that user and
opening ?session=<id> exercises the real joined payload.

Idempotent: re-running updates the sessions in place rather than duplicating.

Run from the repo root (needs the dev DB from backend/.env):
    .venv312/Scripts/python.exe scripts/seed-payment-sessions.py
Prints a JSON summary on the last line.
"""
import json
import os
import re
import sys
import uuid
from datetime import date, datetime, timedelta, timezone

import psycopg2

try:
    from dotenv import load_dotenv
except ImportError:  # container: DATABASE_URL comes from the environment
    load_dotenv = None

if load_dotenv:
    load_dotenv(os.path.join(os.path.dirname(__file__), "..", "backend", ".env"))
url = os.environ.get("E2E_DATABASE_URL") or os.environ["DATABASE_URL"]
m = re.match(r"postgresql\+?(\w*)://([^:]+):([^@]+)@([^:/]+):(\d+)/(.+)", url)
conn = psycopg2.connect(
    dbname=m.group(6), user=m.group(2), password=m.group(3),
    host=m.group(4), port=m.group(5),
)
conn.autocommit = True
cur = conn.cursor()


def one(sql, params=()):
    cur.execute(sql, params)
    row = cur.fetchone()
    return row[0] if row else None


def require(value, what):
    if not value:
        print(f"ERROR: {what} not found — run scripts/seed-e2e-users.py first",
              file=sys.stderr)
        raise SystemExit(2)
    return value


school_id = require(
    one("SELECT id FROM schools WHERE code=%s AND deleted_at IS NULL", ("E2E-ACAD",)),
    "E2E-ACAD school",
)
parent_id = require(
    one("SELECT id FROM parents WHERE school_id=%s AND deleted_at IS NULL",
        (school_id,)),
    "E2E parent",
)
student_id = require(
    one("SELECT id FROM students WHERE student_id=%s", ("DSTU0001",)),
    "DSTU0001 student",
)
invoice_id = one(
    "SELECT id FROM invoices WHERE invoice_number=%s AND school_id=%s",
    ("INV-2025-00001", school_id),
)
actor_id = require(
    one("SELECT id FROM users WHERE email=%s", ("roleadmin@zenova.app",)),
    "E2E admin user",
)
student_name = one(
    "SELECT first_name || ' ' || last_name FROM students WHERE id=%s", (student_id,)
) or "Abebe Kebede"

now = datetime.now(timezone.utc)
expires = now.replace(microsecond=0) + timedelta(days=1)


def upsert_session(status, gateway_reference, error, amount="2500.00",
                   session_id="E2E-PAY-PENDING"):
    """Create or refresh one session row."""
    existing = one("SELECT id FROM payment_sessions WHERE session_id=%s", (session_id,))
    if existing:
        cur.execute(
            "UPDATE payment_sessions SET status=%s, gateway_reference=%s, "
            "webhook_last_error=%s, amount=%s, invoice_id=%s, deleted_at=NULL "
            "WHERE id=%s",
            (status, gateway_reference, error, amount, invoice_id, existing))
        return existing
    new_id = uuid.uuid4().hex
    cur.execute(
        "INSERT INTO payment_sessions (id, session_id, invoice_id, student_id, "
        "parent_id, school_id, amount, currency, payment_method, gateway, "
        "gateway_reference, status, webhook_last_error, expires_at, created_at, "
        "updated_at) VALUES (%s,%s,%s,%s,%s,%s,%s,'ETB','chapa','chapa',%s,%s,%s,"
        "%s,%s,%s)",
        (new_id, session_id, invoice_id, student_id, parent_id, school_id,
         amount, gateway_reference, status, error, expires, now, now))
    return new_id


pending_id = upsert_session(
    "pending", None, None, session_id="E2E-PAY-PENDING")
paid_id = upsert_session(
    "completed", "E2E-CHAPA-REF-1", None, session_id="E2E-PAY-PAID")
failed_id = upsert_session(
    "failed", None, "Insufficient funds in the wallet",
    amount="1200.00", session_id="E2E-PAY-FAILED")

# ── the rows the webhook would have written for the paid session ─────────────
REF = "E2E-CHAPA-REF-1"
payment_id = one("SELECT id FROM payments WHERE reference=%s AND school_id=%s",
                 (REF, school_id))
if not payment_id:
    payment_id = uuid.uuid4().hex
    cur.execute(
        "INSERT INTO payments (id, payment_number, invoice_id, student_id, "
        "parent_id, amount, payment_method, reference, currency_code, "
        "payment_date, school_id, received_by, created_at) "
        "VALUES (%s,%s,%s,%s,%s,%s,'chapa',%s,'ETB',%s,%s,%s,%s)",
        (payment_id, "PAY-E2E-0001", invoice_id, student_id, parent_id,
         "2500.00", REF, date.today(), school_id, actor_id, now))

receipt_id = one("SELECT id FROM receipts WHERE payment_id=%s", (payment_id,))
if not receipt_id:
    receipt_id = uuid.uuid4().hex
    cur.execute(
        "INSERT INTO receipts (id, receipt_number, payment_id, invoice_id, "
        "student_id, parent_id, school_id, amount_paid, payment_method, "
        "payment_date, transaction_id, status, created_at) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,'chapa',%s,%s,'active',%s)",
        (receipt_id, "RCP-E2E-0001", payment_id, invoice_id, student_id,
         parent_id, school_id, "2500.00", now, REF, now))

print(json.dumps({
    "school": school_id, "parent": parent_id, "student": student_name,
    "invoice_id": invoice_id, "invoice_number": "INV-2025-00001",
    "sessions": {"pending": "E2E-PAY-PENDING", "paid": "E2E-PAY-PAID",
                 "failed": "E2E-PAY-FAILED"},
    "receipt_number": "RCP-E2E-0001",
    "ids": {"pending": pending_id, "paid": paid_id, "failed": failed_id},
}))
