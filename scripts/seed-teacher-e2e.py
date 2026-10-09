"""Seed teacher E2E data (additive, idempotent) in roleteacher's school.

Run from repo root:  backend/../.venv312/Scripts/python.exe scripts/seed-teacher-e2e.py
Nothing is mutated: only INSERTs / get-or-create. Prints the ids the E2E
script needs on the last line as JSON.
"""
import json
import os
import re
import sys
import uuid
from datetime import date, time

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

# Resolve the E2E teacher + school dynamically so the seed works on any DB
# state (including after scripts/reset-e2e-data.py wipes the identity graph).
cur.execute("SELECT id, school_id FROM users WHERE email=%s", ("roleteacher@zenova.app",))
r = cur.fetchone()
if not r:
    raise SystemExit("roleteacher@zenova.app not found — run scripts/seed-e2e-users.py first")
TEACHER_USER, SCHOOL = r[0], r[1]


def col_type(table, col):
    cur.execute(
        "SELECT data_type FROM information_schema.columns "
        "WHERE table_name=%s AND column_name=%s", (table, col))
    r = cur.fetchone()
    return r[0] if r else None


def get_or_create(table, match_col, match_val, cols):
    """Get-or-create scoped to the teacher's school: a bare match_col lookup
    can return a row from a previous (now-deleted) school after a wipe, which
    makes school-scoped API queries (marksheet, subject filter) 404."""
    school_col = "school_id" if any(
        c == "school_id" for c in cols) or table in (
        "classes", "sections", "subjects", "exam_types") else None
    if school_col:
        cur.execute(f"SELECT id FROM {table} WHERE {match_col}=%s AND school_id=%s LIMIT 1",
                    (match_val, SCHOOL))
    else:
        cur.execute(f"SELECT id FROM {table} WHERE {match_col}=%s LIMIT 1",
                    (match_val,))
    r = cur.fetchone()
    if r:
        return r[0]
    all_cols = {match_col: match_val, **cols}
    names = ", ".join(all_cols)
    ph = ", ".join(["%s"] * len(all_cols))
    cur.execute(f"INSERT INTO {table} (id, {names}) VALUES (%s, {ph})",
                [str(uuid.uuid4())] + list(all_cols.values()))
    return one_id(table, match_col, match_val)


def one_id(table, match_col, match_val):
    cur.execute(f"SELECT id FROM {table} WHERE {match_col}=%s LIMIT 1",
                (match_val,))
    return cur.fetchone()[0]


# --- academic structure -----------------------------------------------------
class_id = get_or_create("classes", "code", "G1-E2E", {
    "name": "Grade 1", "code": "G1-E2E", "school_id": SCHOOL,
})
sec_assigned = get_or_create("sections", "name", "E2E Grade 1 A", {
    "school_id": SCHOOL, "class_id": class_id,
})
sec_unassigned = get_or_create("sections", "name", "E2E Grade 2 A", {
    "school_id": SCHOOL, "class_id": class_id,
})
subject_id = get_or_create("subjects", "code", "MATH-E2E", {
    "school_id": SCHOOL, "name": "Mathematics", "class_id": class_id,
})

# --- teacher profile + assignments ------------------------------------------
cur.execute("SELECT id FROM teacher_profiles WHERE user_id=%s", (TEACHER_USER,))
r = cur.fetchone()
if r:
    prof_id = r[0]
else:
    prof_id = str(uuid.uuid4())
    cur.execute(
        "INSERT INTO teacher_profiles (id, school_id, user_id, teacher_id, "
        "qualification, department, employment_date) VALUES (%s,%s,%s,%s,%s,%s,%s)",
        (prof_id, SCHOOL, TEACHER_USER, "TCH-E2E-01", "BSc", "E2E", date.today()))

cur.execute("SELECT 1 FROM teacher_subjects WHERE teacher_profile_id=%s AND subject_id=%s",
            (prof_id, subject_id))
if not cur.fetchone():
    cur.execute(
        "INSERT INTO teacher_subjects (id, teacher_profile_id, subject_id, school_id) "
        "VALUES (%s,%s,%s,%s)", (str(uuid.uuid4()), prof_id, subject_id, SCHOOL))

cur.execute("SELECT 1 FROM teacher_grade_assignments WHERE teacher_id=%s AND grade_id=%s",
            (prof_id, class_id))
if not cur.fetchone():
    cur.execute(
        "INSERT INTO teacher_grade_assignments (id, school_id, teacher_id, grade_id) "
        "VALUES (%s,%s,%s,%s)", (str(uuid.uuid4()), SCHOOL, prof_id, class_id))

cur.execute("SELECT 1 FROM teacher_section_assignments WHERE teacher_id=%s AND section_id=%s",
            (prof_id, sec_assigned))
if not cur.fetchone():
    cur.execute(
        "INSERT INTO teacher_section_assignments (id, school_id, teacher_id, section_id) "
        "VALUES (%s,%s,%s,%s)", (str(uuid.uuid4()), SCHOOL, prof_id, sec_assigned))

# --- timetable entries (Mon + Wed maths slots) -------------------------------
dow_type = col_type("timetable_entries", "day_of_week")
dow_mon = 0 if dow_type and "int" in dow_type else "monday"
dow_wed = 2 if dow_type and "int" in dow_type else "wednesday"
cur.execute("SELECT 1 FROM timetable_entries WHERE teacher_id=%s AND subject_id=%s LIMIT 1",
            (prof_id, subject_id))
if not cur.fetchone():
    cur.execute(
        "INSERT INTO timetable_entries (id, school_id, day_of_week, start_time, "
        "end_time, subject_id, teacher_id, section_id) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
        (str(uuid.uuid4()), SCHOOL, dow_mon, time(8, 0), time(8, 45),
         subject_id, prof_id, sec_assigned))
    cur.execute(
        "INSERT INTO timetable_entries (id, school_id, day_of_week, start_time, "
        "end_time, subject_id, teacher_id, section_id) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
        (str(uuid.uuid4()), SCHOOL, dow_wed, time(10, 0), time(10, 45),
         subject_id, prof_id, sec_assigned))

# --- students in the assigned section ----------------------------------------
def student(code, first, last):
    cur.execute("SELECT id FROM students WHERE student_id=%s", (code,))
    r = cur.fetchone()
    if r:
        sid = r[0]
        # Backfill: the /teachers/me/students query filters Student.grade_id
        # (class-level), so seeded students must carry it too.
        cur.execute("UPDATE students SET grade_id=%s WHERE id=%s AND grade_id IS NULL",
                    (class_id, sid))
        return sid
    sid = str(uuid.uuid4())
    cur.execute(
        "INSERT INTO students (id, student_id, first_name, last_name, gender, "
        "date_of_birth, admission_date, section_id, grade_id, school_id) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
        (sid, code, first, last, "male", date(2016, 1, 1), date.today(),
         sec_assigned, class_id, SCHOOL))
    return sid

stu1 = student("STU-E2E-01", "Abebe", "Tesfaye")
stu2 = student("STU-E2E-02", "Sara", "Girma")

# --- exam-type, exam, results -------------------------------------------------
et_id = get_or_create("exam_types", "name", "E2E Test Type", {"school_id": SCHOOL})
cur.execute("SELECT id FROM exams WHERE name=%s AND school_id=%s", ("E2E Test 1", SCHOOL))
r = cur.fetchone()
if r:
    exam_id = r[0]
else:
    exam_id = str(uuid.uuid4())
    cur.execute(
        "INSERT INTO exams (id, school_id, name, exam_type_id, subject_id, "
        "class_id, exam_date, max_score) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
        (exam_id, SCHOOL, "E2E Test 1", et_id, subject_id, class_id,
         date.today(), 100))

for sid, score in ((stu1, 90), (stu2, 70)):
    cur.execute("SELECT 1 FROM exam_results WHERE exam_id=%s AND student_id=%s",
                (exam_id, sid))
    if not cur.fetchone():
        cur.execute(
            "INSERT INTO exam_results (id, school_id, exam_id, student_id, score, "
            "entered_by) VALUES (%s,%s,%s,%s,%s,%s)",
            (str(uuid.uuid4()), SCHOOL, exam_id, sid, score, TEACHER_USER))

print(json.dumps({
    "school": SCHOOL, "teacher_profile": prof_id,
    "subject": subject_id, "section_assigned": sec_assigned,
    "section_unassigned": sec_unassigned,
    "students": [stu1, stu2], "exam": exam_id,
    "day_of_week_type": dow_type,
}))
