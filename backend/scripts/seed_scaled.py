"""Scaled seed for Addendum 4 section 4 (real-day simulation).

Run inside the school backend container:
    DATABASE_URL=... python /tmp/seed_scaled.py
"""
import sys, uuid, random
from datetime import date, datetime, timedelta, timezone
sys.path.insert(0, "/app")

from app.database import SessionLocal
from app.core.security import get_password_hash
from app.models.school import School
from app.models.role import Role
from app.models.user import User
from app.models.student import Student
from app.models.class_ import ClassGrade
from app.models.section import Section
from app.models.academic_year import AcademicYear
from app.models.fee import FeeType, FeeStructure
from app.models.invoice import Invoice, InvoiceLine
from app.models.attendance import Attendance
from app.models.license import License, LicenseStatus, LicenseType

random.seed(42)
db = SessionLocal()
try:
    school = School(id=str(uuid.uuid4()), name="Scaled Academy", code="SCALED", is_active=True, is_setup_complete=True)
    db.add(school); db.flush()
    sid = school.id

    # License
    lic = License(id=str(uuid.uuid4()), key="ZNV-SCALED-0001", license_type=LicenseType.MAIN, status=LicenseStatus.ACTIVE, school_id=sid, valid_from=datetime.now(timezone.utc), valid_until=datetime.now(timezone.utc)+timedelta(days=365))
    db.add(lic); db.flush()
    school.main_license_key = lic.key

    # Roles
    roles = {}
    for rn in ["ADMIN","TEACHER","REGISTRAR","FINANCE","STUDENT"]:
        r = Role(id=str(uuid.uuid4()), name=rn); db.add(r); db.flush(); roles[rn]=r

    # Academic year + grade + section
    ay = AcademicYear(id=str(uuid.uuid4()), name="2025/26", start_date=date(2025,9,1), end_date=date(2026,7,31), is_current=True, school_id=sid)
    db.add(ay); db.flush()
    grade = ClassGrade(id=str(uuid.uuid4()), name="Grade 5", code="GRD05", school_id=sid); db.add(grade); db.flush()
    section = Section(id=str(uuid.uuid4()), name="Grade 5 A", class_id=grade.id, capacity=60, school_id=sid); db.add(section); db.flush()

    # Admin user
    pw = get_password_hash("ScaledTest123!")
    admin = User(id=str(uuid.uuid4()), email="admin@scaled.app", employee_id="SCALED-ADMIN", hashed_password=pw, full_name="Scaled Admin", role_id=roles["ADMIN"].id, school_id=sid, is_active=True, mfa_enabled=False, must_change_password=False)
    db.add(admin); db.flush()

    # 300 teachers
    for i in range(300):
        db.add(User(id=str(uuid.uuid4()), email=f"teacher{i}@scaled.app", employee_id=f"TCH-{i:04d}", hashed_password=pw, full_name=f"Teacher {i}", role_id=roles["TEACHER"].id, school_id=sid, is_active=True, mfa_enabled=False, must_change_password=False))
    db.flush()

    # Fee types
    tuition = FeeType(id=str(uuid.uuid4()), name="Tuition Fee", frequency="annual", school_id=sid)
    db.add(tuition); db.flush()
    fs = FeeStructure(id=str(uuid.uuid4()), fee_type_id=tuition.id, class_id=grade.id, amount=12000.00, school_id=sid)
    db.add(fs); db.flush()

    # 5000 students
    firsts = ["Abebe","Tigist","Dawit","Meron","Biruk","Sara","Henok","Betelhem"]
    lasts = ["Kebede","Hailu","Lemma","Tesfaye","Alemu","Wondimu"]
    for i in range(5000):
        db.add(Student(id=str(uuid.uuid4()), student_id=f"SC{i:05d}", first_name=random.choice(firsts), last_name=random.choice(lasts), gender=random.choice(["M","F"]), date_of_birth=date(2013, (i%12)+1, (i%28)+1), grade_id=grade.id, section_id=section.id, academic_year_id=ay.id, admission_date=date(2025,9,1), status="active", school_id=sid))
    db.flush()
    print("students created", db.query(Student).filter(Student.school_id==sid).count())

    # 5 school days attendance
    students = db.query(Student).filter(Student.school_id==sid).all()
    today = date.today()
    added = 0
    for d in range(7):
        day = today - timedelta(days=d)
        if day.weekday() < 5:
            for s in students:
                db.add(Attendance(student_id=s.id, date=day, status=random.choice(["present","present","present","absent","late"]), school_id=sid, marked_by=admin.id))
                added += 1
    db.flush()
    print("attendance created", added)

    # 5000 invoices
    for idx, s in enumerate(students):
        inv = Invoice(id=str(uuid.uuid4()), invoice_number=f"INV-SCALED-{idx+1:05d}", student_id=s.id, academic_year_id=ay.id, issue_date=date(2025,9,5), due_date=date(2025,10,5), total_amount=12000.00, paid_amount=0.00, status="sent", currency_code="ETB", school_id=sid, created_by=admin.id)
        db.add(inv)
        db.flush()
        db.add(InvoiceLine(id=str(uuid.uuid4()), invoice_id=inv.id, school_id=sid, description="Tuition Fee", amount=12000.00))
    db.flush()
    print("invoices created", db.query(Invoice).filter(Invoice.school_id==sid).count())

    db.commit()
    print("DONE scaled seed")
except Exception as e:
    db.rollback()
    print("ERROR", e)
    raise
finally:
    db.close()
