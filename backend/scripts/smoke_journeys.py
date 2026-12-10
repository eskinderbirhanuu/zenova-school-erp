"""ZENOVA automated journey smoke tests — run INSIDE the backend container.

Usage:
    docker cp backend/scripts/smoke_journeys.py backend-api-1:/app/scripts/
    docker exec backend-api-1 sh -c "cd /app && PYTHONPATH=/app python scripts/smoke_journeys.py"

All evidence is printed; exit code 0 = every check passed, 1 = at least one failure.

  S1  Infra health checks
  S2  Provisions disposable smoke accounts (smoke.parent/student/teacher/finance
      @zenova.app) wired to real demo-student rows — removed again on exit.
  S3  Student-ownership scoping matrix (unified app.core.student_scoping):
      attendance / exam-results / student profile / documents for
      PARENT vs STUDENT vs TEACHER, including foreign-student 404s.
  S4  Journey B — finance: payment -> invoice update + journal entry (DB evidence,
      idempotent replay)
  S5  Journey C — QR attendance: generate -> scan -> duplicate scan; parent
      attendance.mark forbidden (CSRF enforced)
  S6  Journey D — cafeteria: wallet order debits balance + writes WalletTransaction
  S7  Journey E — library: duplicate-loan guard; issue -> auto overdue fine on
      return (DB evidence)

Business data created by journeys is kept (it is valid demo data); ONLY the
disposable smoke accounts/links are removed in teardown.
"""
import sys
import time
import uuid
from datetime import date, timedelta

import httpx

BASE = "http://localhost:8000/api/v1"
PASSWORD = "DryrunTest123!"

RESULTS: list[tuple[str, str, bool, str]] = []  # (section, check, ok, detail)


def check(section: str, name: str, ok: bool, detail: str = "") -> bool:
    RESULTS.append((section, name, bool(ok), detail))
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail else ""))
    return bool(ok)


def section(title: str) -> None:
    print(f"\n=== {title} " + "=" * max(0, 60 - len(title)))


def login_client(email: str) -> httpx.Client:
    """Login and return a cookie session with CSRF token fetched."""
    s = httpx.Client(base_url=BASE, timeout=30.0)
    r = s.post("/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code == 429:  # login limit (5/300s default) — wait it out once
        time.sleep(int(r.headers.get("Retry-After", 0)) or 60)
        r = s.post("/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code != 200:
        raise RuntimeError(f"login {email} failed: {r.status_code} {r.text[:200]}")
    s.get("/auth/csrf-token")  # sets csrf_token cookie for mutation calls
    return s


def csrf_headers(s: httpx.Client) -> dict:
    token = s.cookies.get("csrf_token", "")
    return {"X-CSRF-Token": token} if token else {}


def login_mfa_client(email: str) -> httpx.Client:
    """Full login for MFA-required roles (FINANCE): bootstrap TOTP then mfa/login.

    Flow: login -> mfa_token -> /auth/mfa/bootstrap/setup -> TOTP ->
    /auth/mfa/bootstrap/verify -> login again -> /auth/mfa/login -> cookies.
    """
    import pyotp

    s = httpx.Client(base_url=BASE, timeout=30.0)
    r = s.post("/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code == 429:
        time.sleep(int(r.headers.get("Retry-After", 0)) or 60)
        r = s.post("/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code != 200:
        raise RuntimeError(f"login {email} failed: {r.status_code} {r.text[:200]}")
    body = r.json()
    mfa_token = body.get("mfa_token")
    if not body.get("mfa_required") or not mfa_token:
        # Account does not require MFA — fall back to plain cookie session.
        s.get("/auth/csrf-token")
        return s

    s.get("/auth/csrf-token")  # bootstrap POSTs need the CSRF double-submit
    h = csrf_headers(s)
    rs = s.post("/auth/mfa/bootstrap/setup", json={"mfa_token": mfa_token}, headers=h)
    if rs.status_code != 200:
        raise RuntimeError(f"mfa bootstrap setup failed: {rs.status_code} {rs.text[:200]}")
    secret = rs.json()["secret"]
    code = pyotp.TOTP(secret).now()
    rv = s.post("/auth/mfa/bootstrap/verify", json={"mfa_token": mfa_token, "code": code}, headers=h)
    if rv.status_code != 200:
        raise RuntimeError(f"mfa bootstrap verify failed: {rv.status_code} {rv.text[:200]}")

    r = s.post("/auth/login", json={"email": email, "password": PASSWORD})
    if r.status_code == 429:
        time.sleep(int(r.headers.get("Retry-After", 0)) or 60)
        r = s.post("/auth/login", json={"email": email, "password": PASSWORD})
    mfa_token = r.json().get("mfa_token")
    if not mfa_token:
        raise RuntimeError("second login did not return mfa_token")
    code = pyotp.TOTP(secret).now()
    rl = s.post("/auth/mfa/login", json={"mfa_token": mfa_token, "mfa_code": code}, headers=h)
    if rl.status_code != 200:
        raise RuntimeError(f"mfa login failed: {rl.status_code} {rl.text[:200]}")
    s.get("/auth/csrf-token")
    return s


def items_of(payload):
    """Accept list or paginated envelope."""
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict) and "items" in payload:
        return payload["items"]
    return payload if payload is not None else []


# ── S2: disposable smoke accounts ────────────────────────────────────────────
_smoke_state: dict = {}


def provision_accounts(db) -> None:
    from app.core.security import get_password_hash
    from app.models.academic_year import AcademicYear
    from app.models.parent import Parent
    from app.models.parent_student_link import ParentStudentLink
    from app.models.role import Role
    from app.models.student import Student
    from app.models.user import User

    school = db.query(School_).filter(School_.code == "ETA-DEMO").first()
    assert school is not None, "ETA-DEMO school missing (run seed_local_demo.py)"
    _smoke_state["school_id"] = school.id

    suffix = uuid.uuid4().hex[:6]
    accounts = {
        "parent": f"smoke.parent.{suffix}@zenova.app",
        "student": f"smoke.student.{suffix}@zenova.app",
        "teacher": f"smoke.teacher.{suffix}@zenova.app",
        "finance": f"smoke.finance.{suffix}@zenova.app",
    }
    _smoke_state["emails"] = accounts
    pw_hash = get_password_hash(PASSWORD)
    users = {}
    for kind, email in accounts.items():
        role = db.query(Role).filter(Role.name == kind.upper()).first()
        user = User(
            id=str(uuid.uuid4()), email=email, employee_id=f"SMOKE-{kind[:6].upper()}-{suffix}",
            hashed_password=pw_hash, full_name=f"Smoke {kind.title()}",
            role_id=role.id, school_id=school.id, is_active=True,
            mfa_enabled=False, must_change_password=False,
        )
        db.add(user)
        users[kind] = user
    db.flush()

    # Two real demo students: one linked to the smoke PARENT, one to the smoke STUDENT.
    candidates = (db.query(Student)
                  .filter(Student.school_id == school.id, Student.user_id.is_(None))
                  .order_by(Student.student_id).all())
    taken = {s.user_id for s in candidates if s.user_id}
    free = [s for s in candidates if s.user_id is None]
    assert len(free) >= 2, "need >=2 unlinked demo students"
    child, self_student = free[0], free[1]

    child.user_id = None  # parent's child must not double as someone's user-linked student
    parent = Parent(
        id=str(uuid.uuid4()), parent_id=f"SMOKE-PAR-{suffix}",
        full_name="Smoke Parent", relationship="Mother",
        phone_1="+251922000001", school_id=school.id, user_id=users["parent"].id,
    )
    db.add(parent)
    db.flush()
    db.add(ParentStudentLink(
        parent_id=parent.id, student_id=child.id,
        school_id=school.id, relationship="Mother", is_primary=True,
    ))
    self_student.user_id = users["student"].id
    db.flush()

    _smoke_state.update({
        "child_id": child.id, "child_code": child.student_id,
        "self_id": self_student.id, "self_code": self_student.student_id,
        "teacher_id": users["teacher"].id,
        "finance_id": users["finance"].id,
        "parent_profile_id": parent.id,
        "grade_id": child.grade_id,
        "academic_year_id": (
            db.query(AcademicYear).filter(AcademicYear.school_id == school.id,
                                          AcademicYear.is_current == True).first().id
            if db.query(AcademicYear).filter(AcademicYear.school_id == school.id,
                                             AcademicYear.is_current == True).first()
            else db.query(AcademicYear).filter(AcademicYear.school_id == school.id).first().id
        ),
        "user_ids": {k: u.id for k, u in users.items()},
    })
    db.commit()
    # foreign student = any student that is NOT the parent's child / student self
    foreign = (db.query(Student)
               .filter(Student.school_id == school.id,
                       Student.id.notin_([child.id, self_student.id]))
               .order_by(Student.student_id).first())
    _smoke_state["foreign_id"] = foreign.id
    _smoke_state["foreign_code"] = foreign.student_id
    print(f"  accounts: parent->{child.student_id} | student->{self_student.student_id} | foreign={foreign.student_id}")


def teardown_accounts(db) -> None:
    """Remove smoke accounts without breaking the audit trail.

    Business rows created during the run (payments, journal entries, orders)
    legitimately reference smoke user ids via created_by FKs, so users are
    DEACTIVATED (login impossible, password invalidated) rather than deleted.
    Parent profile + links and exam fixtures are deleted; student user-links
    are cleared.
    """
    from app.models.exam import Exam, ExamResult, ExamType
    from app.models.parent import Parent
    from app.models.parent_student_link import ParentStudentLink
    from app.models.student import Student
    from app.models.subject import Subject
    from app.models.user import User

    fx = _smoke_state.get("exam_fixture_ids") or {}
    if fx:
        db.query(ExamResult).filter(ExamResult.exam_id == fx["exam_id"]).delete(synchronize_session=False)
        db.query(Exam).filter(Exam.id == fx["exam_id"]).delete(synchronize_session=False)
        db.query(ExamType).filter(ExamType.id == fx["exam_type_id"]).delete(synchronize_session=False)
        db.query(Subject).filter(Subject.id == fx["subject_id"]).delete(synchronize_session=False)
    from app.models.corporate_employee import CorporateEmployee
    from app.models.user import User as _User
    linked_user_ids = []
    for cid in _smoke_state.get("corporate_emp_ids", []):
        emp = db.query(CorporateEmployee).filter(CorporateEmployee.id == cid).first()
        if emp:
            if emp.user_id:
                linked_user_ids.append(emp.user_id)
            db.query(CorporateEmployee).filter(CorporateEmployee.id == cid).delete(synchronize_session=False)
    db.flush()  # employee rows must be gone before their linked users are deleted
    for uid in linked_user_ids:
        db.query(_User).filter(_User.id == uid).delete(synchronize_session=False)
    ids = _smoke_state.get("user_ids", {})
    for sid_key in ("child_id", "self_id"):
        sid = _smoke_state.get(sid_key)
        if sid:
            db.query(Student).filter(Student.id == sid).update({"user_id": None})
    pid = _smoke_state.get("parent_profile_id")
    if pid:
        db.query(ParentStudentLink).filter(ParentStudentLink.parent_id == pid).delete(synchronize_session=False)
        db.query(Parent).filter(Parent.id == pid).delete(synchronize_session=False)
    for uid in ids.values():
        db.query(User).filter(User.id == uid).update({
            "is_active": False,
            "hashed_password": "!deactivated-smoke-account",
            "must_change_password": False,
        }, synchronize_session=False)
    db.commit()
    print("  teardown: smoke accounts deactivated (audit trail preserved), links removed")


# ── S3: scoping matrix ───────────────────────────────────────────────────────

def _create_exam_fixtures(db) -> dict:
    """Create a minimal exam + 2 results (child + self + none for foreign) so the
    /exam-results scoping matrix is exercised live. Removed in teardown."""
    from app.models.academic_year import AcademicYear, Semester
    from app.models.exam import Exam, ExamResult, ExamType
    from app.models.subject import Subject

    school_id = _smoke_state["school_id"]
    # Pre-scrub fixtures orphaned by a crashed earlier run (marker-based):
    # S3 links results to REAL demo students, so leftovers pollute their
    # results pages until purged. S13 now polices this marker too.
    stale_subjects = db.query(Subject).filter(Subject.code == "SMK-SMOKE").all()
    for subj in stale_subjects:
        for ex in db.query(Exam).filter(Exam.subject_id == subj.id).all():
            db.query(ExamResult).filter(ExamResult.exam_id == ex.id).delete(synchronize_session=False)
            db.delete(ex)
        db.query(ExamType).filter(ExamType.school_id == school_id, ExamType.name == "SMOKE Test").delete(synchronize_session=False)
        db.delete(subj)
    if stale_subjects:
        db.commit()
        print(f"  [pre-scrub] removed {len(stale_subjects)} orphaned SMOKE exam fixture set(s)")
    ay = db.query(AcademicYear).filter(AcademicYear.school_id == school_id).first()
    semester = (db.query(Semester)
                .filter(Semester.academic_year_id == ay.id).first()) if ay else None
    subject = Subject(
        id=str(uuid.uuid4()), school_id=school_id,
        name="SMOKE Subject", code="SMK-SMOKE",
        class_id=_smoke_state["grade_id"],
    )
    db.add(subject)
    etype = ExamType(id=str(uuid.uuid4()), school_id=school_id, name="SMOKE Test")
    db.add(etype)
    db.flush()
    exam = Exam(
        id=str(uuid.uuid4()), school_id=school_id, name="SMOKE Exam",
        exam_type_id=etype.id, subject_id=subject.id,
        class_id=_smoke_state["grade_id"], semester_id=semester.id if semester else None,
        exam_date=date.today(), max_score=100,
    )
    db.add(exam)
    db.flush()
    for sid, score in ((_smoke_state["child_id"], 88), (_smoke_state["self_id"], 91)):
        db.add(ExamResult(
            id=str(uuid.uuid4()), school_id=school_id, exam_id=exam.id,
            student_id=sid, score=score, grade="A" if score >= 90 else "A-",
        ))
    db.commit()
    _smoke_state["exam_fixture_ids"] = {
        "subject_id": subject.id, "exam_type_id": etype.id,
        "exam_id": exam.id,
    }
    return _smoke_state["exam_fixture_ids"] | {"exam": exam}


def scope_matrix(db) -> None:
    sec = "S3 scoping"
    child = _smoke_state["child_id"]
    self_id = _smoke_state["self_id"]
    foreign = _smoke_state["foreign_id"]

    parent = login_client(_smoke_state["emails"]["parent"])
    student = login_client(_smoke_state["emails"]["student"])
    teacher = login_client(_smoke_state["emails"]["teacher"])

    # attendance
    r = parent.get("/attendance", params={"page_size": 200})
    rows = items_of(r.json()) if r.status_code == 200 else []
    p_ids = {x["student_id"] for x in rows if isinstance(x, dict) and "student_id" in x}
    check(sec, "PARENT attendance scoped to linked child only",
          r.status_code == 200 and p_ids <= {child} and len(rows) > 0,
          f"{len(rows)} rows, students={sorted(p_ids)[:3]}")
    r = student.get("/attendance", params={"page_size": 200})
    s_ids = {x["student_id"] for x in items_of(r.json())} if r.status_code == 200 else set()
    check(sec, "STUDENT attendance scoped to self only",
          r.status_code == 200 and s_ids <= {self_id} and len(s_ids) == 1,
          f"students={sorted(s_ids)[:3]}")
    r = teacher.get("/attendance", params={"page_size": 5})
    t_total = r.json().get("total", -1) if r.status_code == 200 else -1
    check(sec, "TEACHER attendance school-wide (no ownership filter)",
          r.status_code == 200 and t_total > len(p_ids), f"total={t_total}")

    # exam results (self-contained fixtures: exam + 2 results, removed on teardown)
    from app.models.exam import Exam, ExamResult
    from app.models.subject import Subject

    fx = _create_exam_fixtures(db)
    exam = fx["exam"]
    r = parent.get("/exam-results", params={"exam_id": exam.id})
    e_rows = items_of(r.json()) if r.status_code == 200 else []
    e_ids = {x["student_id"] for x in e_rows if isinstance(x, dict) and "student_id" in x}
    check(sec, "PARENT exam-results scoped to linked child only",
          r.status_code == 200 and e_ids <= {child} and len(e_rows) >= 1,
          f"{len(e_rows)} rows, students={sorted(e_ids)[:2]}")
    r = student.get("/exam-results", params={"exam_id": exam.id})
    se_rows = items_of(r.json()) if r.status_code == 200 else []
    se_ids = {x["student_id"] for x in se_rows if isinstance(x, dict) and "student_id" in x}
    check(sec, "STUDENT exam-results scoped to self only",
          r.status_code == 200 and se_ids <= {self_id} and len(se_ids) == 1,
          f"{len(se_rows)} rows")
    r = teacher.get("/exam-results", params={"exam_id": exam.id})
    te_rows = items_of(r.json()) if r.status_code == 200 else []
    check(sec, "TEACHER exam-results unfiltered",
          r.status_code == 200 and len(te_rows) == 2,
          f"{len(te_rows)} rows")

    # §10.34: the exams page renders Type/Subject/Class from display names, so
    # /exams must carry them (it printed raw UUIDs before) and /exam-types must
    # keep its paginated envelope (callers unwrap .items).
    r = teacher.get("/exams", params={"subject_id": fx["subject_id"]})
    x_rows = items_of(r.json()) if r.status_code == 200 else []
    x_row = next((row for row in x_rows if isinstance(row, dict) and row.get("id") == exam.id), None)
    check(sec, "GET /exams carries exam-type/subject/class display names",
          r.status_code == 200 and x_row is not None
          and x_row.get("exam_type_name") == "SMOKE Test"
          and x_row.get("subject_name") == "SMOKE Subject"
          and bool(x_row.get("class_name")),
          f"{r.status_code}, row={x_row}")
    r = teacher.get("/exam-types")
    t_items = (r.json().get("items") or []) if r.status_code == 200 else []
    check(sec, "GET /exam-types paginated envelope includes fixture type",
          r.status_code == 200 and any(t.get("id") == fx["exam_type_id"] for t in t_items),
          f"{r.status_code}, {len(t_items)} types")

    # student profile + documents ownership (404, no existence leak)
    r = parent.get(f"/students/{foreign}")
    check(sec, "PARENT foreign student profile -> 404", r.status_code == 404, f"got {r.status_code}")
    r = parent.get(f"/students/{child}")
    check(sec, "PARENT own child profile -> 200", r.status_code == 200, f"got {r.status_code}")
    r = student.get(f"/students/{foreign}/documents")
    check(sec, "STUDENT foreign documents -> 404", r.status_code == 404, f"got {r.status_code}")
    r = student.get(f"/students/{self_id}/documents")
    check(sec, "STUDENT own documents -> 200", r.status_code == 200, f"got {r.status_code}")
    r = teacher.get(f"/students/{foreign}/documents")
    check(sec, "TEACHER any-student documents -> 200", r.status_code == 200, f"got {r.status_code}")

    parent.close(); student.close(); teacher.close()


# ── S4: journey B — finance ──────────────────────────────────────────────────

def journey_finance(db) -> None:
    from decimal import Decimal

    from app.models.invoice import Invoice
    from app.models.journal import JournalEntry, JournalLine
    from app.models.payment import Payment

    sec = "S4 journey-B finance"
    fin = login_mfa_client(_smoke_state["emails"]["finance"])
    # Keep the client alive for S11 (a second MFA bootstrap would 409).
    _smoke_state["finance_client"] = fin

    # Pre-scrub residue from a crashed S4 run (markers: payment reference
    # string + INV-SMOKE-% invoice number).
    stale_pays = db.query(Payment).filter(
        Payment.reference == "smoke journey B").all()
    for pay in stale_pays:
        # Payment JEs carry the payment NUMBER in their description, not the id.
        stale_je = (db.query(JournalEntry)
                    .filter(JournalEntry.school_id == _smoke_state["school_id"],
                            JournalEntry.description.like(f"%{pay.payment_number}%"))
                    .first())
        if stale_je:
            db.query(JournalLine).filter(
                JournalLine.journal_entry_id == stale_je.id).delete(synchronize_session=False)
        # Payments reference their JE (journal_entry_id FK) — delete payments
        # before journal rows.
    db.query(Payment).filter(Payment.reference == "smoke journey B").delete(synchronize_session=False)
    for pay in stale_pays:
        stale_je = (db.query(JournalEntry)
                    .filter(JournalEntry.school_id == _smoke_state["school_id"],
                            JournalEntry.description.like(f"%{pay.payment_number}%"))
                    .first())
        if stale_je:
            db.query(JournalEntry).filter(
                JournalEntry.id == stale_je.id).delete(synchronize_session=False)
    db.query(Invoice).filter(Invoice.invoice_number.like("INV-SMOKE-%"),
                             Invoice.school_id == _smoke_state["school_id"]).delete(synchronize_session=False)
    db.commit()

    # Hermetic fixture: S4 owns its invoice instead of consuming the nearest
    # demo payable — repeated runs drained the demo pool (every invoice fully
    # paid), which hard-failed this section.
    invoice = Invoice(
        invoice_number=f"INV-SMOKE-{uuid.uuid4().hex[:8].upper()}",
        student_id=_smoke_state["child_id"],
        academic_year_id=_smoke_state["academic_year_id"],
        issue_date=date.today(), due_date=date.today() + timedelta(days=30),
        total_amount=Decimal("100.00"), paid_amount=Decimal("0.00"),
        status="draft", school_id=_smoke_state["school_id"],
        created_by=_smoke_state["finance_id"])
    db.add(invoice)
    db.commit()
    db.refresh(invoice)

    amount = 50.00
    before = (float(invoice.paid_amount), invoice.status)
    idem = f"SMOKE-{uuid.uuid4().hex[:10]}"

    payload = {"invoice_id": invoice.id, "amount": amount,
               "payment_method": "cash", "payment_date": date.today().isoformat(),
               "reference": "smoke journey B", "idempotency_key": idem}
    r = fin.post("/payments", json=payload, headers=csrf_headers(fin))
    ok = check(sec, "POST /payments 201", r.status_code in (200, 201),
               f"{r.status_code} {r.text[:120]}")
    if not ok:
        db.query(Invoice).filter(Invoice.id == invoice.id).delete(synchronize_session=False)
        db.commit()
        return
    payment_id = r.json()["id"]

    db.refresh(invoice)
    after = (float(invoice.paid_amount), invoice.status)
    check(sec, "invoice paid_amount/status updated", after[0] == before[0] + amount,
          f"{before} -> {after}")
    pay = db.query(Payment).filter(Payment.id == payment_id).first()
    check(sec, "Payment row persisted", pay is not None and float(pay.amount) == amount,
          f"{pay.payment_number if pay else None}")
    # Match the JE strictly via the API-provided journal_entry_id — never by
    # description or "newest in school", so cleanup can never touch a demo entry.
    je_id = r.json().get("journal_entry_id")
    je = db.query(JournalEntry).filter(JournalEntry.id == je_id).first() if je_id else None
    lines = db.query(JournalLine).filter(JournalLine.journal_entry_id == je.id).all() if je else []
    dr = sum(float(l.debit or 0) for l in lines)
    cr = sum(float(l.credit or 0) for l in lines)
    check(sec, "journal entry balanced (debits==credits>0)", je is not None and dr == cr and dr > 0,
          f"{je.entry_number if je else '-'} dr={dr} cr={cr} lines={len(lines)}")

    r2 = fin.post("/payments", json=payload, headers=csrf_headers(fin))
    dup_count = db.query(Payment).filter(Payment.idempotency_key == idem).count()
    check(sec, "idempotent replay creates no duplicate", dup_count == 1,
          f"replay={r2.status_code} rows={dup_count}")

    # Cleanup: the fixture (invoice + payment + its JE) is disposable.
    # FK order: payments reference JEs, so payments go first.
    db.query(Payment).filter(Payment.idempotency_key == idem).delete(synchronize_session=False)
    if je is not None:
        db.query(JournalLine).filter(JournalLine.journal_entry_id == je.id).delete(synchronize_session=False)
        db.query(JournalEntry).filter(JournalEntry.id == je.id).delete(synchronize_session=False)
    db.query(Invoice).filter(Invoice.id == invoice.id).delete(synchronize_session=False)
    db.commit()


# ── S5: journey C — QR attendance ────────────────────────────────────────────

def journey_qr(db) -> None:
    sec = "S5 journey-C QR"
    admin = login_client("roleadmin@zenova.app")   # QR cards are printed by staff with students.create
    teacher = login_client(_smoke_state["emails"]["teacher"])  # attendance.mark scans
    parent = login_client(_smoke_state["emails"]["parent"])
    self_id = _smoke_state["self_id"]
    today = date.today().isoformat()

    r = admin.post("/qr/generate", json={"reference_type": "student", "reference_id": self_id},
                   headers=csrf_headers(admin))
    ok = check(sec, "POST /qr/generate 201", r.status_code in (200, 201),
               f"{r.status_code} {r.text[:120]}")
    if not ok:
        admin.close(); teacher.close(); parent.close(); return
    qr_uuid = r.json()["uuid"]

    r = teacher.post("/scanner/attendance", json={"qr_uuid": qr_uuid, "date": today},
                     headers=csrf_headers(teacher))
    check(sec, "scan marks attendance", r.status_code == 200 and r.json().get("success"),
          str(r.json().get("message", r.text[:80]))[:80])
    r = teacher.post("/scanner/attendance", json={"qr_uuid": qr_uuid, "date": today},
                     headers=csrf_headers(teacher))
    check(sec, "duplicate scan idempotent", r.status_code == 200 and "Already marked" in r.json().get("message", ""),
          str(r.json().get("message", r.text[:80]))[:80])

    r = parent.post("/attendance/bulk", json=[{"student_id": self_id, "date": today, "status": "present"}],
                    headers=csrf_headers(parent))
    check(sec, "PARENT attendance.mark forbidden", r.status_code in (403, 422),
          f"{r.status_code} {r.text[:80]}")
    admin.close(); teacher.close(); parent.close()


# ── S6: journey D — cafeteria wallet ─────────────────────────────────────────

def journey_cafeteria(db) -> None:
    from decimal import Decimal

    from app.models.cafeteria import CafeteriaProduct
    from app.models.student import Student
    from app.models.wallet import Wallet, WalletTransaction

    sec = "S6 journey-D cafeteria"
    cafe = login_client("rolecafeteria@zenova.app")
    school_id = _smoke_state["school_id"]

    product = (db.query(CafeteriaProduct)
               .filter(CafeteriaProduct.school_id == school_id,
                       CafeteriaProduct.deleted_at.is_(None),
                       CafeteriaProduct.price <= 20)
               .order_by(CafeteriaProduct.stock.desc()).first())
    wallet_row = (db.query(Wallet)
                  .filter(Wallet.school_id == school_id, Wallet.deleted_at.is_(None),
                          Wallet.balance >= product.price)
                  .order_by(Wallet.balance.desc()).first())
    assert product is not None and wallet_row is not None, "cafeteria seed data missing"
    student = db.query(Student).filter(Student.id == wallet_row.student_id).first()

    before = float(wallet_row.balance)
    tx_before = db.query(WalletTransaction).filter(WalletTransaction.wallet_id == wallet_row.id).count()
    payload = {"customer_type": "wallet", "customer_id": student.id,
               "items": [{"product_id": product.id, "quantity": 1}],
               "payment_method": "wallet", "status": "pending"}
    r = cafe.post("/cafeteria/orders", json=payload, headers=csrf_headers(cafe))
    ok = check(sec, "wallet order accepted", r.status_code in (200, 201),
               f"{r.status_code} {r.text[:140]}")
    if ok:
        db.refresh(wallet_row)
        after = float(wallet_row.balance)
        tx_after = db.query(WalletTransaction).filter(WalletTransaction.wallet_id == wallet_row.id).count()
        total = float(r.json()["total"])
        check(sec, "balance debited exactly the order total", abs((before - after) - total) < 0.005,
              f"{before} -> {after} (total {total})")
        check(sec, "WalletTransaction written atomically",
              tx_after == tx_before + 1 and after == float(wallet_row.balance),
              f"tx rows {tx_before} -> {tx_after}")

    poor = (db.query(Wallet)
            .filter(Wallet.school_id == school_id, Wallet.deleted_at.is_(None),
                    Wallet.balance < product.price)
            .order_by(Wallet.balance.asc()).first())
    if poor is None:
        poor_bal = Decimal("0.00")
        poor_wallet = db.query(Wallet).filter(Wallet.school_id == school_id).first()
        poor_wallet.balance = poor_bal
        db.commit()
        poor = poor_wallet
        db.refresh(poor)
    poor_student = db.query(Student).filter(Student.id == poor.student_id).first()
    payload2 = {"customer_type": "wallet", "customer_id": poor_student.id,
                "items": [{"product_id": product.id, "quantity": 1}],
                "payment_method": "wallet", "status": "pending"}
    r = cafe.post("/cafeteria/orders", json=payload2, headers=csrf_headers(cafe))
    check(sec, "insufficient balance rejected", r.status_code in (400, 402, 409, 422),
          f"{r.status_code} {r.text[:100]}")

    # ── cleanup: undo the wallet debit + stock decrement (test isolation) ──
    # Wallet balances are a finite demo fixture: this journey used to debit
    # one order total per run and never restore, eventually draining the
    # pool below the cheapest qualifying product (which crashed the suite).
    # Reset the demo school's wallets and product stock to seed levels so the
    # suite stays re-runnable.
    db.rollback()
    try:
        db.query(Wallet).filter(Wallet.school_id == school_id).update(
            {Wallet.balance: Decimal("100.00")}, synchronize_session=False)
        for pname, seed_stock in (
            ("Chicken Wrap", 40), ("Veggie Burger", 30), ("Fruit Salad", 25),
            ("Smoothie", 35), ("Pizza Slice", 50), ("Bottled Water", 100),
            ("Coffee", 60), ("Chocolate Chip Cookie", 45),
        ):
            db.query(CafeteriaProduct).filter(
                CafeteriaProduct.school_id == school_id,
                CafeteriaProduct.name == pname).update(
                {CafeteriaProduct.stock: seed_stock}, synchronize_session=False)
        db.commit()
    except Exception as e:  # noqa: BLE001
        db.rollback()
        print(f"  S6 cleanup error: {e}")
    cafe.close()


# ── S7: journey E — library ──────────────────────────────────────────────────

def journey_library(db) -> None:
    from app.models.library import Book, BookBorrowing
    from app.models.library_fine import LibraryFine
    from app.models.student import Student

    sec = "S7 journey-E library"
    lib = login_client("rolelibrary@zenova.app")
    school_id = _smoke_state["school_id"]

    active = db.query(BookBorrowing).filter(
        BookBorrowing.school_id == school_id, BookBorrowing.status == "borrowed").first()
    if active is not None:
        payload = {"book_id": active.book_id, "borrower_type": "student",
                   "borrower_id": active.borrower_id,
                   "due_date": (date.today() + timedelta(days=7)).isoformat()}
        r = lib.post("/library/borrowings", json=payload, headers=csrf_headers(lib))
        check(sec, "duplicate active loan rejected 400", r.status_code == 400,
              f"{r.status_code} {r.text[:90]}")

    book = (db.query(Book)
            .filter(Book.school_id == school_id, Book.available_quantity >= 2)
            .order_by(Book.title).first())
    assert book is not None, "no book with >=2 available"
    active_borrowers = {b.borrower_id for b in db.query(BookBorrowing).filter(
        BookBorrowing.book_id == book.id, BookBorrowing.status == "borrowed").all()}
    borrower = (db.query(Student)
                .filter(Student.school_id == school_id, Student.id.notin_(active_borrowers))
                .order_by(Student.student_id).first())
    avail_before = int(book.available_quantity)
    payload = {"book_id": book.id, "borrower_type": "student", "borrower_id": borrower.id,
               "due_date": (date.today() - timedelta(days=1)).isoformat()}  # already overdue
    r = lib.post("/library/borrowings", json=payload, headers=csrf_headers(lib))
    ok = check(sec, "overdue due_date accepted on issue", r.status_code in (200, 201),
               f"{r.status_code} {r.text[:90]}")
    if not ok:
        lib.close(); return
    borrowing_id = r.json()["id"]

    r = lib.post(f"/library/borrowings/{borrowing_id}/return", headers=csrf_headers(lib))
    check(sec, "return succeeds with auto-fine", r.status_code in (200, 201),
          f"{r.status_code} {r.text[:90]}")
    row = db.query(BookBorrowing).filter(BookBorrowing.id == borrowing_id).first()
    fine = db.query(LibraryFine).filter(LibraryFine.borrowing_id == borrowing_id).first()
    db.refresh(book)
    check(sec, "borrowing closed + fine recorded (unpaid)",
          row.status == "returned" and fine is not None and fine.status == "unpaid" and float(fine.amount) > 0,
          f"status={row.status} fine={fine.amount if fine else None}")
    check(sec, "availability restored", int(book.available_quantity) == avail_before,
          f"{avail_before} -> {int(book.available_quantity)}")

    # §10.33: members endpoint now builds plain dicts (the old model_validate
    # path touched a nonexistent phone column and 500'd on any real row).
    r = lib.get("/library/members?page=1&page_size=5", headers=csrf_headers(lib))
    members = r.json().get("items", []) if r.status_code == 200 else []
    check(sec, "library members endpoint returns dict rows (no phone key)",
          r.status_code == 200 and all(isinstance(m, dict) and "phone" not in m and m.get("name") for m in members),
          f"{r.status_code} items={len(members)}")

    # §10.33: borrowings rows carry book_title/borrower_name enrichment.
    r = lib.get("/library/borrowings?page=1&page_size=5", headers=csrf_headers(lib))
    brows = r.json().get("items", []) if r.status_code == 200 else []
    check(sec, "library borrowings rows enriched with book_title + borrower_name",
          r.status_code == 200 and bool(brows) and all(
              b.get("book_title") and b.get("borrower_name") for b in brows),
          f"{r.status_code} rows={len(brows)} first={brows[0].get('book_title') if brows else None}")

    # §10.33: status filter returns only matching rows (drives the borrowed KPI).
    r = lib.get("/library/borrowings?status=borrowed&page=1&page_size=200", headers=csrf_headers(lib))
    active_rows = r.json().get("items", []) if r.status_code == 200 else []
    check(sec, "library borrowings status=borrowed filter server-side",
          r.status_code == 200 and all(b.get("status") == "borrowed" for b in active_rows),
          f"{r.status_code} active={len(active_rows)}")
    lib.close()


# ── S8: corporate platform module ────────────────────────────────────────────

def journey_corporate(db) -> None:
    from app.models.corporate_employee import CorporateEmployee
    from app.models.user import User

    sec = "S8 corporate"
    corp = login_client("rolecorporate@zenova.app")
    admin = login_client("roleadmin@zenova.app")  # school ADMIN: corporate endpoints must 403

    r = corp.get("/corporate/dashboard")
    d = r.json() if r.status_code == 200 else {}
    check(sec, "corporate admin dashboard",
          r.status_code == 200 and d.get("total_employees", 0) >= 5 and d.get("department_count", 0) >= 4,
          f"total={d.get('total_employees')} depts={d.get('department_count')}")

    r = corp.get("/corporate/departments")
    depts = items_of(r.json()) if r.status_code == 200 else []
    check(sec, "departments listed", r.status_code == 200 and len(depts) >= 4,
          f"{len(depts)} departments")

    r = corp.get("/corporate/employees")
    emps = items_of(r.json()) if r.status_code == 200 else []
    named = [e for e in emps if e.get("department_name")]
    check(sec, "employees listed with department names",
          r.status_code == 200 and len(emps) >= 5 and len(named) >= 4,
          f"{len(emps)} employees, {len(named)} with department")

    # Create without user_id — backend auto-provisions the linked account.
    r = corp.post("/corporate/employees", json={
        "full_name": "Smoke Corp Employee", "email": f"smoke.corp.{uuid.uuid4().hex[:6]}@zenova.app",
        "department_id": depts[0]["id"] if depts else None,
        "position": "Smoke Tester", "employment_type": "contract",
    }, headers=csrf_headers(corp))
    ok = check(sec, "create employee auto-provisions user", r.status_code in (200, 201),
               f"{r.status_code} {r.text[:120]}")
    if ok:
        emp = r.json()
        _smoke_state.setdefault("corporate_emp_ids", []).append(emp["id"])
        row = db.query(CorporateEmployee).filter(CorporateEmployee.id == emp["id"]).first()
        linked = db.query(User).filter(User.id == row.user_id).first() if row else None
        check(sec, "DB: employee + linked user (must_change_password)",
              row is not None and linked is not None and linked.must_change_password is True
              and linked.school_id is None,
              f"emp={row.employee_id if row else None} user={linked.email if linked else None}")

        r2 = corp.patch(f"/corporate/employees/{emp['id']}", json={"position": "Senior Tester"},
                        headers=csrf_headers(corp))
        db.refresh(row)
        check(sec, "update employee persists", r2.status_code == 200 and row.position == "Senior Tester",
              f"position={row.position}")

        r3 = corp.get(f"/corporate/employees/{emp['id']}")
        check(sec, "get single employee", r3.status_code == 200 and r3.json().get("department_name"),
              f"dept={r3.json().get('department_name')}")

    r = admin.get("/corporate/dashboard")
    check(sec, "school ADMIN blocked from corporate (require_role)", r.status_code == 403,
          f"{r.status_code} {r.text[:80]}")

    corp.close(); admin.close()


# ── S9: corporate card lifecycle & scan endpoints ───────────────────────────

def journey_corporate_cards(db) -> None:
    from app.models.corporate_employee import CorporateEmployee
    from app.models.user import User
    from app.services.nfc_v2_service import hash_card_uid

    sec = "S9 corporate cards"
    corp = login_client("rolecorporate@zenova.app")

    # Pick a seeded employee and remember the linked user for cleanup.
    emp_row = (db.query(CorporateEmployee)
               .filter(CorporateEmployee.deleted_at.is_(None))
               .order_by(CorporateEmployee.employee_id).first())
    emp_uuid = emp_row.id

    r = corp.get("/nfc/print-requests")
    check(sec, "corporate admin lists print-requests (CARD_PRINT)", r.status_code == 200,
          f"{r.status_code} {r.text[:80]}")

    card_uid = f"04:SM:{uuid.uuid4().hex[:6].upper()}"
    r = corp.post("/nfc/employee/assign",
                  json={"reference_id": emp_uuid, "card_uid": card_uid, "card_tier": "premium"},
                  headers=csrf_headers(corp))
    ok = check(sec, "assign employee card (CARD_PRINT_ASSIGN)", r.status_code in (200, 201),
               f"{r.status_code} {r.text[:110]}")
    if ok:
        # scan the card (any authenticated user) — writes NfcScanLog
        r = corp.post("/nfc/scan", json={"card_uid": card_uid, "scan_type": "gate"},
                      headers=csrf_headers(corp))
        ok_scan = check(sec, "scan assigned employee card", r.status_code == 200 and r.json().get("success"),
                        str(r.json().get("message", r.text[:80]))[:80])

        r = corp.get("/nfc/scan-logs")
        logs = items_of(r.json()) if r.status_code == 200 else []
        check(sec, "scan-logs include the new scan (AUDIT_VIEW)",
              r.status_code == 200 and any(l.get("card_uid") == hash_card_uid(card_uid) for l in logs),
              f"{len(logs)} log rows")

        # print-request lifecycle for the card
        r = corp.post("/nfc/print-request", json={"card_type": "employee", "reference_id": emp_uuid,
                                                 "notes": "smoke S9"}, headers=csrf_headers(corp))
        ok_req = check(sec, "create print request", r.status_code in (200, 201),
                       f"{r.status_code} {r.text[:90]}")
        if ok_req:
            req_id = r.json()["id"]
            r = corp.patch(f"/nfc/print-request/{req_id}/process?process=approve", headers=csrf_headers(corp))
            if r.status_code in (404, 405, 422):
                r = corp.patch(f"/nfc/print-request/{req_id}/process?action=approve", headers=csrf_headers(corp))
            check(sec, "approve print request", r.status_code == 200 and r.json().get("status") == "approved",
                  f"{r.status_code} {r.text[:80]}")

        # cleanup: card + scan log + print request + nothing user-visible left
        from app.models.employee_card import EmployeeCard
        from app.models.nfc_scan_log import NfcScanLog
        from app.models.card_print_request import CardPrintRequest
        db.query(EmployeeCard).filter(EmployeeCard.card_uid == hash_card_uid(card_uid)).delete(synchronize_session=False)
        if ok_scan:
            db.query(NfcScanLog).filter(NfcScanLog.card_uid == hash_card_uid(card_uid)).delete(synchronize_session=False)
        if ok_req:
            db.query(CardPrintRequest).filter(CardPrintRequest.reference_id == emp_uuid,
                                              CardPrintRequest.notes == "smoke S9").delete(synchronize_session=False)
        db.commit()

    corp.close()


# ── S10: bulk-assign + student-card lifecycle ────────────────────────────

def journey_bulk_and_student_cards(db) -> None:
    from app.models.nfc_scan_log import NfcScanLog
    from app.models.student import Student
    from app.models.student_card import StudentCard
    from app.services.nfc_v2_service import hash_card_uid

    sec = "S10 bulk + student cards"
    corp = login_client("rolecorporate@zenova.app")
    admin = login_client("roleadmin@zenova.app")
    school_id = _smoke_state["school_id"]

    # Pick two clean demo students (no card yet) for the CSV batch.
    assigned_uids = {c.card_uid for c in db.query(StudentCard.card_uid).all()}
    assigned_student_ids = {c.student_id for c in db.query(StudentCard.student_id).all()}
    students = (db.query(Student)
                .filter(Student.school_id == school_id,
                        Student.id.notin_(assigned_student_ids) if assigned_student_ids else True)
                .order_by(Student.student_id).limit(2).all())
    assert len(students) == 2, "need 2 card-free students"
    uid1 = f"04:AA:{uuid.uuid4().hex[:6].upper()}"
    uid2 = f"04:BB:{uuid.uuid4().hex[:6].upper()}"
    # unknown card_type is schema-rejected (whole request 422)
    items = [
        {"card_type": "student", "reference_id": students[0].id, "card_uid": uid1, "card_tier": "standard"},
        {"card_type": "student", "reference_id": students[1].id, "card_uid": uid2, "card_tier": "premium"},
    ]
    r = corp.post("/nfc/bulk-assign", json=items + [{"card_type": "alien", "reference_id": students[0].id,
                                                    "card_uid": f"04:XX:{uuid.uuid4().hex[:6].upper()}"}],
                  headers=csrf_headers(corp))
    check(sec, "unknown card_type rejected 422", r.status_code == 422,
          f"{r.status_code} {r.text[:90]}")

    r = corp.post("/nfc/bulk-assign", json=items, headers=csrf_headers(corp))
    ok = check(sec, "bulk-assign accepted (CARD_PRINT_ASSIGN)", r.status_code == 200,
               f"{r.status_code} {r.text[:110]}")
    if ok:
        body = r.json()
        check(sec, "bulk-assign 2 success / 0 failures",
              body.get("success_count") == 2 and body.get("failure_count") == 0,
              f"success={body.get('success_count')} failed={body.get('failure_count')}")
        c1 = db.query(StudentCard).filter(StudentCard.card_uid == hash_card_uid(uid1)).first()
        c2 = db.query(StudentCard).filter(StudentCard.card_uid == hash_card_uid(uid2)).first()
        check(sec, "DB: both student cards persisted with tiers",
              c1 is not None and c2 is not None
              and c1.card_tier == "standard" and c2.card_tier == "premium",
              f"{c1.card_tier if c1 else None} / {c2.card_tier if c2 else None}")

        # per-row error path: replaying the same batch hits the duplicate-UID guard
        r2 = corp.post("/nfc/bulk-assign", json=items, headers=csrf_headers(corp))
        body2 = r2.json()
        check(sec, "duplicate card UIDs rejected per-row",
              r2.status_code == 200 and body2.get("success_count") == 0 and body2.get("failure_count") == 2,
              f"success={body2.get('success_count')} failed={body2.get('failure_count')} errors={str(body2.get('errors'))[:80]}")

        # student-card lifecycle: scan by-card lookup + status update
        r = corp.get(f"/nfc/student/by-card/{uid1}")
        check(sec, "by-card lookup resolves student",
              r.status_code == 200 and r.json().get("student_id") == students[0].student_id,
              f"{r.status_code} {r.json().get('first_name', '')}")

        r = admin.patch(f"/nfc/card/student/{c1.id}/status?status=lost", headers=csrf_headers(admin))
        db.refresh(c1)
        check(sec, "card status update (school ADMIN, STUDENT perms)",
              r.status_code == 200 and c1.status == "lost", f"status={c1.status}")

        # a lost card must not scan successfully
        r = corp.post("/nfc/scan", json={"card_uid": uid1, "scan_type": "gate"}, headers=csrf_headers(corp))
        lost_rejected = (r.status_code == 404) or (r.status_code == 200 and not r.json().get("success"))
        check(sec, "lost card scan rejected", lost_rejected, f"{r.status_code} {str(r.json().get('detail', r.json().get('message', '')))[:60]}")

        # expiry path: set expiry in the past, restore status active, scan again
        db.execute(
            __import__("sqlalchemy").update(StudentCard)
            .where(StudentCard.id == c1.id)
            .values(status="active", expiry_date=__import__("datetime").datetime.now(__import__("datetime").UTC) - __import__("datetime").timedelta(days=1))
        )
        db.commit()
        db.refresh(c1)
        r = corp.post("/nfc/scan", json={"card_uid": uid1, "scan_type": "gate"}, headers=csrf_headers(corp))
        body_ok = False
        if r.status_code == 200:
            try:
                body_ok = not r.json().get("success")
            except Exception:
                body_ok = False
        expired_rejected = r.status_code in (400, 404) or body_ok
        check(sec, "expired card scan rejected", expired_rejected,
              f"{r.status_code} {r.text[:60]}")

        # cleanup: cards + any scan logs generated by the probes
        uids = [hash_card_uid(u) for u in (uid1, uid2)]
        db.query(StudentCard).filter(StudentCard.card_uid.in_(uids)).delete(synchronize_session=False)
        db.query(NfcScanLog).filter(NfcScanLog.card_uid.in_(uids)).delete(synchronize_session=False)
        db.commit()

    corp.close(); admin.close()


# ── S11: purchase-order lifecycle (line items, approval, stock receiving) ──

def journey_purchase_orders(db) -> None:
    from decimal import Decimal
    from app.models.inventory import InventoryItem, StockMovement
    from app.models.number_sequence import NumberSequence
    from app.models.procurement import PurchaseOrder, PurchaseOrderItem, SupplierPayment

    sec = "S11 purchase orders"
    inv = login_client("roleinventory@zenova.app")
    school_id = _smoke_state["school_id"]
    year = __import__("datetime").datetime.now(__import__("datetime").UTC).year
    from app.models.procurement import GoodsReceipt, GoodsReceiptLine
    gr_count0 = db.query(GoodsReceipt).filter(GoodsReceipt.school_id == school_id).count()

    # Finance keeps read access (inventory manages, finance views).
    # Reuse S4's authenticated finance client — a second MFA bootstrap on the
    # same disposable account would 409 (MFA already enabled).
    fin = _smoke_state.get("finance_client")
    if fin is None:
        fin = login_mfa_client(_smoke_state["emails"]["finance"])
    stmt_cleanup: dict = {}
    _smoke_state["finance_client"] = fin
    r = fin.get("/purchase-orders")
    check(sec, "finance role may view purchase orders", r.status_code == 200,
          f"{r.status_code} {r.text[:80]}")

    r = inv.get("/purchase-orders")
    listed = items_of(r.json()) if r.status_code == 200 else []
    check(sec, "inventory role list shows seeded POs", r.status_code == 200 and len(listed) >= 5,
          f"{r.status_code} total={len(listed)}")

    # Fixture item must not already sit on an open PO — those are excluded
    # from reorder suggestions by design.
    open_item_ids = {
        row[0] for row in (
            db.query(PurchaseOrderItem.item_id)
            .join(PurchaseOrder, PurchaseOrderItem.purchase_order_id == PurchaseOrder.id)
            .filter(PurchaseOrder.school_id == school_id,
                    PurchaseOrder.status.in_(("draft", "submitted", "approved", "partial")),
                    PurchaseOrderItem.item_id.isnot(None))
            .all()
        )
    }
    item = (db.query(InventoryItem)
            .filter(InventoryItem.school_id == school_id,
                    InventoryItem.deleted_at.is_(None),
                    ~InventoryItem.id.in_(open_item_ids) if open_item_ids else True)
            .order_by(InventoryItem.created_at).first())
    assert item is not None, "need an inventory item free of open POs"
    qty0 = Decimal(str(item.quantity))
    price0 = Decimal(str(item.unit_price or 0))

    created_ids: list[str] = []
    po_numbers: list[str] = []
    # Reorder-suggestion fixture: push the item below its minimum (restored in cleanup).
    item_min0 = Decimal(str(item.min_quantity or 0))
    item_qty0, item_price0_keep = qty0, price0
    fx_qty = Decimal("10")
    item.min_quantity = Decimal("50")
    item.quantity = fx_qty
    db.commit()
    try:
        r = inv.get("/purchase-orders/reorder-suggestions")
        groups = r.json() if r.status_code == 200 else []
        hits = [g for g in groups if any(i.get("item_id") == item.id for i in g.get("items", []))]
        check(sec, "low-stock item appears in suggestions",
              r.status_code == 200 and len(hits) == 1
              and hits[0]["items"][0]["suggested_quantity"] == 90.0  # 2*50 - 10
              and hits[0]["items"][0]["unit_cost"] > 0,
              f"{r.status_code} groups={len(groups)} suggested={hits[0]['items'][0]['suggested_quantity'] if hits else None}")

        # Once the item sits on an OPEN PO it must disappear from suggestions.
        r = inv.post("/purchase-orders", json={
            "supplier": "Smoke Reorder Holder",
            "items": [{"item_id": item.id, "description": "Smoke open-PO holder", "quantity": 1, "unit_cost": 1.00}],
        }, headers=csrf_headers(inv))
        holder = r.json()
        created_ids.append(holder["id"]); po_numbers.append(holder["po_number"])
        r = inv.get("/purchase-orders/reorder-suggestions")
        groups = r.json() if r.status_code == 200 else []
        still = [g for g in groups if any(i.get("item_id") == item.id for i in g.get("items", []))]
        check(sec, "item on an open PO is skipped by suggestions",
              r.status_code == 200 and not still, f"still_listed={len(still)}")

        # ── PO A: stock line + non-stock line, full lifecycle ──
        r = inv.post("/purchase-orders", json={
            "supplier": "Smoke Supplier", "expected_date": None,
            "items": [
                {"item_id": item.id, "description": "Smoke stock line", "quantity": 6, "unit_cost": 10.00},
                {"item_id": None, "description": "Smoke service line", "quantity": 1, "unit_cost": 40.00},
            ],
        }, headers=csrf_headers(inv))
        ok = check(sec, "create PO with line items", r.status_code == 200, f"{r.status_code} {r.text[:110]}")
        if not ok:
            return
        po_a = r.json()
        created_ids.append(po_a["id"]); po_numbers.append(po_a["po_number"])
        check(sec, "PO number format + draft total from lines",
              __import__("re").fullmatch(r"PO-\d{4}-\d{5}", po_a["po_number"]) is not None
              and po_a["status"] == "draft" and Decimal(str(po_a["total_amount"])) == Decimal("100.00")
              and len(po_a["items"]) == 2,
              f"{po_a['po_number']} {po_a['status']} total={po_a['total_amount']}")
        check(sec, "list endpoint returns the new PO", any(p["id"] == po_a["id"] for p in items_of(inv.get("/purchase-orders").json())))

        # supplier filtering + per-supplier rollups
        rs = inv.get("/purchase-orders/stats")
        rows = rs.json() if rs.status_code == 200 else []
        check(sec, "supplier stats rollups present", rs.status_code == 200 and len(rows) >= 1 and all(
            {"supplier", "total_pos", "open_pos", "received_pos", "outstanding_units", "on_time_rate"} <= set(row)
            for row in rows), f"{rs.status_code} suppliers={len(rows)}")
        unlinked = [row for row in rows if row.get("supplier_id") is None and row.get("supplier") == "Smoke Supplier"]
        check(sec, "stats group unlinked smoke PO separately", bool(unlinked) and unlinked[0]["total_pos"] >= 1,
              f"unlinked_rows={len(unlinked)}")
        linked = next((row for row in rows if row.get("supplier_id")), None)
        if linked:
            r2 = inv.get(f"/purchase-orders?supplier_id={linked['supplier_id']}")
            items2 = items_of(r2.json()) if r2.status_code == 200 else []
            check(sec, "supplier_id filter returns only that supplier",
                  r2.status_code == 200 and len(items2) >= 1
                  and all(p.get("supplier_id") == linked["supplier_id"] for p in items2),
                  f"{r2.status_code} total={len(items2)}")
        else:
            check(sec, "supplier_id filter returns only that supplier", False, "no linked supplier in stats")

        for st in ("submitted", "approved"):
            r = inv.patch(f"/purchase-orders/{po_a['id']}/status", json={"status": st}, headers=csrf_headers(inv))
            if r.status_code != 200 or r.json().get("status") != st:
                check(sec, f"status flow -> {st}", False, f"{r.status_code} {r.text[:90]}")
                return
        check(sec, "status flow draft -> submitted -> approved", True)

        r = inv.post(f"/purchase-orders/{po_a['id']}/receive",
                     json={"notes": "smoke GRN: 2 cartons, sealed"}, headers=csrf_headers(inv))
        ok = check(sec, "receive full PO -> status received", r.status_code == 200 and r.json().get("status") == "received"
                   and r.json().get("received_at"), f"{r.status_code} {r.text[:90]}")

        receipts = r.json().get("receipts", []) if ok else []
        gr = receipts[0] if len(receipts) == 1 else None
        check(sec, "goods receipt note written with notes + both lines",
              gr is not None and gr["notes"] == "smoke GRN: 2 cartons, sealed"
              and {l["description"] for l in gr["lines"]} == {"Smoke stock line", "Smoke service line"}
              and gr["gr_number"].startswith("GRN-"),
              f"{gr['gr_number'] if gr else None} lines={len(gr['lines']) if gr else 0}")

        from app.models.account import Account
        from app.models.journal import JournalEntry, JournalLine as _JL
        # Match on BOTH the GRN number and this run's PO number: a stale
        # description-only match from a previous crashed run must not satisfy
        # the balance assertion for a fresh GRN.
        je_row = (db.query(JournalEntry)
                  .filter(JournalEntry.school_id == school_id,
                          JournalEntry.description.like(f"%{gr['gr_number']}%"),
                          JournalEntry.description.like(f"%for PO {po_a['po_number']}%"))
                  .first()) if gr else None
        if je_row:
            jl = db.query(_JL).filter(_JL.journal_entry_id == je_row.id).all()
            dr = sum(Decimal(str(x.debit or 0)) for x in jl)
            cr = sum(Decimal(str(x.credit or 0)) for x in jl)
            names = {a.name for a in db.query(Account).filter(
                Account.id.in_([x.account_id for x in jl])).all()}
            check(sec, "receipt JE posted balanced (Dr Inventory / Cr AP)",
                  dr == cr == Decimal("100.00") and names == {"Inventory", "Accounts Payable"},
                  f"{je_row.entry_number} dr={dr} cr={cr} accounts={sorted(names)}")
        else:
            check(sec, "receipt JE posted balanced (Dr Inventory / Cr AP)", False,
                  "no JE found for the smoke GRN")

        # ── JE approval queue: the receipt JE must surface and be approvable ──
        if gr and je_row:
            r = fin.get("/journal-entries/pending-approval")
            pend = r.json() if r.status_code == 200 else []
            check(sec, "receipt JE listed in pending-approval queue",
                  r.status_code == 200 and any(e["id"] == je_row.id for e in pend),
                  f"{r.status_code} pending={len(pend)}")

            r = fin.post(f"/journal-entries/{je_row.id}/approve", headers=csrf_headers(fin))
            check(sec, "finance approves the receipt JE",
                  r.status_code == 200 and f"{je_row.entry_number} approved" in r.json().get("message", ""),
                  f"{r.status_code} {r.text[:90]}")

            db.refresh(je_row)
            r = fin.get("/journal-entries/pending-approval")
            pend = r.json() if r.status_code == 200 else []
            check(sec, "approved JE leaves the pending queue",
                  r.status_code == 200 and not any(e["id"] == je_row.id for e in pend),
                  f"still_listed={any(e['id'] == je_row.id for e in pend)}")

            r = fin.post(f"/journal-entries/{je_row.id}/approve", headers=csrf_headers(fin))
            check(sec, "re-approving an approved JE rejected 400", r.status_code == 400,
                  f"{r.status_code} {r.text[:80]}")

        # duplicate receive must be refused
        r2 = inv.post(f"/purchase-orders/{po_a['id']}/receive", json={}, headers=csrf_headers(inv))
        check(sec, "duplicate receive rejected 400", r2.status_code == 400, f"{r2.status_code} {r2.text[:80]}")

        if ok:
            mv = db.query(StockMovement).filter(
                StockMovement.reference == po_a["po_number"], StockMovement.movement_type == "in"
            ).all()
            check(sec, "DB: stock movement written with PO reference", len(mv) == 1
                  and Decimal(str(mv[0].quantity)) == Decimal("6.00"),
                  f"movements={len(mv)}")
            db.refresh(item)
            new_qty = fx_qty + Decimal("6")
            expected_price = ((price0 * fx_qty + Decimal("10.00") * Decimal("6")) / new_qty).quantize(Decimal("0.01"))
            check(sec, "DB: stock quantity + weighted-average cost updated",
                  Decimal(str(item.quantity)) == new_qty and Decimal(str(item.unit_price)) == expected_price,
                  f"qty={item.quantity} (was {fx_qty}), price={item.unit_price} (expected {expected_price})")

            # ── AP aging: the fully-received PO is an open payable ──
            r = fin.get("/purchase-orders/ap-aging")
            aging = r.json() if r.status_code == 200 else {}
            row_1 = next((x for x in aging.get("rows", [])
                          if x["supplier"] == "Smoke Supplier"), None)
            check(sec, "AP aging: received PO value lands in current bucket",
                  r.status_code == 200 and row_1 is not None
                  and abs(row_1["total"] - 100.0) < 0.01
                  and abs(row_1["current"] - 100.0) < 0.01
                  and row_1["po_count"] >= 1,
                  f"{r.status_code} rows={len(aging.get('rows', []))} "
                  f"smoke={row_1 if row_1 else 'missing'}")

        # ── PO B: partial receive + over-receive guards ──
        r = inv.post("/purchase-orders", json={
            "supplier": "Smoke Supplier 2",
            "items": [{"item_id": item.id, "description": "Smoke partial line", "quantity": 5, "unit_cost": 8.00}],
        }, headers=csrf_headers(inv))
        if r.status_code != 200:
            check(sec, "create PO B", False, f"{r.status_code} {r.text[:90]}")
            return
        po_b = r.json()
        created_ids.append(po_b["id"]); po_numbers.append(po_b["po_number"])
        line_b = po_b["items"][0]["id"]

        r = inv.post(f"/purchase-orders/{po_b['id']}/receive", json={}, headers=csrf_headers(inv))
        check(sec, "receiving a draft PO refused 400", r.status_code == 400, f"{r.status_code} {r.text[:80]}")

        for st in ("submitted", "approved"):
            inv.patch(f"/purchase-orders/{po_b['id']}/status", json={"status": st}, headers=csrf_headers(inv))
        r = inv.post(f"/purchase-orders/{po_b['id']}/receive",
                     json={"lines": [{"line_id": line_b, "quantity": 2}]}, headers=csrf_headers(inv))
        body = r.json() if r.status_code == 200 else {}
        check(sec, "partial receive -> status partial, received_at null",
              r.status_code == 200 and body.get("status") == "partial" and not body.get("received_at")
              and Decimal(str(body["items"][0]["quantity_received"])) == Decimal("2"),
              f"{r.status_code} {body.get('status')}")

        r = inv.post(f"/purchase-orders/{po_b['id']}/receive",
                     json={"lines": [{"line_id": line_b, "quantity": 999}]}, headers=csrf_headers(inv))
        check(sec, "over-receive beyond outstanding refused 400", r.status_code == 400,
              f"{r.status_code} {r.text[:80]}")

        r = inv.post(f"/purchase-orders/{po_b['id']}/receive", json={}, headers=csrf_headers(inv))
        check(sec, "remaining quantity receive completes PO B",
              r.status_code == 200 and r.json().get("status") == "received",
              f"{r.status_code} {r.text[:80]}")

        # ── supplier payments: settle PO B's payable (received value 40.00) ──
        from app.models.journal import JournalEntry, JournalLine

        r = inv.post(f"/purchase-orders/{po_b['id']}/payments",
                     json={"amount": 30.00, "payment_method": "cash",
                           "payment_date": date.today().isoformat(),
                           "reference": "smoke partial settlement"},
                     headers=csrf_headers(inv))
        pay = r.json() if r.status_code in (200, 201) else {}
        check(sec, "supplier payment accepted -> number + JE id",
              r.status_code in (200, 201) and pay.get("payment_number", "").startswith("SP-")
              and bool(pay.get("journal_entry_id")),
              f"{r.status_code} {pay.get('payment_number')} je={bool(pay.get('journal_entry_id'))}")

        if pay.get("journal_entry_id"):
            je_pay = db.query(JournalEntry).filter(
                JournalEntry.id == pay["journal_entry_id"]).first()
            jl_pay = db.query(JournalLine).filter(
                JournalLine.journal_entry_id == pay["journal_entry_id"]).all() if je_pay else []
            dr = sum(Decimal(str(x.debit or 0)) for x in jl_pay)
            cr = sum(Decimal(str(x.credit or 0)) for x in jl_pay)
            names = {a.name for a in db.query(Account).filter(
                Account.id.in_([x.account_id for x in jl_pay])).all()} if jl_pay else set()
            check(sec, "payment JE balanced (Dr AP / Cr Cash on Hand)",
                  je_pay is not None and dr == cr == Decimal("30.00")
                  and names == {"Accounts Payable", "Cash on Hand"},
                  f"{je_pay.entry_number if je_pay else '-'} dr={dr} cr={cr} accounts={sorted(names)}")

        r = inv.get(f"/purchase-orders/{po_b['id']}/payments")
        plist = r.json() if r.status_code == 200 else []
        check(sec, "GET payments lists the settlement",
              r.status_code == 200 and len(plist) == 1
              and plist[0]["id"] == pay.get("id"),
              f"{r.status_code} rows={len(plist)}")

        r = inv.post(f"/purchase-orders/{po_b['id']}/payments",
                     json={"amount": 999.00, "payment_method": "cash",
                           "payment_date": date.today().isoformat()},
                     headers=csrf_headers(inv))
        check(sec, "over-payment beyond outstanding refused 400", r.status_code == 400,
              f"{r.status_code} {r.text[:80]}")

        r = fin.get("/purchase-orders/ap-aging")
        aging = r.json() if r.status_code == 200 else {}
        row_b = next((x for x in aging.get("rows", [])
                      if x["supplier"] == "Smoke Supplier 2"), None)
        check(sec, "AP aging nets payments (10.00 outstanding)",
              r.status_code == 200 and row_b is not None
              and abs(row_b["total"] - 10.0) < 0.01,
              f"rows={aging.get('rows', [])}")

        # settle the remaining 10.00 -> the PO drops off the aging report
        r = inv.post(f"/purchase-orders/{po_b['id']}/payments",
                     json={"amount": 10.00, "payment_method": "cash",
                           "payment_date": date.today().isoformat()},
                     headers=csrf_headers(inv))
        check(sec, "exact-balance settlement accepted",
              r.status_code in (200, 201), f"{r.status_code} {r.text[:80]}")
        r = fin.get("/purchase-orders/ap-aging")
        aging = r.json() if r.status_code == 200 else {}
        row_c = next((x for x in aging.get("rows", [])
                      if x["supplier"] == "Smoke Supplier 2"), None)
        check(sec, "fully-settled PO drops off aging",
              r.status_code == 200 and row_c is None,
              f"smoke_rows={[x for x in aging.get('rows', []) if x['supplier'].startswith('Smoke')]}")

        # ── supplier statement: linked supplier with one received PO + payment ──
        from app.models.inventory import Supplier as _Sup
        r = inv.post("/inventory/suppliers", json={"name": "Smoke Statement Supplier"},
                     headers=csrf_headers(inv))
        stmt_sup = r.json() if r.status_code in (200, 201) else {}
        if not stmt_sup.get("id"):
            check(sec, "create linked supplier for statement", False,
                  f"{r.status_code} {r.text[:80]}")
        else:
            created_supplier_id = stmt_sup["id"]
            r = inv.post("/purchase-orders", json={
                "supplier": "Smoke Statement Supplier", "supplier_id": created_supplier_id,
                "items": [{"item_id": item.id, "description": "Smoke statement line",
                           "quantity": 5, "unit_cost": 4.00}]},
                headers=csrf_headers(inv))
            po_s = r.json()
            created_ids.append(po_s["id"]); po_numbers.append(po_s["po_number"])
            for st in ("submitted", "approved"):
                inv.patch(f"/purchase-orders/{po_s['id']}/status", json={"status": st},
                          headers=csrf_headers(inv))
            r = inv.post(f"/purchase-orders/{po_s['id']}/receive", json={},
                         headers=csrf_headers(inv))
            ok_recv = r.status_code == 200
            r = inv.post(f"/purchase-orders/{po_s['id']}/payments",
                         json={"amount": 12.00, "payment_method": "cash",
                               "payment_date": date.today().isoformat()},
                         headers=csrf_headers(inv))
            check(sec, "statement fixture: receive + pay", ok_recv and r.status_code in (200, 201),
                  f"receive_ok={ok_recv} pay={r.status_code} {r.text[:60]}")

            r = fin.get(f"/suppliers/{created_supplier_id}/statement")
            stmt = r.json() if r.status_code == 200 else {}
            ev_types = [e["type"] for e in stmt.get("events", [])]
            check(sec, "supplier statement: events + totals + outstanding",
                  r.status_code == 200
                  and stmt.get("supplier", {}).get("name") == "Smoke Statement Supplier"
                  and ev_types.count("po") == 1 and ev_types.count("payment") == 1
                  and abs(stmt.get("total_received", 0) - 20.0) < 0.01
                  and abs(stmt.get("total_paid", 0) - 12.0) < 0.01
                  and abs(stmt.get("outstanding", 0) - 8.0) < 0.01,
                  f"{r.status_code} events={ev_types} out={stmt.get('outstanding')}")
            check(sec, "supplier statement: aging matches outstanding",
                  abs(stmt.get("aging", {}).get("current", 0) - 8.0) < 0.01
                  and stmt.get("aging", {}).get("d90_plus", 0) == 0,
                  f"aging={stmt.get('aging')}")

            # ── §10.23: Excel export of the statement ──
            r = fin.get(f"/suppliers/{created_supplier_id}/statement/export-excel")
            blob = r.content if r.status_code == 200 else b""
            check(sec, "statement Excel export downloads a workbook",
                  r.status_code == 200
                  and blob[:2] == b"PK"
                  and b"statement_" in r.headers.get("content-disposition", "").encode()
                  and len(blob) > 1000,
                  f"{r.status_code} bytes={len(blob)} cd={r.headers.get('content-disposition', '')[:60]}")

            # ── §10.25: cross-PO bulk payment (one payment, many allocations) ──
            r = inv.post("/purchase-orders", json={
                "supplier": "Smoke Statement Supplier", "supplier_id": created_supplier_id,
                "items": [{"item_id": item.id, "description": "Smoke statement line B",
                           "quantity": 4, "unit_cost": 5.00}]},
                headers=csrf_headers(inv))
            po_s2 = r.json()
            if r.status_code != 200 or not po_s2.get("id"):
                check(sec, "create second statement PO", False,
                      f"{r.status_code} {r.text[:80]}")
            else:
                created_ids.append(po_s2["id"]); po_numbers.append(po_s2["po_number"])
                for st in ("submitted", "approved"):
                    inv.patch(f"/purchase-orders/{po_s2['id']}/status", json={"status": st},
                              headers=csrf_headers(inv))
                r = inv.post(f"/purchase-orders/{po_s2['id']}/receive", json={},
                             headers=csrf_headers(inv))
                check(sec, "second statement PO received", r.status_code == 200,
                      f"{r.status_code} {r.text[:60]}")

                # statement now carries two open POs (8.00 + 20.00 = 28.00)
                r = fin.get(f"/suppliers/{created_supplier_id}/statement")
                stmt = r.json() if r.status_code == 200 else {}
                open_pos = stmt.get("open_pos", [])
                check(sec, "statement open_pos lists both outstanding POs",
                      r.status_code == 200 and len(open_pos) == 2
                      and abs(stmt.get("outstanding", 0) - 28.0) < 0.01,
                      f"{r.status_code} open={[(p['po_number'], p['outstanding']) for p in open_pos]}")

                # one payment settling both POs: 5.00 of po_s + 7.00 of po_s2
                r = inv.post(f"/suppliers/{created_supplier_id}/payments", json={
                    "allocations": [
                        {"purchase_order_id": po_s["id"], "amount": 5.00},
                        {"purchase_order_id": po_s2["id"], "amount": 7.00},
                    ],
                    "payment_method": "bank_transfer",
                    "payment_date": date.today().isoformat(),
                    "reference": "smoke bulk settlement"},
                    headers=csrf_headers(inv))
                bulk = r.json() if r.status_code in (200, 201) else {}
                check(sec, "bulk payment accepted -> number + 2 allocations + JE",
                      r.status_code in (200, 201)
                      and bulk.get("payment_number", "").startswith("SP-")
                      and len(bulk.get("allocations", [])) == 2
                      and abs(float(bulk.get("amount", 0)) - 12.0) < 0.01
                      and bool(bulk.get("journal_entry_id")),
                      f"{r.status_code} {bulk.get('payment_number')} allocs={len(bulk.get('allocations', []))}")

                # per-PO payment lists include the bulk payment on both POs
                r = inv.get(f"/purchase-orders/{po_s['id']}/payments")
                plist_s = r.json() if r.status_code == 200 else []
                r = inv.get(f"/purchase-orders/{po_s2['id']}/payments")
                plist_s2 = r.json() if r.status_code == 200 else []
                check(sec, "bulk payment appears in both POs' payment lists",
                      any(p["id"] == bulk.get("id") for p in plist_s)
                      and any(p["id"] == bulk.get("id") for p in plist_s2),
                      f"po_s={len(plist_s)} po_s2={len(plist_s2)}")

                # aging nets allocations: 20-(12+5)=3 + 20-7=13 -> 16.00
                r = fin.get("/purchase-orders/ap-aging")
                aging = r.json() if r.status_code == 200 else {}
                row_s = next((x for x in aging.get("rows", [])
                              if x["supplier"] == "Smoke Statement Supplier"), None)
                check(sec, "AP aging nets bulk allocations (16.00 outstanding)",
                      r.status_code == 200 and row_s is not None
                      and abs(row_s["total"] - 16.0) < 0.01,
                      f"row={row_s}")

                # statement shows the bulk payment once; totals include it
                r = fin.get(f"/suppliers/{created_supplier_id}/statement")
                stmt = r.json() if r.status_code == 200 else {}
                pay_events = [e for e in stmt.get("events", []) if e["type"] == "payment"]
                open_pos2 = sorted(stmt.get("open_pos", []), key=lambda x: x["po_number"])
                check(sec, "statement: bulk payment one event, open_pos shrinks",
                      r.status_code == 200 and len(pay_events) == 2
                      and abs(stmt.get("total_paid", 0) - 24.0) < 0.01
                      and abs(stmt.get("outstanding", 0) - 16.0) < 0.01
                      and len(open_pos2) == 2
                      and abs(open_pos2[0]["outstanding"] - 3.0) < 0.01
                      and abs(open_pos2[1]["outstanding"] - 13.0) < 0.01,
                      f"paid={stmt.get('total_paid')} out={stmt.get('outstanding')} "
                      f"events={len(pay_events)} open={[(p['po_number'], p['outstanding']) for p in open_pos2]}")

                # guards: over-allocation, foreign PO, duplicate, unknown PO
                r = inv.post(f"/suppliers/{created_supplier_id}/payments", json={
                    "allocations": [{"purchase_order_id": po_s["id"], "amount": 999.00}],
                    "payment_method": "cash", "payment_date": date.today().isoformat()},
                    headers=csrf_headers(inv))
                check(sec, "over-allocation beyond PO outstanding refused 400",
                      r.status_code == 400, f"{r.status_code} {r.text[:70]}")
                r = inv.post(f"/suppliers/{created_supplier_id}/payments", json={
                    "allocations": [{"purchase_order_id": po_b["id"], "amount": 1.00}],
                    "payment_method": "cash", "payment_date": date.today().isoformat()},
                    headers=csrf_headers(inv))
                check(sec, "allocating a PO of another supplier refused 400",
                      r.status_code == 400, f"{r.status_code} {r.text[:70]}")
                r = inv.post(f"/suppliers/{created_supplier_id}/payments", json={
                    "allocations": [
                        {"purchase_order_id": po_s["id"], "amount": 1.00},
                        {"purchase_order_id": po_s["id"], "amount": 1.00},
                    ],
                    "payment_method": "cash", "payment_date": date.today().isoformat()},
                    headers=csrf_headers(inv))
                check(sec, "duplicate PO in allocations refused 400",
                      r.status_code == 400, f"{r.status_code} {r.text[:70]}")
                r = inv.post(f"/suppliers/{created_supplier_id}/payments", json={
                    "allocations": [{"purchase_order_id": "00000000-0000-0000-0000-000000000000",
                                     "amount": 1.00}],
                    "payment_method": "cash", "payment_date": date.today().isoformat()},
                    headers=csrf_headers(inv))
                check(sec, "allocation with unknown PO refused 404",
                      r.status_code == 404, f"{r.status_code} {r.text[:70]}")

                # ── §10.26: procurement dashboard aggregates the pipeline ──
                r = fin.get("/purchase-orders/dashboard")
                dash = r.json() if r.status_code == 200 else {}
                unpaid_smoke = {u["po_number"]: u for u in dash.get("unpaid_pos", [])
                                if u["po_number"] in (po_s["po_number"], po_s2["po_number"])}
                check(sec, "dashboard: shape + both statement POs listed unpaid",
                      r.status_code == 200
                      and {"open_pos", "received_pos", "on_order_value", "received_value",
                           "total_outstanding", "unpaid_pos", "as_of"} <= set(dash)
                      and set(unpaid_smoke) == {po_s["po_number"], po_s2["po_number"]},
                      f"{r.status_code} keys={sorted(dash)} unpaid={list(unpaid_smoke)}")
                check(sec, "dashboard: per-PO outstanding matches allocations",
                      abs(unpaid_smoke.get(po_s["po_number"], {}).get("outstanding", 0) - 3.0) < 0.01
                      and abs(unpaid_smoke.get(po_s2["po_number"], {}).get("outstanding", 0) - 13.0) < 0.01,
                      f"unpaid={unpaid_smoke}")
                check(sec, "dashboard: totals consistent + days int",
                      dash.get("received_pos", 0) >= 2
                      and abs(sum(u["outstanding"] for u in dash.get("unpaid_pos", []))
                              - dash.get("total_outstanding", -1)) < 0.01
                      and all(isinstance(u.get("days_outstanding"), int)
                              and u["days_outstanding"] >= 0
                              for u in dash.get("unpaid_pos", [])),
                      f"open={dash.get('open_pos')} recv={dash.get('received_pos')} "
                      f"total={dash.get('total_outstanding')}")
                check(sec, "dashboard: pipeline values sane",
                      isinstance(dash.get("on_order_value"), (int, float))
                      and dash["on_order_value"] >= 0
                      and dash["received_value"] >= dash["total_outstanding"] > 0,
                      f"on_order={dash.get('on_order_value')} received={dash.get('received_value')} "
                      f"total={dash.get('total_outstanding')}")
                r = inv.get("/purchase-orders/dashboard")
                check(sec, "dashboard visible to inventory role",
                      r.status_code == 200, f"{r.status_code} {r.text[:60]}")

                # ── §10.27: void the bulk payment — allocations unwound ──
                r = inv.post(f"/suppliers/{created_supplier_id}/payments/{bulk['id']}/void",
                             json={"reason": "smoke void journey"},
                             headers=csrf_headers(inv))
                voided = r.json() if r.status_code == 200 else {}
                check(sec, "void accepted -> reversal JE + unwound allocations echoed",
                      r.status_code == 200
                      and voided.get("reversal_journal_entry", {}).get("entry_number", "").startswith("JE-")
                      and len(voided.get("unwound_allocations", [])) == 2
                      and bool(voided.get("voided_at")),
                      f"{r.status_code} {str(voided)[:110]}")

                rev_id = voided.get("reversal_journal_entry", {}).get("id")
                if rev_id:
                    je_rev = db.query(JournalEntry).filter(JournalEntry.id == rev_id).first()
                    jl_rev = db.query(JournalLine).filter(
                        JournalLine.journal_entry_id == rev_id).all() if je_rev else []
                    dr = sum(Decimal(str(x.debit or 0)) for x in jl_rev)
                    cr = sum(Decimal(str(x.credit or 0)) for x in jl_rev)
                    names = {a.name for a in db.query(Account).filter(
                        Account.id.in_([x.account_id for x in jl_rev])).all()} if jl_rev else set()
                    je_orig = db.query(JournalEntry).filter(
                        JournalEntry.id == bulk.get("journal_entry_id")).first()
                    check(sec, "reversal JE balanced (Dr Cash / Cr AP), original flagged",
                          je_rev is not None and dr == cr == Decimal("12.00")
                          and names == {"Accounts Payable", "Cash on Hand"}
                          and je_orig is not None and bool(je_orig.is_reversed)
                          and je_orig.reversed_entry_id == rev_id,
                          f"dr={dr} cr={cr} accounts={sorted(names)} "
                          f"orig_reversed={bool(je_orig and je_orig.is_reversed)}")
                else:
                    check(sec, "reversal JE balanced (Dr Cash / Cr AP), original flagged",
                          False, "no reversal JE id in response")

                from app.models.audit_log import AuditLog as _AL
                # include_deleted: the global soft-delete filter would hide
                # the voided row entirely.
                vp = (db.query(SupplierPayment)
                      .filter(SupplierPayment.id == bulk["id"])
                      .execution_options(include_deleted=True).first())
                audit_ct = db.query(_AL).filter(
                    _AL.action == "SUPPLIER_PAYMENT_REVERSED",
                    _AL.record_id == bulk["id"]).count()
                check(sec, "DB: payment soft-deleted + SUPPLIER_PAYMENT_REVERSED audit",
                      vp is not None and vp.deleted_at is not None and audit_ct == 1,
                      f"deleted_at={bool(vp and vp.deleted_at)} audit={audit_ct}")

                r = inv.get(f"/purchase-orders/{po_s['id']}/payments")
                plist_v1 = r.json() if r.status_code == 200 else []
                r = inv.get(f"/purchase-orders/{po_s2['id']}/payments")
                plist_v2 = r.json() if r.status_code == 200 else []
                check(sec, "voided payment gone from both POs' payment lists",
                      not any(p["id"] == bulk["id"] for p in plist_v1)
                      and not any(p["id"] == bulk["id"] for p in plist_v2),
                      f"po_s={len(plist_v1)} po_s2={len(plist_v2)}")

                r = fin.get("/purchase-orders/ap-aging")
                aging = r.json() if r.status_code == 200 else {}
                row_v = next((x for x in aging.get("rows", [])
                              if x["supplier"] == "Smoke Statement Supplier"), None)
                check(sec, "AP aging restored after void (28.00 outstanding)",
                      r.status_code == 200 and row_v is not None
                      and abs(row_v["total"] - 28.0) < 0.01, f"row={row_v}")

                r = fin.get(f"/suppliers/{created_supplier_id}/statement")
                stmt = r.json() if r.status_code == 200 else {}
                pay_events_v = [e for e in stmt.get("events", []) if e["type"] == "payment"]
                open_pos_v = sorted(stmt.get("open_pos", []), key=lambda x: x["po_number"])
                check(sec, "statement after void: single settlement event, balances restored",
                      r.status_code == 200 and len(pay_events_v) == 1
                      and abs(stmt.get("total_paid", 0) - 12.0) < 0.01
                      and abs(stmt.get("outstanding", 0) - 28.0) < 0.01
                      and len(open_pos_v) == 2
                      and abs(open_pos_v[0]["outstanding"] - 8.0) < 0.01
                      and abs(open_pos_v[1]["outstanding"] - 20.0) < 0.01,
                      f"events={len(pay_events_v)} paid={stmt.get('total_paid')} "
                      f"out={stmt.get('outstanding')} "
                      f"open={[(p['po_number'], p['outstanding']) for p in open_pos_v]}")

                r = inv.post(f"/suppliers/{created_supplier_id}/payments/{bulk['id']}/void",
                             json={"reason": "double void attempt"},
                             headers=csrf_headers(inv))
                check(sec, "double void refused 400", r.status_code == 400,
                      f"{r.status_code} {r.text[:60]}")
                r = inv.post(f"/suppliers/00000000-0000-0000-0000-000000000000/payments/{bulk['id']}/void",
                             json={"reason": "wrong supplier path"},
                             headers=csrf_headers(inv))
                check(sec, "void under wrong supplier path refused 404",
                      r.status_code == 404, f"{r.status_code} {r.text[:60]}")

            # remove the supplier row after the PO cleanup below
            stmt_cleanup = {"supplier_id": created_supplier_id}
    finally:
        # ── cleanup: restore stock, delete movements/lines/POs, rewind sequence ──
        try:
            # Supplier payments reference their PO and JE — remove them (and
            # their JEs, which also carry the PO number in the description)
            # before POs. Bulk payments carry no direct PO reference: find
            # them via allocation rows, and delete allocations first (FK).
            from app.models.procurement import (
                SupplierPayment as _SP, SupplierPaymentAllocation as _SPA)
            _or = __import__("sqlalchemy").or_
            alloc_pay_ids = ([r[0] for r in db.query(_SPA.supplier_payment_id).filter(
                _SPA.purchase_order_id.in_(created_ids)).all()] if created_ids else [])
            sp_rows = db.query(_SP).filter(
                _or(_SP.purchase_order_id.in_(created_ids),
                    _SP.id.in_(alloc_pay_ids))).execution_options(
                include_deleted=True).all() if created_ids else []
            sp_je_ids = [p.journal_entry_id for p in sp_rows if p.journal_entry_id]
            db.query(_SPA).filter(_SPA.purchase_order_id.in_(created_ids)).delete(synchronize_session=False) if created_ids else None
            # include_deleted on the payment deletes: voided (soft-deleted)
            # payments must not survive the cleanup.
            db.query(_SP).filter(_SP.purchase_order_id.in_(created_ids)).execution_options(
                include_deleted=True).delete(synchronize_session=False) if created_ids else None
            db.query(_SP).filter(_SP.id.in_(alloc_pay_ids)).execution_options(
                include_deleted=True).delete(synchronize_session=False) if alloc_pay_ids else None
            db.query(StockMovement).filter(StockMovement.reference.in_(po_numbers)).delete(synchronize_session=False)
            # FK order: GRN lines -> GRNs -> PO lines -> POs.
            gr_ids = [g[0] for g in db.query(GoodsReceipt.id).filter(
                GoodsReceipt.school_id == school_id,
                GoodsReceipt.purchase_order_id.in_(created_ids)).all()] if created_ids else []
            if gr_ids:
                db.query(GoodsReceiptLine).filter(
                    GoodsReceiptLine.goods_receipt_id.in_(gr_ids)).delete(synchronize_session=False)
                db.query(GoodsReceipt).filter(GoodsReceipt.id.in_(gr_ids)).delete(synchronize_session=False)
            # Receipt + supplier-payment JEs are description-linked (payments
            # also carry journal_entry_id) — remove the smoke ones by PO
            # number so the ledger keeps no residue; lines first (no cascade).
            if po_numbers:
                from app.models.journal import JournalEntry, JournalLine as _JL
                je_rows = (db.query(JournalEntry)
                           .filter(JournalEntry.school_id == school_id,
                                   __import__("sqlalchemy").or_(*[
                                       JournalEntry.description.like(f"%{pn}%")
                                       for pn in po_numbers]))
                           .all())
                je_ids = [j.id for j in je_rows] + [i for i in sp_je_ids if i]
                if je_ids:
                    db.query(_JL).filter(
                        _JL.journal_entry_id.in_(je_ids)).delete(synchronize_session=False)
                    db.query(JournalEntry).filter(
                        JournalEntry.id.in_(je_ids)).delete(synchronize_session=False)
            db.query(PurchaseOrderItem).filter(PurchaseOrderItem.purchase_order_id.in_(created_ids)).delete(synchronize_session=False)
            db.query(PurchaseOrder).filter(PurchaseOrder.id.in_(created_ids)).delete(synchronize_session=False)
            db.refresh(item)
            item.quantity = item_qty0
            item.unit_price = item_price0_keep
            item.min_quantity = item_min0
            seq = db.query(NumberSequence).filter(
                NumberSequence.prefix == "PO", NumberSequence.school_id == school_id,
                NumberSequence.year == year).first()
            if seq:
                # Rewind the counter to the highest surviving PO number so the
                # smoke suite is re-runnable without colliding with demo data.
                remaining = (db.query(PurchaseOrder.po_number)
                             .filter(PurchaseOrder.school_id == school_id).all())
                nums = [int(n[0].rsplit("-", 1)[-1]) for n in remaining
                        if n[0] and n[0].startswith("PO-")]
                seq.last_number = max(nums) if nums else 0
            grn_seq = db.query(NumberSequence).filter(
                NumberSequence.prefix == "GRN", NumberSequence.school_id == school_id,
                NumberSequence.year == year).first()
            if grn_seq:
                gr_remaining = (db.query(GoodsReceipt.gr_number)
                                .filter(GoodsReceipt.school_id == school_id).all())
                gr_nums = [int(n[0].rsplit("-", 1)[-1]) for n in gr_remaining
                           if n[0] and n[0].startswith("GRN-")]
                grn_seq.last_number = max(gr_nums) if gr_nums else 0
            sp_seq = db.query(NumberSequence).filter(
                NumberSequence.prefix == "SP", NumberSequence.school_id == school_id,
                NumberSequence.year == year).first()
            if sp_seq:
                sp_remaining = (db.query(SupplierPayment.payment_number)
                                .filter(SupplierPayment.school_id == school_id)
                                .execution_options(include_deleted=True).all())
                sp_nums = [int(n[0].rsplit("-", 1)[-1]) for n in sp_remaining
                           if n[0] and n[0].startswith("SP-")]
                sp_seq.last_number = max(sp_nums) if sp_nums else 0
            db.commit()
        except Exception as e:  # noqa: BLE001
            db.rollback()
            print(f"  S11 cleanup error: {e}")
        finally:
            # The statement supplier row has PO FKs — delete only after the
            # PO cleanup inside the try block has run.
            if stmt_cleanup.get("supplier_id"):
                try:
                    db.rollback()
                    from app.models.inventory import Supplier as _Sup
                    db.query(_Sup).filter(
                        _Sup.id == stmt_cleanup["supplier_id"]).delete(synchronize_session=False)
                    db.commit()
                except Exception as e:  # noqa: BLE001
                    db.rollback()
                    print(f"  S11 supplier cleanup error: {e}")
            if fin is not None:
                fin.close()
            inv.close()

    # ── main ─────────────────────────────────────────────────────────────────────

def journey_tenant_isolation(db) -> None:
    """S12: cross-school access to procurement + finance data must fail closed.

    Provisions a synthetic "Smoke Tenant B" school with its own inventory
    clerk + finance user, then verifies that school A's POs, GRNs and journal
    entries are invisible to school B's users — via direct id access, list
    endpoints, stats, reorder suggestions and the approval queue — and that
    mutations on foreign resources are refused.
    """
    from datetime import UTC, datetime
    from decimal import Decimal
    import uuid as _uuid

    from app.core.security import get_password_hash
    from app.models.account import Account
    from app.models.academic_year import AcademicYear
    from app.models.audit_log import AuditLog
    from app.models.cafeteria import CafeteriaOrder, CafeteriaOrderItem, CafeteriaProduct
    from app.models.inventory import InventoryItem, StockMovement, Supplier
    from app.models.invoice import Invoice
    from app.models.journal import JournalEntry, JournalLine
    from app.models.library import Book, BookBorrowing
    from app.models.library_fine import LibraryFine
    from app.models.number_sequence import NumberSequence
    from app.models.payment import Payment
    from app.models.procurement import (
        GoodsReceipt, GoodsReceiptLine, PurchaseOrder, PurchaseOrderItem,
        SupplierPayment,
    )
    from app.models.role import Role
    from app.models.school import School
    from app.models.student import Student
    from app.models.user import User
    from app.models.wallet import Wallet, WalletTransaction

    sec = "S12 tenant isolation"
    school_a = _smoke_state["school_id"]
    year = __import__("datetime").datetime.now(__import__("datetime").UTC).year

    # Self-heal residue from a previously crashed S12 run (same keys as
    # cleanup(); marker strings keep the sweep probe-specific).
    stale_users = [u[0] for u in db.query(User.id).filter(User.employee_id.like("SMOKE-TB-%")).all()]
    if stale_users:
        print(f"  pre-scrub: removing residue from a crashed S12 run ({len(stale_users)} users)")
        stale_je_ids = [j[0] for j in db.query(JournalEntry.id).filter(
            JournalEntry.created_by.in_(stale_users)).all()]
        # Wallet transactions can reference the stale JEs (journal_entry_id),
        # so they must go before the journal rows (FK order).
        db.query(WalletTransaction).filter(
            WalletTransaction.journal_entry_id.in_(stale_je_ids)).delete(synchronize_session=False)
        db.query(JournalLine).filter(JournalLine.journal_entry_id.in_(stale_je_ids)).delete(synchronize_session=False)
        db.query(JournalEntry).filter(JournalEntry.id.in_(stale_je_ids)).delete(synchronize_session=False)
        stale_grn_ids = [g[0] for g in db.query(GoodsReceipt.id).filter(
            GoodsReceipt.notes == "isolation probe").all()]
        db.query(GoodsReceiptLine).filter(GoodsReceiptLine.goods_receipt_id.in_(stale_grn_ids)).delete(synchronize_session=False)
        db.query(GoodsReceipt).filter(GoodsReceipt.id.in_(stale_grn_ids)).delete(synchronize_session=False)
        stale_po_ids = [p[0] for p in db.query(PurchaseOrder.id).filter(
            PurchaseOrder.supplier == "Smoke Tenant A Supplier").all()]
        db.query(PurchaseOrderItem).filter(PurchaseOrderItem.purchase_order_id.in_(stale_po_ids)).delete(synchronize_session=False)
        db.query(PurchaseOrder).filter(PurchaseOrder.id.in_(stale_po_ids)).delete(synchronize_session=False)
        db.query(InventoryItem).filter(InventoryItem.sku == "SMOKE-TB-1").delete(synchronize_session=False)
        # §10.19 residue: probe invoices keyed on their INV-SMOKE-ISO- prefix.
        db.query(Invoice).filter(Invoice.invoice_number.like("INV-SMOKE-ISO-%")).delete(synchronize_session=False)
        # §10.19 residue: library probe rows (borrowings keyed by their probe
        # book), fines, cafeteria probe order/product, and the whole B-tenant
        # graph — everything must go BEFORE the school/user rows it
        # references (FK order).
        probe_book_ids = [b0.id for b0 in db.query(Book).filter(
            Book.title == "Smoke Isolation Probe Book").all()]
        # Fines are keyed by book_title (the borrowing FK is nullable), so a
        # crashed run can leave fines whose borrowing row is already gone.
        db.query(LibraryFine).filter(
            LibraryFine.book_title == "Smoke Isolation Probe Book").delete(synchronize_session=False)
        if probe_book_ids:
            probe_br_ids = [br.id for br in db.query(BookBorrowing).filter(
                BookBorrowing.book_id.in_(probe_book_ids)).all()]
            if probe_br_ids:
                db.query(BookBorrowing).filter(BookBorrowing.id.in_(probe_br_ids)).delete(synchronize_session=False)
            db.query(Book).filter(Book.id.in_(probe_book_ids)).delete(synchronize_session=False)
        stale_prod_ids = [p0.id for p0 in db.query(CafeteriaProduct.id).filter(
            CafeteriaProduct.name.like("Smoke Isolation Probe Product %")).all()]
        if stale_prod_ids:
            stale_order_ids = [o.id for o in db.query(CafeteriaOrder.id)
                               .join(CafeteriaOrderItem, CafeteriaOrderItem.order_id == CafeteriaOrder.id)
                               .filter(CafeteriaOrderItem.product_id.in_(stale_prod_ids)).all()]
            if stale_order_ids:
                db.query(CafeteriaOrderItem).filter(
                    CafeteriaOrderItem.order_id.in_(stale_order_ids)).delete(synchronize_session=False)
                db.query(CafeteriaOrder).filter(
                    CafeteriaOrder.id.in_(stale_order_ids)).delete(synchronize_session=False)
            db.query(CafeteriaProduct).filter(
                CafeteriaProduct.id.in_(stale_prod_ids)).delete(synchronize_session=False)
        stale_school_ids = [s[0] for s in db.query(School.id).filter(School.code.like("SMOKE-TB-%")).all()]
        if stale_school_ids:
            b_order_ids = [o.id for o in db.query(CafeteriaOrder.id)
                           .filter(CafeteriaOrder.school_id.in_(stale_school_ids)).all()]
            if b_order_ids:
                db.query(CafeteriaOrderItem).filter(
                    CafeteriaOrderItem.order_id.in_(b_order_ids)).delete(synchronize_session=False)
                db.query(CafeteriaOrder).filter(
                    CafeteriaOrder.id.in_(b_order_ids)).delete(synchronize_session=False)
            db.query(Invoice).filter(Invoice.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            db.query(WalletTransaction).filter(
                WalletTransaction.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            db.query(WalletTransaction).filter(
                WalletTransaction.journal_entry_id.in_(stale_je_ids)).delete(synchronize_session=False)
            db.query(Wallet).filter(Wallet.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            db.query(Student).filter(Student.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            db.query(Book).filter(Book.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            db.query(CafeteriaProduct).filter(
                CafeteriaProduct.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            db.query(AcademicYear).filter(
                AcademicYear.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            # Sequence rows (JE counter created by the wallet top-up) and audit
            # rows also reference the school — clear before the school delete.
            db.query(NumberSequence).filter(
                NumberSequence.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
            db.query(AuditLog).filter(
                AuditLog.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
        db.query(Account).filter(Account.school_id.in_(stale_school_ids)).delete(synchronize_session=False)
        db.query(User).filter(User.id.in_(stale_users)).delete(synchronize_session=False)
        db.query(School).filter(School.id.in_(stale_school_ids)).delete(synchronize_session=False)
        # Rewind school A's PO/GRN counters so a crashed run leaves no drift
        # (same invariant as the S11 cleanup).
        _year = __import__("datetime").datetime.now(__import__("datetime").UTC).year
        for _prefix, _model, _col in (("PO", PurchaseOrder, PurchaseOrder.po_number),
                                      ("GRN", GoodsReceipt, GoodsReceipt.gr_number)):
            seq_row = db.query(NumberSequence).filter(
                NumberSequence.school_id == school_a, NumberSequence.prefix == _prefix,
                NumberSequence.year == _year).first()
            if seq_row:
                nums = [int(n[0].rsplit("-", 1)[-1]) for n in
                        db.query(_col).filter(_model.school_id == school_a).all()
                        if n[0] and n[0].startswith(f"{_prefix}-")]
                seq_row.last_number = max(nums) if nums else 0
        db.commit()

    # ── school B: synthetic tenant with one clerk + one finance user ──
    code_b = f"SMOKE-TB-{_uuid.uuid4().hex[:6]}"
    school_b = School(name="Smoke Tenant B Academy", code=code_b, is_active=True)
    db.add(school_b)
    db.flush()
    pw_hash = get_password_hash(PASSWORD)
    clerk = User(id=str(_uuid.uuid4()), email=f"smoke.tb.clerk.{code_b[-6:]}@zenova.app",
                 employee_id=f"SMOKE-TB-CL-{code_b[-6:]}", hashed_password=pw_hash,
                 full_name="Smoke TB Clerk", role_id=db.query(Role).filter(Role.name == "INVENTORY").first().id,
                 school_id=school_b.id, is_active=True, mfa_enabled=False, must_change_password=False)
    fin_b = User(id=str(_uuid.uuid4()), email=f"smoke.tb.fin.{code_b[-6:]}@zenova.app",
                 employee_id=f"SMOKE-TB-FIN-{code_b[-6:]}", hashed_password=pw_hash,
                 full_name="Smoke TB Finance", role_id=db.query(Role).filter(Role.name == "FINANCE").first().id,
                 school_id=school_b.id, is_active=True, mfa_enabled=False, must_change_password=False)
    # ADMIN covers the §10.19 domains the clerk cannot reach: library and
    # cafeteria endpoints demand LIBRARY_MANAGE / CAFETERIA_POS, and the
    # audit-privacy probe needs AUDIT_VIEW (INVENTORY holds none of these).
    b_admin = User(id=str(_uuid.uuid4()), email=f"smoke.tb.admin.{code_b[-6:]}@zenova.app",
                   employee_id=f"SMOKE-TB-ADM-{code_b[-6:]}", hashed_password=pw_hash,
                   full_name="Smoke TB Admin", role_id=db.query(Role).filter(Role.name == "ADMIN").first().id,
                   school_id=school_b.id, is_active=True, mfa_enabled=False, must_change_password=False)
    db.add_all([clerk, fin_b, b_admin])
    db.flush()
    # Low stock (1 <= min 2) on purpose: B must see their OWN widget in reorder
    # suggestions (positive control) and nothing belonging to school A.
    b_item = InventoryItem(sku="SMOKE-TB-1", name="Tenant B Widget", quantity=Decimal("1"),
                           min_quantity=Decimal("2"), unit_price=Decimal("9.00"), school_id=school_b.id)
    db.add(b_item)
    db.flush()

    # ── school A fixture: PO + GRN + balanced JE, owned by school A ──
    po_seq = db.query(NumberSequence).filter(NumberSequence.school_id == school_a,
                                             NumberSequence.prefix == "PO", NumberSequence.year == year).first()
    je_seq = db.query(NumberSequence).filter(NumberSequence.school_id == school_a,
                                             NumberSequence.prefix == "JE", NumberSequence.year == year).first()
    po_a = PurchaseOrder(po_number=f"PO-{year}-{(po_seq.last_number + 1):05d}", supplier="Smoke Tenant A Supplier",
                         total_amount=Decimal("60.00"), status="received",
                         received_at=datetime.now(UTC), school_id=school_a,
                         created_by=_smoke_state["finance_id"])
    db.add(po_a)
    db.flush()
    po_line = PurchaseOrderItem(purchase_order_id=po_a.id, description="Isolation probe line",
                                quantity=Decimal("6"), unit_cost=Decimal("10.00"),
                                quantity_received=Decimal("6"), school_id=school_a)
    db.add(po_line)
    gr_seq = db.query(NumberSequence).filter(NumberSequence.school_id == school_a,
                                             NumberSequence.prefix == "GRN", NumberSequence.year == year).first()
    gr_a = GoodsReceipt(gr_number=f"GRN-{year}-{(gr_seq.last_number + 1):05d}", purchase_order_id=po_a.id,
                        school_id=school_a, received_by=_smoke_state["finance_id"],
                        notes="isolation probe", status="received")
    db.add(gr_a)
    db.flush()
    db.add(GoodsReceiptLine(goods_receipt_id=gr_a.id, purchase_order_item_id=po_line.id,
                            description="Isolation probe line", quantity=Decimal("6"),
                            unit_cost=Decimal("10.00"), school_id=school_a))
    acct = db.query(Account).filter(Account.school_id == school_a, Account.name == "Inventory").first()
    created_accounts: list[str] = []
    if not acct:
        acct = Account(account_number="1300", name="Inventory", account_type="asset",
                       normal_side="debit", school_id=school_a, is_active=True)
        db.add(acct)
        db.flush()
        created_accounts.append(acct.id)
    je_a = JournalEntry(entry_number=f"JE-{year}-{(je_seq.last_number + 1):05d}",
                        entry_date=datetime.now(UTC).date(),
                        description=f"Goods receipt {gr_a.gr_number} for PO {po_a.po_number}: isolation probe",
                        school_id=school_a, created_by=_smoke_state["finance_id"])
    db.add(je_a)
    db.flush()
    db.add_all([
        JournalLine(journal_entry_id=je_a.id, account_id=acct.id, debit=Decimal("60.00"),
                    credit=Decimal("0"), school_id=school_a),
        JournalLine(journal_entry_id=je_a.id, account_id=acct.id, debit=Decimal("0"),
                    credit=Decimal("60.00"), school_id=school_a),
    ])
    # Positive control for the approval-queue check: B's own pending JE.
    b_acct = Account(account_number="1300", name="Inventory", account_type="asset",
                     normal_side="debit", school_id=school_b.id, is_active=True)
    db.add(b_acct)
    db.flush()
    je_b = JournalEntry(entry_number=f"JE-{year}-B00001", entry_date=datetime.now(UTC).date(),
                        description="Tenant B own pending entry (isolation positive control)",
                        school_id=school_b.id, created_by=fin_b.id)
    db.add(je_b)
    db.flush()
    db.add(JournalLine(journal_entry_id=je_b.id, account_id=b_acct.id, debit=Decimal("9.00"),
                       credit=Decimal("0"), school_id=school_b.id))
    db.commit()
    # ── §10.19 fixtures: finance/library/cafeteria domains for the isolation audit ──
    # (models imported at the top of the function — re-importing here would
    # rebind them mid-function and break the pre-scrub references)

    today = datetime.now(UTC).date()
    today_s = today.isoformat()
    # School B needs a full local graph: a student to own the wallet/invoice,
    # an academic year so the invoice FK resolves, a book, and a product.
    b_student = Student(student_id=f"SMOKE-TB-ST-{code_b[-6:]}", first_name="Smoke", last_name="TenantB",
                        gender="f", date_of_birth=today, admission_date=today,
                        status="active", school_id=school_b.id)
    b_year = AcademicYear(name="2025/2026 SMOKE-TB", start_date=today, end_date=today,
                          is_current=False, school_id=school_b.id)
    b_book = Book(title="Smoke TB isolation book", total_quantity=3, available_quantity=3,
                  school_id=school_b.id)
    b_product = CafeteriaProduct(name="Smoke TB Isolation Snack", price=Decimal("5.00"), stock=10,
                                 school_id=school_b.id)
    db.add_all([b_student, b_year, b_book, b_product])
    db.flush()
    b_wallet = Wallet(school_id=school_b.id, student_id=b_student.id, balance=Decimal("50.00"))
    db.add(b_wallet)
    db.flush()
    b_invoice = Invoice(
        invoice_number=f"INV-SMOKE-TB-{code_b[-6:]}", student_id=b_student.id,
        academic_year_id=b_year.id, issue_date=today, due_date=today + timedelta(days=30),
        total_amount=Decimal("100.00"), paid_amount=Decimal("0.00"), status="draft",
        school_id=school_b.id, created_by=fin_b.id)
    db.add(b_invoice)
    db.flush()

    # School A probe invoice (same keys as cleanup/pre-scrub): deliberately
    # credited beyond its total so the foreign-payment probe can never hit the
    # "exceeds invoice balance" guard before the school-scoping check.
    a_inv_seq = (db.query(Invoice)
                 .filter(Invoice.school_id == school_a, Invoice.invoice_number.like("INV-SMOKE-ISO-%"))
                 .count())
    a_invoice = Invoice(invoice_number=f"INV-SMOKE-ISO-{a_inv_seq + 1:04d}",
                        student_id=_smoke_state["child_id"], academic_year_id=_smoke_state["academic_year_id"],
                        issue_date=today, due_date=today + timedelta(days=30),
                        total_amount=Decimal("100.00"), paid_amount=Decimal("0.00"), status="draft",
                        school_id=school_a, created_by=_smoke_state["finance_id"])
    db.add(a_invoice)
    db.commit()
    fixture_ids = {"po": po_a.id, "grn": gr_a.id, "je": je_a.id, "je_b": je_b.id,
                   "item": b_item.id, "users": [clerk.id, fin_b.id, b_admin.id],
                   "school": school_b.id,
                   "accounts": created_accounts + [b_acct.id]}
    fixture_ids.update({
        "invoice": b_invoice.id, "student": b_student.id, "wallet": b_wallet.id,
        "book": b_book.id, "product": b_product.id, "year": b_year.id,
        "a_invoice": a_invoice.id,
    })

    def cleanup():
        # Bulk deletes run in one transaction; a mid-way FK violation aborts
        # it, so roll back any dead transaction before starting.
        db.rollback()
        try:
            _cleanup_all()
        except Exception as e:  # noqa: BLE001
            db.rollback()
            print(f"  S12 cleanup error: {e}")

    def _cleanup_all():
        # School B's journal graph: every JE owned by the synthetic tenant
        # (je_b positive control + any JE created during probes, e.g. the
        # wallet top-up). Wallet transactions reference these JEs, so they go
        # first (FK order).
        b_je_ids = [j.id for j in db.query(JournalEntry.id)
                    .filter(JournalEntry.school_id == school_b.id).all()]
        db.query(WalletTransaction).filter(
            WalletTransaction.journal_entry_id.in_(b_je_ids)).delete(synchronize_session=False)
        db.query(WalletTransaction).filter(
            WalletTransaction.wallet_id == fixture_ids["wallet"]).delete(synchronize_session=False)
        je_targets = set(b_je_ids) | {fixture_ids["je"]}
        db.query(JournalLine).filter(JournalLine.journal_entry_id.in_(je_targets)).delete(synchronize_session=False)
        db.query(JournalEntry).filter(JournalEntry.id.in_(je_targets)).delete(synchronize_session=False)
        db.query(GoodsReceiptLine).filter(GoodsReceiptLine.goods_receipt_id == fixture_ids["grn"]).delete(synchronize_session=False)
        db.query(GoodsReceipt).filter(GoodsReceipt.id == fixture_ids["grn"]).delete(synchronize_session=False)
        db.query(PurchaseOrderItem).filter(PurchaseOrderItem.purchase_order_id == fixture_ids["po"]).delete(synchronize_session=False)
        db.query(PurchaseOrder).filter(PurchaseOrder.id == fixture_ids["po"]).delete(synchronize_session=False)
        db.query(InventoryItem).filter(InventoryItem.id == fixture_ids["item"]).delete(synchronize_session=False)
        # §10.19 fixtures: wallet transactions -> wallet -> student ->
        # invoice -> year -> book / product, then the school A probe invoice.
        from app.models.cafeteria import CafeteriaProduct as _CP
        from app.models.library import Book as _Book
        from app.models.student import Student as _Student
        from app.models.wallet import Wallet as _Wallet
        # School A probe rows (library + cafeteria) first: they reference
        # users (created_by) that the User delete below must not outlive.
        # BookBorrowing has no notes column, so borrowings are keyed by their
        # probe book (title) + creator instead.
        probe_book_ids = [b0.id for b0 in db.query(Book).filter(Book.title == a_book_title).all()]
        db.query(LibraryFine).filter(
            LibraryFine.book_title == a_book_title).delete(synchronize_session=False)
        db.query(LibraryFine).filter(LibraryFine.borrowing_id.in_(
            [br.id for br in db.query(BookBorrowing).filter(
                BookBorrowing.book_id.in_(probe_book_ids),
                BookBorrowing.created_by == _smoke_state["finance_id"]).all()])).delete(synchronize_session=False)
        db.query(BookBorrowing).filter(
            BookBorrowing.book_id.in_(probe_book_ids),
            BookBorrowing.created_by == _smoke_state["finance_id"]).delete(synchronize_session=False)
        db.query(Book).filter(Book.title == a_book_title).delete(synchronize_session=False)
        db.query(CafeteriaOrderItem).filter(CafeteriaOrderItem.order_id == fixture_ids["a_order"]).delete(synchronize_session=False)
        db.query(CafeteriaOrder).filter(CafeteriaOrder.id == fixture_ids["a_order"]).delete(synchronize_session=False)
        db.query(CafeteriaProduct).filter(
            CafeteriaProduct.name == a_product_probe_name,
            CafeteriaProduct.school_id == school_a).delete(synchronize_session=False)
        # B-tenant graph: wallet transactions -> wallet -> student ->
        # invoice -> year (invoices reference students and users, so delete
        # them before both).
        db.query(Invoice).filter(Invoice.id.in_(
            [fixture_ids["invoice"], fixture_ids["a_invoice"]])).delete(synchronize_session=False)
        db.query(WalletTransaction).filter(
            WalletTransaction.wallet_id == fixture_ids["wallet"]).delete(synchronize_session=False)
        db.query(_Wallet).filter(_Wallet.id == fixture_ids["wallet"]).delete(synchronize_session=False)
        db.query(_Student).filter(_Student.id == fixture_ids["student"]).delete(synchronize_session=False)
        db.query(_Book).filter(_Book.id == fixture_ids["book"]).delete(synchronize_session=False)
        db.query(_CP).filter(_CP.id == fixture_ids["product"]).delete(synchronize_session=False)
        db.query(AcademicYear).filter(AcademicYear.id == fixture_ids["year"]).delete(synchronize_session=False)
        # All school B accounts (incl. Cash on Hand / Customer Deposits
        # auto-created by the wallet-top-up JE) + the school A probe accounts.
        db.query(Account).filter(Account.school_id == school_b.id).delete(synchronize_session=False)
        db.query(Account).filter(Account.id.in_(created_accounts)).delete(synchronize_session=False)
        db.query(User).filter(User.id.in_(fixture_ids["users"])).delete(synchronize_session=False)
        # School B sequence rows (JE counter auto-created by the top-up JE)
        # and audit rows reference the school — clear before deleting it.
        db.query(NumberSequence).filter(
            NumberSequence.school_id == school_b.id).delete(synchronize_session=False)
        db.query(AuditLog).filter(
            AuditLog.school_id == school_b.id).delete(synchronize_session=False)
        db.query(School).filter(School.id == fixture_ids["school"]).delete(synchronize_session=False)
        db.commit()

    # ── school A probe fixtures for the §10.19 domains (owned by school A, no B ids) ──
    a_book_title = "Smoke Isolation Probe Book"
    a_book = Book(title=a_book_title, total_quantity=1, available_quantity=1, school_id=school_a)
    db.add(a_book)
    db.flush()
    a_borrowing = BookBorrowing(book_id=a_book.id, borrower_type="student",
                                borrower_id=_smoke_state["self_id"], borrow_date=today,
                                due_date=today + timedelta(days=14), status="borrowed",
                                school_id=school_a, created_by=_smoke_state["finance_id"])
    a_fine_id = str(_uuid.uuid4())
    a_fine = LibraryFine(id=a_fine_id, school_id=school_a, borrowing_id=a_borrowing.id,
                         member_name="Smoke Tenant A Student", book_title=a_book_title,
                         days_overdue=3, amount=Decimal("3.00"), status="unpaid")
    db.add_all([a_borrowing, a_fine])
    db.flush()
    a_product_probe_name = f"Smoke Isolation Probe Product {code_b[-6:]}"
    a_product = CafeteriaProduct(name=a_product_probe_name, price=Decimal("7.77"), stock=5,
                                 school_id=school_a)
    db.add(a_product)
    db.flush()
    a_order = CafeteriaOrder(customer_type="cash", customer_id=None, total=Decimal("7.77"),
                             status="completed", payment_method="cash", school_id=school_a,
                             created_by=_smoke_state["finance_id"])
    db.add(a_order)
    db.flush()
    db.add(CafeteriaOrderItem(order_id=a_order.id, product_id=a_product.id, quantity=1,
                              unit_price=Decimal("7.77"), school_id=school_a))
    db.commit()
    fixture_ids.update({
        "a_book": a_book.id, "a_borrowing": a_borrowing.id,
        "a_product": a_product.id, "a_order": a_order.id,
    })
    a_student_ids = {s.id for s in db.query(Student.id)
                     .filter(Student.school_id == school_a).all()}
    a_book_id = fixture_ids["a_book"]
    a_borrowing_id = a_borrowing.id
    a_product_id = a_product.id
    a_order_id = a_order.id

    try:
        # B's clerk authenticates normally (INVENTORY is not MFA-required).
        b = login_client(clerk.email)
        try:
            # Direct-id probes: every foreign id must 404 (or refuse), never leak.
            r = b.get(f"/purchase-orders/{fixture_ids['po']}")
            check(sec, "foreign PO detail refused (not leaked)", r.status_code == 404,
                  f"{r.status_code} {r.text[:70]}")
            r = b.get("/purchase-orders?limit=200")
            listed = items_of(r.json()) if r.status_code == 200 else []
            # Fresh tenant B owns zero POs: an empty list IS the positive
            # control — any row here would be a cross-school leak.
            check(sec, "PO list returns only school B rows (empty for fresh tenant)",
                  r.status_code == 200 and len(listed) == 0,
                  f"{r.status_code} rows={len(listed)} foreign={sum(1 for p in listed if p.get('school_id') != school_b.id)}")

            r = b.get("/purchase-orders/stats")
            rows = r.json() if r.status_code == 200 else []
            # No POs in school B → no supplier groups possible.
            check(sec, "supplier stats empty for fresh tenant (no school A rows)",
                  r.status_code == 200 and len(rows) == 0,
                  f"{r.status_code} suppliers={len(rows)}")

            # §10.20: AP aging is school-scoped too — a fresh tenant sees an
            # empty report; after receiving their own PO, only their supplier
            # row can appear (never any school A supplier).
            r = b.get("/purchase-orders/ap-aging")
            aging = r.json() if r.status_code == 200 else {}
            check(sec, "AP aging empty for fresh tenant (no school A suppliers)",
                  r.status_code == 200 and aging.get("rows") == []
                  and aging.get("grand_total") == 0,
                  f"{r.status_code} rows={len(aging.get('rows', []))} "
                  f"grand_total={aging.get('grand_total')}")

            # §10.31: /exam-results no longer requires exam_id; the new
            # school-wide branch must stay school-scoped — a fresh tenant
            # sees none of school A's results.
            r = b.get("/exam-results", params={"limit": 200})
            ex_rows = r.json() if r.status_code == 200 else []
            check(sec, "exam-results (no exam_id) empty for fresh tenant (no school A rows)",
                  r.status_code == 200 and len(ex_rows) == 0,
                  f"{r.status_code} rows={len(ex_rows)}")
            r = b.post("/inventory/suppliers", json={"name": "Smoke TB Payables Supplier"},
                       headers=csrf_headers(b))
            tb_supplier_id = r.json().get("id") if r.status_code in (200, 201) else None
            r = b.post("/purchase-orders", json={
                "supplier": "Smoke TB Payables Supplier",
                "supplier_id": tb_supplier_id,
                "items": [{"item_id": b_item.id, "description": "TB payable line",
                           "quantity": 2, "unit_cost": 4.50}]},
                headers=csrf_headers(b))
            if r.status_code != 200:
                check(sec, "AP aging: tenant B own PO received (fixture)", False,
                      f"{r.status_code} {r.text[:80]}")
            else:
                tb_po = r.json()
                for st in ("submitted", "approved"):
                    b.patch(f"/purchase-orders/{tb_po['id']}/status",
                            json={"status": st}, headers=csrf_headers(b))
                rr = b.post(f"/purchase-orders/{tb_po['id']}/receive",
                            json={}, headers=csrf_headers(b))
                check(sec, "AP aging: tenant B own PO received (fixture)",
                      rr.status_code == 200 and rr.json().get("status") == "received",
                      f"{rr.status_code} {rr.text[:80]}")
                r = b.get("/purchase-orders/ap-aging")
                aging = r.json() if r.status_code == 200 else {}
                check(sec, "AP aging shows own received PO, school A suppliers excluded",
                      r.status_code == 200
                      and len(aging.get("rows", [])) == 1
                      and aging["rows"][0]["supplier"] == "Smoke TB Payables Supplier"
                      and abs(aging["rows"][0]["total"] - 9.0) < 0.01,
                      f"{r.status_code} rows={aging.get('rows')} ")

                # ── §10.21: supplier payments are school-scoped too ──
                r = b.post(f"/purchase-orders/{fixture_ids['po']}/payments",
                           json={"amount": 5.00, "payment_method": "cash",
                                 "payment_date": today_s},
                           headers=csrf_headers(b))
                check(sec, "paying a foreign (school A) PO refused",
                      r.status_code == 404, f"{r.status_code} {r.text[:70]}")
                from app.models.procurement import SupplierPayment as _SP2
                stray_sp = db.query(_SP2).filter(
                    _SP2.purchase_order_id == fixture_ids["po"]).count()
                check(sec, "DB: no payment row leaked by cross-tenant pay attempt",
                      stray_sp == 0, f"stray={stray_sp}")

                r = b.post(f"/purchase-orders/{tb_po['id']}/payments",
                           json={"amount": 4.00, "payment_method": "cash",
                                 "payment_date": today_s},
                           headers=csrf_headers(b))
                tb_pay = r.json() if r.status_code in (200, 201) else {}
                check(sec, "paying own PO succeeds -> SP number + JE",
                      r.status_code in (200, 201)
                      and tb_pay.get("payment_number", "").startswith("SP-")
                      and bool(tb_pay.get("journal_entry_id")),
                      f"{r.status_code} {tb_pay.get('payment_number')}")
                r = b.post(f"/purchase-orders/{tb_po['id']}/payments",
                           json={"amount": 999.00, "payment_method": "cash",
                                 "payment_date": today_s},
                           headers=csrf_headers(b))
                check(sec, "cross-tenant over-payment refused 400",
                      r.status_code == 400, f"{r.status_code} {r.text[:70]}")
                r = b.get("/purchase-orders/ap-aging")
                aging = r.json() if r.status_code == 200 else {}
                check(sec, "AP aging reflects tenant B payment (5.00 outstanding)",
                      r.status_code == 200
                      and abs((aging.get("rows") or [{}])[0].get("total", 99) - 5.0) < 0.01,
                      f"rows={aging.get('rows')}")

                # ── §10.22: supplier statements are school-scoped ──
                stmt_sup_id = tb_supplier_id
                if stmt_sup_id:
                    r = b.get(f"/suppliers/{stmt_sup_id}/statement")
                    stmt = r.json() if r.status_code == 200 else {}
                    check(sec, "own supplier statement: balances + aging",
                          r.status_code == 200
                          and abs(stmt.get("total_received", 0) - 9.0) < 0.01
                          and abs(stmt.get("total_paid", 0) - 4.0) < 0.01
                          and abs(stmt.get("outstanding", 0) - 5.0) < 0.01
                          and abs(stmt.get("aging", {}).get("current", 0) - 5.0) < 0.01,
                          f"{r.status_code} out={stmt.get('outstanding')} aging={stmt.get('aging')}")
                a_sup = db.query(Supplier).filter(
                    Supplier.school_id == school_a).first()
                if a_sup is not None:
                    r = b.get(f"/suppliers/{a_sup.id}/statement")
                    check(sec, "foreign supplier statement refused",
                          r.status_code == 404, f"{r.status_code} {r.text[:70]}")
                    r = b.get(f"/suppliers/{a_sup.id}/statement/export-excel")
                    check(sec, "foreign supplier statement export refused",
                          r.status_code == 404, f"{r.status_code} {r.text[:70]}")
                # Remove the B payments + PO + supplier + GRN/JE/stock movement.
                # Allocations first (FK): bulk payments carry no direct PO ref.
                from app.models.procurement import SupplierPaymentAllocation as _SPA2
                tb_alloc_pay_ids = [r[0] for r in db.query(_SPA2.supplier_payment_id).filter(
                    _SPA2.purchase_order_id == tb_po["id"]).all()]
                db.query(_SPA2).filter(
                    _SPA2.purchase_order_id == tb_po["id"]).delete(synchronize_session=False)
                tb_pay_jes = [p.journal_entry_id for p in db.query(_SP2).filter(
                    __import__("sqlalchemy").or_(
                        _SP2.purchase_order_id == tb_po["id"],
                        _SP2.id.in_(tb_alloc_pay_ids))).all() if p.journal_entry_id]
                db.query(_SP2).filter(
                    _SP2.purchase_order_id == tb_po["id"]).delete(synchronize_session=False)
                db.query(_SP2).filter(
                    _SP2.id.in_(tb_alloc_pay_ids)).delete(synchronize_session=False)
                b_grn = db.query(GoodsReceipt).filter(
                    GoodsReceipt.purchase_order_id == tb_po["id"]).first()
                if b_grn:
                    db.query(GoodsReceiptLine).filter(
                        GoodsReceiptLine.goods_receipt_id == b_grn.id).delete(synchronize_session=False)
                    db.query(GoodsReceipt).filter(
                        GoodsReceipt.id == b_grn.id).delete(synchronize_session=False)
                    probe_je = db.query(JournalEntry).filter(
                        JournalEntry.school_id == school_b.id,
                        JournalEntry.description.like(f"%{b_grn.gr_number}%")).first()
                    if probe_je:
                        db.query(JournalLine).filter(
                            JournalLine.journal_entry_id == probe_je.id).delete(synchronize_session=False)
                        db.query(JournalEntry).filter(
                            JournalEntry.id == probe_je.id).delete(synchronize_session=False)
                    pay_je_ids = [i for i in tb_pay_jes if i and i != (probe_je.id if probe_je else None)]
                    if pay_je_ids:
                        db.query(JournalLine).filter(
                            JournalLine.journal_entry_id.in_(pay_je_ids)).delete(synchronize_session=False)
                        db.query(JournalEntry).filter(
                            JournalEntry.id.in_(pay_je_ids)).delete(synchronize_session=False)
                db.query(StockMovement).filter(
                    StockMovement.reference == tb_po["po_number"],
                    StockMovement.school_id == school_b.id).delete(synchronize_session=False)
                db.query(PurchaseOrderItem).filter(
                    PurchaseOrderItem.purchase_order_id == tb_po["id"]).delete(synchronize_session=False)
                db.query(PurchaseOrder).filter(
                    PurchaseOrder.id == tb_po["id"]).delete(synchronize_session=False)
                if tb_supplier_id:
                    db.query(Supplier).filter(
                        Supplier.id == tb_supplier_id).delete(synchronize_session=False)
                db.refresh(b_item)
                b_item.quantity = Decimal("1")
                b_item.unit_price = Decimal("9.00")
                db.commit()

            school_a_item_ids = {i[0] for i in db.query(InventoryItem.id)
                                 .filter(InventoryItem.school_id == school_a).all()}
            r = b.get("/purchase-orders/reorder-suggestions")
            groups = r.json() if r.status_code == 200 else []
            suggested_ids = {i.get("item_id") for g in groups for i in g.get("items", [])}
            own_widget = any(i.get("item_id") == b_item.id for g in groups for i in g.get("items", []))
            check(sec, "reorder suggestions: own low stock visible, school A items excluded",
                  r.status_code == 200 and own_widget and not (suggested_ids & school_a_item_ids),
                  f"{r.status_code} groups={len(groups)} own={own_widget} leaked={len(suggested_ids & school_a_item_ids)}")

            # B's finance user: foreign JEs invisible + foreign approve refused.
            # FINANCE requires MFA — use the TOTP bootstrap client.
            fb = login_mfa_client(fin_b.email)
            try:
                r = fb.get("/journal-entries/pending-approval")
                pend = r.json() if r.status_code == 200 else []
                pend_ids = {e["id"] for e in pend}
                check(sec, "pending-approval queue: own JE visible, school A JEs excluded",
                      r.status_code == 200 and fixture_ids["je_b"] in pend_ids
                      and fixture_ids["je"] not in pend_ids,
                      f"{r.status_code} pending={len(pend)} own_visible={fixture_ids['je_b'] in pend_ids} "
                      f"foreign_leaked={fixture_ids['je'] in pend_ids}")

                r = fb.post(f"/journal-entries/{fixture_ids['je']}/approve", headers=csrf_headers(fb))
                check(sec, "approving a foreign JE refused", r.status_code == 404,
                      f"{r.status_code} {r.text[:70]}")
                still = db.query(JournalEntry).filter(JournalEntry.id == fixture_ids["je"]).first()
                check(sec, "DB: foreign JE untouched after cross-tenant approve attempt",
                      still is not None and still.approved_by is None,
                      f"approved_by={still.approved_by if still else 'row missing'}")

                # ── §10.19: finance domain (invoices / payments / wallets) ──
                r = fb.get("/invoices")
                inv_list = items_of(r.json()) if r.status_code == 200 else []
                check(sec, "invoice list shows own probe, school A invoices excluded",
                      r.status_code == 200
                      and any(i["id"] == fixture_ids["invoice"] for i in inv_list)
                      and not any(i["id"] == fixture_ids["a_invoice"] for i in inv_list)
                      and all(i.get("school_id") == school_b.id for i in inv_list),
                      f"{r.status_code} rows={len(inv_list)} own={any(i['id'] == fixture_ids['invoice'] for i in inv_list)} "
                      f"foreign_leaked={any(i['id'] == fixture_ids['a_invoice'] for i in inv_list)}")

                r = fb.post("/payments", json={
                    "invoice_id": fixture_ids["a_invoice"], "amount": 10.00,
                    "payment_method": "cash", "payment_date": today_s,
                    "reference": "isolation probe foreign payment",
                    "idempotency_key": f"SMOKE-TB-{code_b[-6:]}"},
                    headers=csrf_headers(fb))
                check(sec, "payment on a foreign invoice refused (school scoping)",
                      r.status_code == 404, f"{r.status_code} {r.text[:70]}")
                still_a = db.query(Invoice).filter(Invoice.id == fixture_ids["a_invoice"]).first()
                check(sec, "DB: foreign invoice untouched after cross-tenant payment attempt",
                      still_a is not None and float(still_a.paid_amount) == 0.0,
                      f"paid_amount={still_a.paid_amount if still_a else 'row missing'}")
                stray = db.query(Payment).filter(
                    Payment.idempotency_key == f"SMOKE-TB-{code_b[-6:]}").count()
                check(sec, "DB: no payment row leaked by cross-tenant payment attempt",
                      stray == 0, f"stray_payment_rows={stray}")

                r = fb.get("/wallets?page_size=200")
                wallet_items = items_of(r.json()) if r.status_code == 200 else []
                check(sec, "wallet list: own student wallet visible, school A wallets excluded",
                      r.status_code == 200
                      and any(w["student_id"] == b_student.id for w in wallet_items)
                      and not any(w["student_id"] in a_student_ids for w in wallet_items),
                      f"{r.status_code} rows={len(wallet_items)} own={any(w['student_id'] == b_student.id for w in wallet_items)} "
                      f"foreign_leaked={sum(1 for w in wallet_items if w['student_id'] in a_student_ids)}")

                r = fb.post(f"/wallet/{fixture_ids['student']}/transactions", json={
                    "transaction_type": "top_up", "amount": "20.00",
                    "reference": "isolation probe top-up"},
                    headers=csrf_headers(fb))
                ok = check(sec, "wallet top-up on own student succeeds (positive control)",
                           r.status_code in (200, 201), f"{r.status_code} {r.text[:70]}")
                if ok:
                    wt_id = r.json()["id"]
                    db.refresh(b_wallet)
                    check(sec, "DB: wallet balance credited exactly the top-up",
                          Decimal(str(b_wallet.balance)) == Decimal("70.00"),
                          f"balance={b_wallet.balance} (expected 70.00)")
                    _smoke_state.setdefault("s12_cleanup", []).extend(["wallet_tx", wt_id])
            finally:
                fb.close()

            # ── §10.19: library domain ──
            lb = login_client(b_admin.email)  # ADMIN holds LIBRARY_MANAGE
            try:
                r = lb.get("/library/books?search=Smoke TB isolation book")
                books = items_of(r.json()) if r.status_code == 200 else []
                check(sec, "library books search: own book found, school A books excluded",
                      r.status_code == 200 and len(books) == 1 and books[0]["id"] == fixture_ids["book"],
                      f"{r.status_code} rows={len(books)} leaked={sum(1 for x in books if x['id'] != fixture_ids['book'])}")

                r = lb.post("/library/borrowings", json={
                    "book_id": a_book_id, "borrower_type": "student",
                    "borrower_id": b_student.id,
                    "due_date": (date.today() + timedelta(days=7)).isoformat()},
                    headers=csrf_headers(lb))
                check(sec, "borrow against a foreign book refused (school scoping)",
                      r.status_code == 404, f"{r.status_code} {r.text[:70]}")

                r = lb.patch(f"/library/books/{a_book_id}", json={"title": "SMOKE-TB-PWNED"},
                             headers=csrf_headers(lb))
                check(sec, "PATCH foreign book title refused (not silently repointed)",
                      r.status_code == 404, f"{r.status_code} {r.text[:70]}")
                still_book = db.query(Book).filter(Book.id == a_book_id).first()
                check(sec, "DB: foreign book title unchanged after PATCH attempt",
                      still_book is not None and still_book.title == a_book_title,
                      f"title={still_book.title if still_book else 'row missing'}")

                r = lb.post(f"/library/borrowings/{a_borrowing_id}/return", headers=csrf_headers(lb))
                check(sec, "returning a foreign borrowing refused", r.status_code == 404,
                      f"{r.status_code} {r.text[:70]}")
                still_br = db.query(BookBorrowing).filter(BookBorrowing.id == a_borrowing_id).first()
                check(sec, "DB: foreign borrowing still open after return attempt",
                      still_br is not None and still_br.status == "borrowed",
                      f"status={still_br.status if still_br else 'row missing'}")
                r = lb.get("/library/fines?page_size=200")
                fines = items_of(r.json()) if r.status_code == 200 else []
                check(sec, "fine list: school A probe fine excluded",
                      r.status_code == 200
                      and not any(f["id"] == str(a_fine_id) for f in fines),
                      f"{r.status_code} rows={len(fines)} leaked={sum(1 for f in fines if f['id'] == str(a_fine_id))}")
            finally:
                lb.close()

            # ── §10.19: cafeteria domain ──
            cb = login_client(b_admin.email)  # ADMIN holds CAFETERIA_POS
            try:
                r = cb.get("/cafeteria/products?page_size=200")
                products = items_of(r.json()) if r.status_code == 200 else []
                check(sec, "cafeteria products: own product visible, school A products excluded",
                      r.status_code == 200
                      and any(p["id"] == fixture_ids["product"] for p in products)
                      and not any(p["id"] == a_product_id for p in products),
                      f"{r.status_code} rows={len(products)} own={any(p['id'] == fixture_ids['product'] for p in products)} "
                      f"foreign_leaked={sum(1 for p in products if p['id'] == a_product_id)}")

                r = cb.post("/cafeteria/orders", json={
                    "customer_type": "wallet", "customer_id": b_student.id,
                    "items": [{"product_id": a_product_id, "quantity": 1}],
                    "payment_method": "cash"}, headers=csrf_headers(cb))
                check(sec, "order containing a foreign product refused (school scoping)",
                      r.status_code == 404, f"{r.status_code} {r.text[:70]}")

                r = cb.patch(f"/cafeteria/products/{a_product_id}", json={"price": 0.01},
                             headers=csrf_headers(cb))
                check(sec, "PATCH foreign product price refused (not silently repointed)",
                      r.status_code == 404, f"{r.status_code} {r.text[:70]}")
                still_prod = db.query(CafeteriaProduct).filter(CafeteriaProduct.id == a_product_id).first()
                check(sec, "DB: foreign product price unchanged after PATCH attempt",
                      still_prod is not None and Decimal(str(still_prod.price)) == Decimal("7.77"),
                      f"price={still_prod.price if still_prod else 'row missing'}")

                r = cb.patch(f"/cafeteria/orders/{a_order_id}/status", json={"status": "delivered"},
                             headers=csrf_headers(cb))
                check(sec, "status flip on a foreign order refused", r.status_code == 404,
                      f"{r.status_code} {r.text[:70]}")
                still_order = db.query(CafeteriaOrder).filter(CafeteriaOrder.id == a_order_id).first()
                check(sec, "DB: foreign order status unchanged after PATCH attempt",
                      still_order is not None and still_order.status == "completed",
                      f"status={still_order.status if still_order else 'row missing'}")
            finally:
                cb.close()

            # ── §10.19: audit log privacy ──
            ab = login_client(b_admin.email)  # ADMIN carries AUDIT_VIEW
            try:
                r = ab.get("/audit-logs?page_size=200")
                logs = items_of(r.json()) if r.status_code == 200 else []
                leaked = sum(1 for lg in logs if lg.get("resource") == "cafeteria_product"
                             and a_product_probe_name in str(lg.get("details", "")))
                check(sec, "audit logs: school A product-probe events excluded",
                      r.status_code == 200 and leaked == 0,
                      f"{r.status_code} rows={len(logs)} leaked={leaked}")
            finally:
                ab.close()
        finally:
            b.close()
    finally:
        cleanup()


def residue_self_check(db) -> None:
    """S13: the suite polices its own cleanliness after teardown.

    Counts every marker the §10.10+ fixtures/cleanups are supposed to remove
    (crashed runs self-heal via pre-scrubs on the next run, but a *passing*
    run must end at zero). Runs in CI and locally, so a future cleanup bug
    fails the build instead of silently polluting the demo data.
    """
    from app.models.academic_year import AcademicYear
    from app.models.audit_log import AuditLog
    from app.models.cafeteria import CafeteriaOrderItem, CafeteriaProduct
    from app.models.exam import Exam, ExamResult, ExamType
    from app.models.subject import Subject
    from app.models.inventory import InventoryItem, StockMovement, Supplier
    from app.models.invoice import Invoice
    from app.models.journal import JournalEntry, JournalLine
    from app.models.library import Book, BookBorrowing
    from app.models.library_fine import LibraryFine
    from app.models.number_sequence import NumberSequence
    from app.models.payment import Payment
    from app.models.procurement import (
        GoodsReceipt, PurchaseOrder, SupplierPayment, SupplierPaymentAllocation,
    )
    from app.models.school import School
    from app.models.student import Student
    from app.models.user import User
    from app.models.wallet import Wallet
    from sqlalchemy import func

    sec = "S13 residue self-check"
    school_id = _smoke_state.get("school_id")
    tb_school_ids = [s.id for s in db.query(School).filter(
        School.code.like("SMOKE-TB-%")).all()]

    def scalar(q):
        row = q.scalar()
        return int(row or 0)

    checks = [
        ("smoke school-B tenants", len(tb_school_ids)),
        ("smoke school-B users", scalar(db.query(func.count(User.id)).filter(
            User.employee_id.like("SMOKE-TB-%")))),
        ("tenant-B inventory items", scalar(db.query(func.count(InventoryItem.id)).filter(
            InventoryItem.sku == "SMOKE-TB-1"))),
        ("isolation probe POs", scalar(db.query(func.count(PurchaseOrder.id)).filter(
            PurchaseOrder.supplier == "Smoke Tenant A Supplier"))),
        ("isolation probe GRNs", scalar(db.query(func.count(GoodsReceipt.id)).filter(
            GoodsReceipt.notes == "isolation probe"))),
        ("isolation probe JEs", scalar(db.query(func.count(JournalEntry.id)).filter(
            JournalEntry.description.like("%isolation probe%")))),
        ("S3 smoke exam results", scalar(db.query(func.count(ExamResult.id)).filter(
            ExamResult.exam_id.in_(db.query(Exam.id).filter(
                Exam.subject_id.in_(db.query(Subject.id).filter(
                    Subject.code == "SMK-SMOKE"))))))),
        ("S3 smoke exam fixtures", scalar(db.query(func.count(Subject.id)).filter(
            Subject.code == "SMK-SMOKE"))),
        ("S4 smoke invoices", scalar(db.query(func.count(Invoice.id)).filter(
            Invoice.invoice_number.like("INV-SMOKE-%")))),
        ("S4 smoke payments", scalar(db.query(func.count(Payment.id)).filter(
            Payment.reference == "smoke journey B"))),
        ("library probe books", scalar(db.query(func.count(Book.id)).filter(
            Book.title.in_(["Smoke Isolation Probe Book", "Smoke TB isolation book"])))),
        ("library probe fines", scalar(db.query(func.count(LibraryFine.id)).filter(
            LibraryFine.book_title == "Smoke Isolation Probe Book"))),
        ("cafeteria probe products", scalar(db.query(func.count(CafeteriaProduct.id)).filter(
            __import__("sqlalchemy").or_(
                CafeteriaProduct.name.like("Smoke Isolation Probe Product %"),
                CafeteriaProduct.name == "Smoke TB Isolation Snack")))),
        ("tenant-B students", scalar(db.query(func.count(Student.id)).filter(
            Student.student_id.like("SMOKE-TB-%")))),
        ("tenant-B wallets", scalar(db.query(func.count(Wallet.id)).filter(
            Wallet.school_id.in_(tb_school_ids or [""])))),
        ("tenant-B academic years", scalar(db.query(func.count(AcademicYear.id)).filter(
            AcademicYear.school_id.in_(tb_school_ids or [""])))),
        ("tenant-B supplier payments", scalar(db.query(func.count(SupplierPayment.id)).filter(
            SupplierPayment.school_id.in_(tb_school_ids or [""])))),
        ("tenant-B stock movements", scalar(db.query(func.count(StockMovement.id)).filter(
            StockMovement.school_id.in_(tb_school_ids or [""])))),
        ("tenant-B audit logs", scalar(db.query(func.count(AuditLog.id)).filter(
            AuditLog.school_id.in_(tb_school_ids or [""])))),
        ("orphan journal lines", scalar(
            db.query(func.count(JournalLine.id))
            .outerjoin(JournalEntry, JournalLine.journal_entry_id == JournalEntry.id)
            .filter(JournalEntry.id.is_(None)))),
        ("orphan supplier payment allocations", scalar(
            db.query(func.count(SupplierPaymentAllocation.id))
            .outerjoin(SupplierPayment,
                       SupplierPaymentAllocation.supplier_payment_id == SupplierPayment.id)
            .filter(SupplierPayment.id.is_(None)))),
        ("leftover smoke supplier rows", scalar(db.query(func.count(Supplier.id)).filter(
            Supplier.name.like("Smoke %Statement%")
            | Supplier.name.like("Smoke TB Payables%")))),
    ]
    for name, count in checks:
        check(sec, f"residue: {name} == 0", count == 0, f"count={count}")

    # Counter drift: PO/GRN/SP sequences must match the highest surviving
    # document number in the demo school.
    year = __import__("datetime").datetime.now(__import__("datetime").UTC).year
    for prefix, model, col, seq_filter in (
        ("PO", PurchaseOrder, PurchaseOrder.po_number, None),
        ("GRN", GoodsReceipt, GoodsReceipt.gr_number, None),
    ):
        seq = db.query(NumberSequence).filter(
            NumberSequence.school_id == school_id, NumberSequence.prefix == prefix,
            NumberSequence.year == year).first()
        nums = [int(n[0].rsplit("-", 1)[-1]) for n in db.query(col).filter(
            model.school_id == school_id).all() if n[0] and n[0].startswith(f"{prefix}-")]
        expected = max(nums) if nums else 0
        actual = seq.last_number if seq else 0
        check(sec, f"sequence {prefix} rewound to {expected}", actual == expected,
              f"seq={actual} expected={expected}")


def main() -> int:
    from app.database import SessionLocal
    from app.models.school import School as School_

    global School_
    School_ = School_

    section("S1 infra health")
    r = httpx.get(BASE + "/health/", timeout=15.0)
    check("S1 infra", "GET /health ok", r.status_code == 200 and r.json().get("status") == "ok",
          r.json().get("status", ""))

    db = SessionLocal()
    try:
        section("S2 provision smoke accounts")
        provision_accounts(db)

        section("S3 student-ownership scoping (unified)")
        scope_matrix(db)

        section("S4 journey B — finance payment")
        journey_finance(db)

        section("S5 journey C — QR attendance")
        journey_qr(db)

        section("S6 journey D — cafeteria wallet order")
        journey_cafeteria(db)

        section("S7 journey E — library issue/return")
        journey_library(db)

        section("S8 corporate platform module")
        journey_corporate(db)

        section("S9 corporate card lifecycle")
        journey_corporate_cards(db)

        section("S10 bulk-assign + student cards")
        journey_bulk_and_student_cards(db)

        section("S11 purchase-order lifecycle")
        journey_purchase_orders(db)

        section("S12 tenant isolation (procurement + finance)")
        journey_tenant_isolation(db)
    finally:
        try:
            section("teardown")
            teardown_accounts(db)
        except Exception as e:  # noqa: BLE001
            print(f"  teardown error: {e}")
        try:
            residue_self_check(db)
        except Exception as e:  # noqa: BLE001
            check("S13 residue self-check", "self-check executed", False, f"error: {e}")
        db.close()

    failed = [(s, n, d) for s, n, ok, d in RESULTS if not ok]
    print("\n" + "=" * 66)
    print(f"SMOKE RESULT: {len(RESULTS) - len(failed)}/{len(RESULTS)} passed")
    for s, n, d in failed:
        print(f"  FAIL [{s}] {n} — {d}")
    print("=" * 66)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
