"""Seed the web Playwright E2E users onto a fresh/CI database.

The web Playwright suite (frontend/e2e/*.spec.ts) logs in with users that no
backend seed creates (they only ever existed in long-lived dev databases):

  - admin@zenova.app / admin123            (dashboard.spec, login.spec, auth.setup)
  - admin@school.com / password123         (admin.spec)
  - teacher@school.com / password123       (teacher.spec)
  - student@school.com / password123       (student.spec)
  - registrar@school.com / password123     (registrar.spec, nfc.spec)
  - parent.kebede0@zenova.demo / test1234  (payments.spec)

Run AFTER scripts/seed_local_demo.py (which provides the ETA-DEMO school,
DSTU students, invoices, license and role*@ users that parent.spec's
child-scoping privacy assertions depend on). This script is additive
get-or-create: safe to re-run at any time. On a fresh DB it recreates the
missing identity graph inside the ETA-DEMO school (falls back to creating
the school if seed_local_demo has not run). To keep parent.spec's privacy
probes intact, users are linked to DSTU0005/DSTU0006 — never the probe
students (DSTU0003/DSTU0004) or roleparent's children (DSTU0001/DSTU0002).

Run from the repo root (or CI):
  DATABASE_URL=... python backend/scripts/seed_ci_e2e.py

Prints a JSON summary on the last line.
"""
import json
import os
import re
import sys
from datetime import date

import psycopg2

# dotenv is optional; env vars win either way (load_dotenv never overrides)
try:
    from dotenv import load_dotenv
except ImportError:  # container/CI: DATABASE_URL comes from the environment
    load_dotenv = None

if load_dotenv:
    load_dotenv(os.path.join(os.path.dirname(__file__), "..", "backend", ".env"))
# E2E_DATABASE_URL overrides backend/.env (used by tests against a scratch DB)
url = os.environ.get("E2E_DATABASE_URL") or os.environ["DATABASE_URL"]
m = re.match(r"postgresql\+?(\w*)://([^:]+):([^@]+)@([^:/]+):(\d+)/(.+)", url)
if not m:
    raise SystemExit(f"Cannot parse DATABASE_URL: {url!r}")
conn = psycopg2.connect(
    dbname=m.group(6), user=m.group(2), password=m.group(3),
    host=m.group(4), port=m.group(5),
)
conn.autocommit = True
cur = conn.cursor()

SCHOOL_NAME = "ZENOVA Demo Academy"
SCHOOL_CODE = "ETA-DEMO"


# ── bcrypt via the backend's own package (no dependency guessing) ────────────
def bcrypt_hash(password: str) -> str:
    for base in (os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."), "/app"):
        if os.path.isdir(os.path.join(base, "app")):
            sys.path.insert(0, base)
            break
    from app.core.security import get_password_hash  # uses backend settings

    return get_password_hash(password)


def one(sql, params=()):
    cur.execute(sql, params)
    r = cur.fetchone()
    return r[0] if r else None


def uuid():
    return one("SELECT md5(random()::text || clock_timestamp()::text)")


# ── school + branch (ETA-DEMO from seed_local_demo, else create) ────────────
school_id = one("SELECT id FROM schools WHERE code=%s LIMIT 1", (SCHOOL_CODE,))
if not school_id:
    school_id = uuid()
    cur.execute(
        "INSERT INTO schools (id, name, code, is_active, is_setup_complete) "
        "VALUES (%s,%s,%s,True,True)",
        (school_id, SCHOOL_NAME, SCHOOL_CODE))
    print(f"school created: {SCHOOL_NAME}", file=sys.stderr)

branch_id = one("SELECT id FROM branches WHERE school_id=%s AND code=%s LIMIT 1",
                (school_id, "CI-MAIN"))
if not branch_id:
    branch_id = uuid()
    cur.execute(
        "INSERT INTO branches (id, code, name, school_id, is_active) "
        "VALUES (%s,%s,%s,%s,True)",
        (branch_id, "CI-MAIN", f"{SCHOOL_NAME} Main", school_id))

# ── MAIN license so license-gated flows work on a fresh server ──────────────
if not one("SELECT main_license_key FROM schools WHERE id=%s", (school_id,)):
    lic_key = "ZNV-CI-E2E-0001-0001"
    if not one("SELECT id FROM licenses WHERE key=%s", (lic_key,)):
        # enum columns store member NAMES (known gotcha)
        cur.execute(
            "INSERT INTO licenses (id, key, license_type, status, school_id, valid_from) "
            "VALUES (%s,%s,'MAIN','ACTIVE',%s,NOW())",
            (uuid(), lic_key, school_id))
    cur.execute("UPDATE schools SET main_license_key=%s WHERE id=%s", (lic_key, school_id))

# ── roles (global rows, like seed_local_demo creates; school rows also match) ─
role_ids = {}
for name in ("ADMIN", "TEACHER", "STUDENT", "REGISTRAR", "PARENT"):
    rid = one("SELECT id FROM roles WHERE name=%s LIMIT 1", (name,))
    if not rid:
        rid = uuid()
        cur.execute(
            "INSERT INTO roles (id, name, level, is_active) VALUES (%s,%s,%s,True)",
            (rid, name, "1"))
    role_ids[name] = rid

# ── password hash (once, shared by all six users) ────────────────────────────
pwd_hash = bcrypt_hash("admin123")
pwd_hash_school = bcrypt_hash("password123")
pwd_hash_parent = bcrypt_hash("test1234")

# ── users ────────────────────────────────────────────────────────────────────
USERS = [
    ("admin@zenova.app", "Demo Admin", "ADMIN", pwd_hash),
    ("admin@school.com", "School Admin", "ADMIN", pwd_hash_school),
    ("teacher@school.com", "School Teacher", "TEACHER", pwd_hash_school),
    ("student@school.com", "School Student", "STUDENT", pwd_hash_school),
    ("registrar@school.com", "School Registrar", "REGISTRAR", pwd_hash_school),
    ("parent.kebede0@zenova.demo", "Parent Kebede", "PARENT", pwd_hash_parent),
]
user_ids = {}
for email, full_name, role_name, ph in USERS:
    uid = one("SELECT id FROM users WHERE email=%s", (email,))
    if not uid:
        uid = uuid()
        cur.execute(
            "INSERT INTO users (id, email, hashed_password, full_name, "
            "is_active, is_superuser, is_view_only, must_change_password, "
            "role_id, school_id, branch_id, created_at, updated_at) "
            "VALUES (%s,%s,%s,%s,True,False,False,False,%s,%s,%s,NOW(),NOW())",
            (uid, email, ph, full_name, role_ids[role_name], school_id, branch_id))
    else:
        # Backfill on pre-existing users: login prefers the role_id FK, and a
        # stale user with NULL role_id 401s (known VM gotcha).
        cur.execute(
            "UPDATE users SET role_id=COALESCE(role_id,%s), "
            "school_id=COALESCE(school_id,%s), branch_id=COALESCE(branch_id,%s), "
            "hashed_password=%s, is_active=True, mfa_enabled=False, "
            "must_change_password=False, "
            "is_superuser=COALESCE(is_superuser,False), "
            "is_view_only=COALESCE(is_view_only,False) "
            "WHERE id=%s AND deleted_at IS NULL",
            (role_ids[role_name], school_id, branch_id, ph, uid))
    user_ids[email] = uid

    # user_roles assignment (dedup — unique constraint user_id+role_id)
    cur.execute(
        "INSERT INTO user_roles (id, user_id, role_id, assigned_at) "
        "VALUES (%s,%s,%s,NOW()) ON CONFLICT DO NOTHING",
        (uuid(), uid, role_ids[role_name]))


# ── linked student profiles (students portal needs Student.user_id) ──────────
def link_student_user(code, uid):
    sid = one("SELECT id FROM students WHERE student_id=%s", (code,))
    if not sid:
        sid = uuid()
        cur.execute(
            "INSERT INTO students (id, student_id, first_name, last_name, "
            "gender, date_of_birth, admission_date, status, school_id, "
            "branch_id, user_id) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
            (sid, code, "E2E", "Student", "male", date(2012, 1, 1),
             date.today(), "active", school_id, branch_id, uid))
    else:
        cur.execute(
            "UPDATE students SET user_id=COALESCE(user_id,%s), "
            "school_id=COALESCE(school_id,%s) WHERE id=%s",
            (uid, school_id, sid))
    return sid


link_student_user("DSTU0005", user_ids["student@school.com"])

# ── parent profile + link (parent portal needs Parent.user_id) ───────────────
parent_id = one("SELECT id FROM parents WHERE user_id=%s", (user_ids["parent.kebede0@zenova.demo"],))
if not parent_id:
    parent_id = uuid()
    cur.execute(
        "INSERT INTO parents (id, parent_id, full_name, relationship, phone_1, "
        "school_id, user_id) VALUES (%s,%s,%s,%s,%s,%s,%s)",
        (parent_id, "PAR-CI-E2E-01", "Parent Kebede", "father", "+251900000001",
         school_id, user_ids["parent.kebede0@zenova.demo"]))
child_id = one("SELECT id FROM students WHERE student_id=%s", ("DSTU0006",))
if not child_id:
    child_id = uuid()
    cur.execute(
        "INSERT INTO students (id, student_id, first_name, last_name, "
        "gender, date_of_birth, admission_date, status, school_id, branch_id) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
        (child_id, "DSTU0006", "E2E", "Child", "male", date(2012, 1, 1),
         date.today(), "active", school_id, branch_id))
cur.execute(
    "INSERT INTO parent_student_links (parent_id, student_id, school_id, "
    "relationship, is_primary) VALUES (%s,%s,%s,%s,True) "
    "ON CONFLICT DO NOTHING",
    (parent_id, child_id, school_id, "father"))

print(json.dumps({
    "school": school_id, "branch": branch_id,
    "users": user_ids, "parent": parent_id,
    "students": [child_id],
}))
