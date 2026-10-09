"""Seed E2E role users from scratch so the mobile E2E suite works on a fresh DB.

Idempotent and additive: get-or-create for every row. Safe to re-run at any
time; on a freshly-reset DB it recreates the complete E2E identity graph.

Creates (all with password E2E_PASSWORD, default DryrunTest123!):
  - School "E2E Test Academy" (code E2E-ACAD) + main branch
  - Roles: PARENT, STUDENT, TEACHER, ADMIN (school-scoped, level "1")
  - Users: roleparent@, rolestudent@, roleteacher@, roleadmin@zenova.app
    (each with role_id FK set — login prefers it — plus a user_roles row)
  - Parent profile linked to the parent user
  - Students DSTU0001 (linked to the student user) and DSTU0002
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
for name in ("PARENT", "STUDENT", "TEACHER", "ADMIN"):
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

# ── parent -> student links (dedup) ──────────────────────────────────────────
for sid, rel in ((stu1, "father"), (stu2, "father")):
    cur.execute(
        "INSERT INTO parent_student_links (parent_id, student_id, school_id, "
        "relationship, is_primary) VALUES (%s,%s,%s,%s,True) "
        "ON CONFLICT DO NOTHING",
        (parent_id, sid, school_id, rel))

print(json.dumps({
    "school": school_id, "branch": branch_id,
    "roles": role_ids,
    "users": user_ids, "parent": parent_id,
    "students": [stu1, stu2],
}))
