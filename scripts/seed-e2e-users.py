"""Seed E2E role users from scratch so the mobile E2E suite works on a fresh DB.

Idempotent and additive: get-or-create for every row. Safe to re-run at any
time; on a freshly-reset DB it recreates the complete E2E identity graph.

Creates (all with password E2E_PASSWORD, default DryrunTest123!):
  - School "E2E Test Academy" (code E2E-ACAD) + main branch
  - Roles: PARENT, STUDENT, TEACHER, ADMIN (school-scoped, level "1") plus
    the staff roles DIRECTOR, REGISTRAR, LIBRARY, HR, CAFETERIA, INVENTORY,
    AUDITOR so every portal has a fixture account for page-by-page QA
  - Users: roleparent@, rolestudent@, roleteacher@, roleadmin@zenova.app,
    roledirector@, roleregistrar@, rolelibrary@, rolehr@, rolecafeteria@,
    roleinventory@, roleauditor@zenova.app
    (each with role_id FK set — login prefers it — plus a user_roles row)
  - Parent profile linked to the parent user
  - Students DSTU0001 (linked to the student user) and DSTU0002
  - Foreign privacy-probe students DSTU0003 (Dawit Lemma) + DSTU0004
    (Meron Tesfaye) — linked to NOBODY; parent pages must never show them
  - Academic year 2025-2026 + parent invoice contract (what parent.spec.ts
    and the parent pages expect): INV-2025-00001 (Abebe, pending),
    INV-2025-00002 (Tigist, partial/Registration Fee), INV-2025-00003/00004
    on the foreign probes (must never leak onto a parent page)
  - parent_student_links: parent -> both students

Run from the repo root:
  .venv312/Scripts/python.exe scripts/seed-e2e-users.py
(the mobile E2E runner also calls this before the teacher seed).

Prints a JSON summary on the last line (school/user/student ids).
"""
import json
import os
import re
import sys
from datetime import date

import psycopg2

try:
    from dotenv import load_dotenv
except ImportError:  # container: DATABASE_URL comes from the environment
    load_dotenv = None

# dotenv is optional; env vars win either way (load_dotenv never overrides)
if load_dotenv:
    load_dotenv(os.path.join(os.path.dirname(__file__), "..", "backend", ".env"))
# E2E_DATABASE_URL overrides backend/.env (used by tests against a scratch DB)
url = os.environ.get("E2E_DATABASE_URL") or os.environ["DATABASE_URL"]
m = re.match(r"postgresql\+?(\w*)://([^:]+):([^@]+)@([^:/]+):(\d+)/(.+)", url)
conn = psycopg2.connect(
    dbname=m.group(6), user=m.group(2), password=m.group(3),
    host=m.group(4), port=m.group(5),
)
conn.autocommit = True
cur = conn.cursor()

E2E_PASSWORD = os.environ.get("E2E_PASSWORD", "DryrunTest123!")
SCHOOL_NAME = "E2E Test Academy"
SCHOOL_CODE = "E2E-ACAD"


# ── bcrypt via the backend's own venv (no dependency guessing) ───────────────
def bcrypt_hash(password: str) -> str:
    # repo checkout: backend/ next to scripts/; container: WORKDIR /app
    for base in (os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"), "/app"):
        if os.path.isdir(os.path.join(base, "app")):
            sys.path.insert(0, base)
            break
    from app.core.security import get_password_hash  # uses backend settings

    return get_password_hash(password)


def one(sql, params=()):
    cur.execute(sql, params)
    r = cur.fetchone()
    return r[0] if r else None


def get_or_create(table, match_col, match_val, cols, unique_conflict=None):
    """SELECT by match_col, else INSERT. Returns (id, created_bool)."""
    rid = one(f"SELECT id FROM {table} WHERE {match_col}=%s LIMIT 1", (match_val,))
    if rid:
        return rid, False
    all_cols = {match_col: match_val, **cols}
    names = ", ".join(all_cols)
    ph = ", ".join(["%s"] * len(all_cols))
    cur.execute(f"INSERT INTO {table} (id, {names}) VALUES (%s, {ph})",
                [one("SELECT md5(random()::text || clock_timestamp()::text)") ] + list(all_cols.values()))
    rid = one(f"SELECT id FROM {table} WHERE {match_col}=%s LIMIT 1", (match_val,))
    return rid, True


def uuid():
    return one("SELECT md5(random()::text || clock_timestamp()::text)")


# ── school + branch ──────────────────────────────────────────────────────────
school_id, _ = get_or_create("schools", "code", SCHOOL_CODE, {
    "name": SCHOOL_NAME, "is_active": True, "is_setup_complete": True,
})
branch_id, _ = get_or_create("branches", "code", "E2E-MAIN", {
    "name": f"{SCHOOL_NAME} Main", "school_id": school_id, "is_active": True,
})

# ── MAIN license so license-gated flows work on a fresh server ─────────────
# (pre-installer, local DB verification — enum columns store member NAMES)
E2E_LICENSE_KEY = "ZNV-AAAA-1111-BBBB-2222"  # legacy format, verifyLicenseKeyFormat-OK
if not one("SELECT id FROM licenses WHERE key=%s", (E2E_LICENSE_KEY,)):
    cur.execute(
        "INSERT INTO licenses (id, key, license_type, status, school_id, valid_from) "
        "VALUES (%s,%s,'MAIN','ACTIVE',%s,NOW())",
        (uuid(), E2E_LICENSE_KEY, school_id))
    print(f"license created: {E2E_LICENSE_KEY}", file=sys.stderr)
cur.execute("UPDATE schools SET main_license_key=%s WHERE id=%s", (E2E_LICENSE_KEY, school_id))

# ── roles (school-scoped, like the app creates them) ─────────────────────────
role_ids = {}
for name in ("PARENT", "STUDENT", "TEACHER", "ADMIN", "DIRECTOR", "REGISTRAR",
             "LIBRARY", "HR", "CAFETERIA", "INVENTORY", "AUDITOR"):
    rid = one("SELECT id FROM roles WHERE school_id=%s AND name=%s LIMIT 1",
              (school_id, name))
    if not rid:
        rid = uuid()
        cur.execute(
            "INSERT INTO roles (id, school_id, name, level, is_active) "
            "VALUES (%s,%s,%s,%s,True)",
            (rid, school_id, name, "1"))
    role_ids[name] = rid

# ── password hash (once, shared by all four users) ───────────────────────────
pwd_hash = bcrypt_hash(E2E_PASSWORD)

# ── users ────────────────────────────────────────────────────────────────────
USERS = [
    ("roleparent@zenova.app", "E2E Parent", "PARENT"),
    ("rolestudent@zenova.app", "E2E Student", "STUDENT"),
    ("roleteacher@zenova.app", "E2E Teacher", "TEACHER"),
    ("roleadmin@zenova.app", "E2E Admin", "ADMIN"),
    # staff roles: portal coverage for the QA page sweeps
    ("roledirector@zenova.app", "E2E Director", "DIRECTOR"),
    ("roleregistrar@zenova.app", "E2E Registrar", "REGISTRAR"),
    ("rolelibrary@zenova.app", "E2E Librarian", "LIBRARY"),
    ("rolehr@zenova.app", "E2E HR", "HR"),
    ("rolecafeteria@zenova.app", "E2E Cafeteria", "CAFETERIA"),
    ("roleinventory@zenova.app", "E2E Inventory", "INVENTORY"),
    ("roleauditor@zenova.app", "E2E Auditor", "AUDITOR"),
]
user_ids = {}
for email, full_name, role_name in USERS:
    uid = one("SELECT id FROM users WHERE email=%s", (email,))
    if not uid:
        uid = uuid()
        cur.execute(
            "INSERT INTO users (id, email, hashed_password, full_name, "
            "is_active, is_superuser, is_view_only, must_change_password, "
            "role_id, school_id, branch_id, created_at, updated_at) "
            "VALUES (%s,%s,%s,%s,True,False,False,False,%s,%s,%s,NOW(),NOW())",
            (uid, email, pwd_hash, full_name, role_ids[role_name],
             school_id, branch_id))
    else:
        # Backfill on pre-existing users: login prefers the role_id FK, and a
        # stale user with NULL role_id 401s (known VM gotcha).
        cur.execute(
            "UPDATE users SET role_id=COALESCE(role_id,%s), "
            "school_id=COALESCE(school_id,%s), hashed_password=%s, "
            "is_active=True, mfa_enabled=False, "
            "is_superuser=COALESCE(is_superuser,False), "
            "is_view_only=COALESCE(is_view_only,False) "
            "WHERE id=%s AND deleted_at IS NULL",
            (role_ids[role_name], school_id, pwd_hash, uid))
    user_ids[role_name] = uid

    # user_roles assignment (dedup — unique constraint user_id+role_id)
    cur.execute(
        "INSERT INTO user_roles (id, user_id, role_id, assigned_at) "
        "VALUES (%s,%s,%s,NOW()) ON CONFLICT DO NOTHING",
        (uuid(), uid, role_ids[role_name]))

# ── parent profile linked to the parent user ─────────────────────────────────
parent_id = one("SELECT id FROM parents WHERE user_id=%s", (user_ids["PARENT"],))
if not parent_id:
    parent_id = uuid()
    cur.execute(
        "INSERT INTO parents (id, parent_id, full_name, relationship, phone_1, "
        "school_id, user_id) VALUES (%s,%s,%s,%s,%s,%s,%s)",
        (parent_id, "PAR-E2E-01", "E2E Parent", "father", "+251900000001",
         school_id, user_ids["PARENT"]))

# ── students: DSTU0001 (student-user linked), DSTU0002 ───────────────────────
def seed_student(code, first, last, link_user):
    sid = one("SELECT id FROM students WHERE student_id=%s", (code,))
    if not sid:
        sid = uuid()
        cur.execute(
            "INSERT INTO students (id, student_id, first_name, last_name, "
            "gender, date_of_birth, admission_date, status, school_id, "
            "branch_id, user_id) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
            (sid, code, first, last, "male", date(2012, 1, 1),
             date.today(), "active", school_id, branch_id, link_user))
    else:
        cur.execute(
            "UPDATE students SET user_id=COALESCE(user_id,%s), "
            "school_id=COALESCE(school_id,%s) WHERE id=%s",
            (link_user, school_id, sid))
    return sid

stu1 = seed_student("DSTU0001", "Abebe", "Kebede", user_ids["STUDENT"])
stu2 = seed_student("DSTU0002", "Tigist", "Hailu", None)

# ── foreign privacy-probe students (same school, linked to nobody) ──────────
stu3 = seed_student("DSTU0003", "Dawit", "Lemma", None)
stu4 = seed_student("DSTU0004", "Meron", "Tesfaye", None)

# ── parent -> student links (dedup) ──────────────────────────────────────────
for sid, rel in ((stu1, "father"), (stu2, "father")):
    cur.execute(
        "INSERT INTO parent_student_links (parent_id, student_id, school_id, "
        "relationship, is_primary) VALUES (%s,%s,%s,%s,True) "
        "ON CONFLICT DO NOTHING",
        (parent_id, sid, school_id, rel))

# ── academic year + parent invoice contract ──────────────────────────────────
# parent_portal/payments pages read invoices scoped to the parent's school;
# invoices.academic_year_id + created_by are NOT NULL. Statuses pending /
# partial / overdue are the ones the outstanding-invoices endpoint returns.
ay_id = one("SELECT id FROM academic_years WHERE school_id=%s AND name=%s",
            (school_id, "2025-2026"))
if not ay_id:
    ay_id = uuid()
    cur.execute(
        "INSERT INTO academic_years (id, name, start_date, end_date, "
        "is_current, school_id) VALUES (%s,%s,%s,%s,True,%s)",
        (ay_id, "2025-2026", date(2025, 9, 1), date(2026, 7, 1), school_id))


def seed_invoice(number, sid, status, total, paid, description):
    """Get-or-create one invoice (number is unique per school) + its line."""
    inv_id = one("SELECT id FROM invoices WHERE invoice_number=%s AND school_id=%s",
                 (number, school_id))
    if inv_id:
        return inv_id
    inv_id = uuid()
    cur.execute(
        "INSERT INTO invoices (id, invoice_number, student_id, academic_year_id, "
        "issue_date, due_date, total_amount, paid_amount, status, currency_code, "
        "school_id, created_by) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,'ETB',%s,%s)",
        (inv_id, number, sid, ay_id, date(2025, 9, 5), date(2025, 10, 5),
         total, paid, status, school_id, user_ids["ADMIN"]))
    cur.execute(
        "INSERT INTO invoice_lines (id, invoice_id, school_id, description, amount) "
        "VALUES (%s,%s,%s,%s,%s)",
        (uuid(), inv_id, school_id, description, total))
    return inv_id


seed_invoice("INV-2025-00001", stu1, "pending", "2500.00", "0.00", "Tuition Fee")
seed_invoice("INV-2025-00002", stu2, "partial", "1500.00", "750.00", "Registration Fee")
# foreign probes: their invoices live in the SAME school — the parent pages
# must school+ownership-scope them away (privacy assertions in parent.spec.ts)
seed_invoice("INV-2025-00003", stu3, "pending", "2200.00", "0.00", "Tuition Fee")
seed_invoice("INV-2025-00004", stu4, "pending", "1800.00", "0.00", "Activity Fee")

print(json.dumps({
    "school": school_id, "branch": branch_id,
    "roles": role_ids,
    "users": user_ids, "parent": parent_id,
    "students": [stu1, stu2],
}))
