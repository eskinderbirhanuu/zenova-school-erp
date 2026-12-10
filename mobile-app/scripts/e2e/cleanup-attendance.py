"""Clean up attendance E2E residue so the attendance suite is re-runnable.

Hard-deletes (soft-deleted rows would still block the 'already marked' checks):
- attendance rows for the seeded E2E students for today
- attendance_batches rows with 'e2e-att-' idempotency keys

Same env pattern as scripts/seed-teacher-e2e.py (parses DATABASE_URL from
backend/.env). Best-effort: exits 0 when there is nothing to do.
"""
import os
import re

import psycopg2

try:
    from dotenv import load_dotenv
except ImportError:  # container: DATABASE_URL comes from the environment
    load_dotenv = None

if load_dotenv:
    load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", "..", "backend", ".env"))
url = os.environ.get("E2E_DATABASE_URL") or os.environ["DATABASE_URL"]
m = re.match(r"postgresql\+?(\w*)://([^:]+):([^@]+)@([^:/]+):(\d+)/(.+)", url)
conn = psycopg2.connect(
    dbname=m.group(6), user=m.group(2), password=m.group(3),
    host=m.group(4), port=m.group(5),
)
conn.autocommit = True
cur = conn.cursor()

cur.execute(
    "DELETE FROM attendance WHERE student_id IN "
    "(SELECT id FROM students WHERE student_id IN ('STU-E2E-01', 'STU-E2E-02')) "
    "AND date = CURRENT_DATE"
)
print(f"attendance rows deleted: {cur.rowcount}")
cur.execute("DELETE FROM attendance_batches WHERE idempotency_key LIKE 'e2e-att-%'")
print(f"attendance_batches deleted: {cur.rowcount}")
