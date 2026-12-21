"""Wipe the E2E identity graph so seed-e2e-users.py can prove its fresh path.

Counterpart to scripts/seed-e2e-users.py: removes everything that seed (and
seed-teacher-e2e.py) create — school, roles, users, profiles, links, teacher
assignments, exams, attendance residue. Transactional: either the whole wipe
commits or nothing changes. Run from the repo root:

  .venv312/Scripts/python.exe scripts/reset-e2e-data.py
"""
import os
import re
import sys
from pathlib import Path


def _zenova_require_school_machine() -> None:
    """Machine role guard (Round 3): a school-DB reset runs on S only."""
    marker = os.environ.get("ZENOVA_ROLE_FILE")
    if not marker:
        for cand in (Path("/etc/zenova-role"), Path.home() / ".zenova-role"):
            if cand.is_file() and os.access(cand, os.R_OK):
                marker = str(cand)
                break
    role = ""
    if marker and os.access(marker, os.R_OK):
        role = Path(marker).read_text().strip()[:8]
    print(f"[zenova-guard] host={os.uname().nodename} user={os.environ.get('USER', '?')} role={role or 'none'} required=S")
    if role == "S":
        return
    if not role and (os.environ.get("ZENOVA_ALLOW_UNMARKED") == "1" or os.environ.get("CI") == "1"):
        print("[zenova-guard] no marker; continuing (CI/test only)", file=sys.stderr)
        return
    if not role:
        print("REFUSED: no machine role marker. On the school server: echo S | sudo tee /etc/zenova-role", file=sys.stderr)
    else:
        print(f"REFUSED: this reset belongs to the school server (S), but this machine is marked '{role}'.\n" + "(Pass ZENOVA_ALLOW_UNMARKED=1 only in CI/test.)", file=sys.stderr)
    sys.exit(3)


_zenova_require_school_machine()

import psycopg2
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", "backend", ".env"))
url = os.environ.get("E2E_DATABASE_URL") or os.environ["DATABASE_URL"]
m = re.match(r"postgresql\+?(\w*)://([^:]+):([^@]+)@([^:/]+):(\d+)/(.+)", url)
conn = psycopg2.connect(
    dbname=m.group(6), user=m.group(2), password=m.group(3),
    host=m.group(4), port=m.group(5),
)
conn.autocommit = False
cur = conn.cursor()

E2E_EMAILS = ["roleparent@zenova.app", "rolestudent@zenova.app",
              "roleteacher@zenova.app", "roleadmin@zenova.app"]
STUDENT_CODES = ["DSTU0001", "DSTU0002", "STU-E2E-01", "STU-E2E-02"]

try:
    # teacher profile + assignments + timetable (roleteacher)
    cur.execute("SELECT id FROM teacher_profiles WHERE user_id IN "
                "(SELECT id FROM users WHERE email = ANY(%s))", (E2E_EMAILS,))
    profs = [r[0] for r in cur.fetchall()]
    # timetable_entries/teacher_subjects reference the profile id directly;
    # section/grade assignments use teacher_id.
    for table, cols in (
        ("timetable_entries", ["teacher_id"]),
        ("teacher_subjects", ["teacher_profile_id"]),
        ("teacher_section_assignments", ["teacher_id"]),
        ("teacher_grade_assignments", ["teacher_id"]),
    ):
        where = " OR ".join(f"{col} = ANY(%s)" for col in cols)
        cur.execute(f"DELETE FROM {table} WHERE {where}", tuple(profs for _ in cols))
        print(f"{table}: {cur.rowcount}")
    cur.execute("DELETE FROM teacher_profiles WHERE id = ANY(%s)", (profs,))
    print(f"teacher_profiles: {cur.rowcount}")

    # links before students (FK parent_student_links_student_id_fkey)
    cur.execute("DELETE FROM parent_student_links WHERE parent_id IN "
                "(SELECT id FROM parents WHERE user_id IN "
                "(SELECT id FROM users WHERE email = ANY(%s)))", (E2E_EMAILS,))
    print(f"parent_student_links: {cur.rowcount}")
    cur.execute("DELETE FROM parents WHERE user_id IN "
                "(SELECT id FROM users WHERE email = ANY(%s))", (E2E_EMAILS,))
    print(f"parents: {cur.rowcount}")

    # finance/attendance dependents before students (invoice_lines -> invoices
    # -> students chain, plus payments/attendance)
    cur.execute("DELETE FROM invoice_lines WHERE invoice_id IN "
                "(SELECT id FROM invoices WHERE student_id = ANY("
                "SELECT id FROM students WHERE student_id = ANY(%s)))",
                (STUDENT_CODES,))
    print(f"invoice_lines: {cur.rowcount}")
    # E2E payments carry a NULL student_id (invoice-linked only) — scope via
    # the invoice chain, not payments.student_id. school_transactions MUST be
    # cleaned before payments (FK school_transactions_payment_id_fkey).
    cur.execute("DELETE FROM platform_fees WHERE transaction_id IN ("
                "SELECT id FROM school_transactions WHERE payment_id IN ("
                "SELECT p2.id FROM payments p2 JOIN invoices i ON p2.invoice_id = i.id "
                "JOIN students s2 ON i.student_id = s2.id "
                "WHERE s2.student_id = ANY(%s)))",
                (STUDENT_CODES,))
    print(f"platform_fees: {cur.rowcount}")
    cur.execute("DELETE FROM school_transactions WHERE payment_id IN ("
                "SELECT p2.id FROM payments p2 JOIN invoices i ON p2.invoice_id = i.id "
                "JOIN students s2 ON i.student_id = s2.id "
                "WHERE s2.student_id = ANY(%s))",
                (STUDENT_CODES,))
    print(f"school_transactions: {cur.rowcount}")
    cur.execute("DELETE FROM payments WHERE invoice_id IN ("
                "SELECT id FROM invoices WHERE student_id = ANY("
                "SELECT id FROM students WHERE student_id = ANY(%s)))",
                (STUDENT_CODES,))
    print(f"payments(by invoice): {cur.rowcount}")
    for table in ("payments", "invoices", "attendance"):
        cur.execute(f"DELETE FROM {table} WHERE student_id = ANY("
                    "SELECT id FROM students WHERE student_id = ANY(%s))",
                    (STUDENT_CODES,))
        print(f"{table}: {cur.rowcount}")
    # exam results reference students (teacher seed); delete results + the
    # E2E exam before students. seed-teacher-e2e.py recreates them.
    cur.execute("DELETE FROM exam_results WHERE student_id IN ("
                "SELECT id FROM students WHERE student_id = ANY(%s))",
                (STUDENT_CODES,))
    print(f"exam_results: {cur.rowcount}")
    cur.execute("DELETE FROM exams WHERE name = 'E2E Test 1'")
    print(f"exams: {cur.rowcount}")
    cur.execute("DELETE FROM students WHERE student_id = ANY(%s)", (STUDENT_CODES,))
    print(f"students: {cur.rowcount}")

    # teacher-seed academic scaffolding AFTER students (students -> sections
    # and students.grade_id -> classes FKs). Order: sections -> subjects ->
    # classes -> exam_types. seed-teacher-e2e.py recreates them scoped to the
    # fresh school.
    for table, col, vals in (
        ("sections", "name", ["E2E Grade 1 A", "E2E Grade 2 A"]),
        ("subjects", "code", ["MATH-E2E"]),
        ("classes", "code", ["G1-E2E"]),
        ("exam_types", "name", ["E2E Test Type"]),
    ):
        cur.execute(f"DELETE FROM {table} WHERE {col} = ANY(%s)", (vals,))
        print(f"{table}: {cur.rowcount}")

    # user-scoped rows before users — audit-ish tables FK'd to users.id via
    # created_by/marked_by/registered_by style columns (schema varies)
    for table, col in (("journal_entries", "created_by"),
                       ("audit_logs", "user_id")):
        try:
            if table == "journal_entries":
                cur.execute("DELETE FROM journal_lines WHERE journal_entry_id IN "
                            "(SELECT id FROM journal_entries WHERE created_by IN "
                            "(SELECT id FROM users WHERE email = ANY(%s)))",
                            (E2E_EMAILS,))
                print(f"journal_lines: {cur.rowcount}")
            cur.execute(f"DELETE FROM {table} WHERE {col} IN "
                        "(SELECT id FROM users WHERE email = ANY(%s))",
                        (E2E_EMAILS,))
            print(f"{table}: {cur.rowcount}")
        except psycopg2.errors.UndefinedTable:
            conn.rollback()
            print(f"{table}: (table missing, skipped)")
    for table, col in (("notifications", "user_id"),):
        cur.execute(f"DELETE FROM {table} WHERE {col} IN "
                    "(SELECT id FROM users WHERE email = ANY(%s))",
                    (E2E_EMAILS,))
        print(f"{table}: {cur.rowcount}")
    # attendance rows MARKED BY the E2E teacher (marked_by FK) — these are
    # separate from the student-scoped attendance deleted above
    cur.execute("DELETE FROM attendance WHERE marked_by IN "
                "(SELECT id FROM users WHERE email = ANY(%s))", (E2E_EMAILS,))
    print(f"attendance(by marker): {cur.rowcount}")
    # per-user profile tables before users (library membership etc.)
    for table, col in (("library_members", "user_id"),
                       ("staff_profiles", "user_id")):
        try:
            cur.execute(f"DELETE FROM {table} WHERE {col} IN "
                        "(SELECT id FROM users WHERE email = ANY(%s))",
                        (E2E_EMAILS,))
            print(f"{table}: {cur.rowcount}")
        except psycopg2.errors.UndefinedTable:
            conn.rollback()
            print(f"{table}: (table missing, skipped)")
    cur.execute("DELETE FROM user_roles WHERE user_id IN "
                "(SELECT id FROM users WHERE email = ANY(%s))", (E2E_EMAILS,))
    print(f"user_roles: {cur.rowcount}")
    cur.execute("DELETE FROM password_history WHERE user_id IN "
                "(SELECT id FROM users WHERE email = ANY(%s))", (E2E_EMAILS,))
    print(f"password_history: {cur.rowcount}")
    cur.execute("DELETE FROM users WHERE email = ANY(%s)", (E2E_EMAILS,))
    print(f"users: {cur.rowcount}")

    cur.execute("DELETE FROM roles WHERE school_id IN "
                "(SELECT id FROM schools WHERE code = 'E2E-ACAD')")
    print(f"roles: {cur.rowcount}")
    cur.execute("DELETE FROM branches WHERE school_id IN "
                "(SELECT id FROM schools WHERE code = 'E2E-ACAD')")
    print(f"branches: {cur.rowcount}")
    cur.execute("DELETE FROM schools WHERE code = 'E2E-ACAD'")
    print(f"schools: {cur.rowcount}")

    conn.commit()
    print("COMMITTED — E2E graph wiped")
except psycopg2.errors.ForeignKeyViolation as e:
    conn.rollback()
    print("BLOCKED by FK (rolled back, nothing changed):",
          str(e).split("\n")[0][:200])
    raise SystemExit(1)
