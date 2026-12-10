"""DEVELOPMENT-ONLY: create a second demo school for tenant-isolation testing.

Adds: Rift Valley Academy (RVA-DEMO) with its own admin user
(secondadmin@zenova.app / DryrunTest123!) and one student.
Never use in production.
"""
import itertools
import uuid
from datetime import UTC, date, datetime, timedelta

from app.core.security import get_password_hash
from app.database import SessionLocal
from app.models.license import License, LicenseStatus, LicenseType
from app.models.role import Role
from app.models.school import School
from app.models.student import Student
from app.models.user import User

DEMO_PASSWORD = "DryrunTest123!"

FIRST_NAMES = ["Chaltu", "Dawit", "Fanaye", "Hirut", "Kalkidan", "Nasreen"]
LAST_NAMES = ["Abera", "Bekele", "Chala", "Dinku", "Ejigu", "Feyisa"]
GENDERS = ["F", "M"]


def main():
    db = SessionLocal()
    try:
        school = db.query(School).filter(School.code == "RVA-DEMO").first()
        if not school:
            school = School(
                id=str(uuid.uuid4()),
                name="Rift Valley Academy (Dev Tenant)",
                code="RVA-DEMO",
                is_active=True,
                is_setup_complete=True,
            )
            db.add(school)
            db.flush()
        school_id = school.id

        lic = db.query(License).filter(License.school_id == school_id, License.status == LicenseStatus.ACTIVE).first()
        if not lic:
            lic = License(
                id=str(uuid.uuid4()),
                key="ZNV-DEMO-RVA-0001-0001",
                license_type=LicenseType.MAIN,
                status=LicenseStatus.ACTIVE,
                school_id=school_id,
                valid_from=datetime.now(UTC),
                valid_until=datetime.now(UTC) + timedelta(days=365),
            )
            db.add(lic)
            db.flush()
        school.main_license_key = lic.key

        role = db.query(Role).filter(Role.name == "ADMIN").first()
        if not role:
            role = Role(id=str(uuid.uuid4()), name="ADMIN")
            db.add(role)
            db.flush()

        email = "secondadmin@zenova.app"
        user = db.query(User).filter(User.email == email).first()
        if not user:
            user = User(
                id=str(uuid.uuid4()),
                email=email,
                employee_id="DEMO-RVA-ADMIN",
                hashed_password=get_password_hash(DEMO_PASSWORD),
                full_name="RVA Demo Admin",
                phone="+251922000000",
                role_id=role.id,
                school_id=school_id,
                is_active=True,
                mfa_enabled=False,
                must_change_password=False,
            )
            db.add(user)
            db.flush()
            print(f"  created admin user: {email}")
        else:
            user.hashed_password = get_password_hash(DEMO_PASSWORD)
            user.school_id = school_id
            print(f"  reset admin user: {email}")

        from app.models.academic_year import AcademicYear
        from app.models.class_ import ClassGrade
        from app.models.section import Section

        ay = db.query(AcademicYear).filter(AcademicYear.school_id == school_id).first()
        if not ay:
            ay = AcademicYear(
                id=str(uuid.uuid4()), name="2025/26",
                start_date=date(2025, 9, 1), end_date=date(2026, 7, 31),
                is_current=True, school_id=school_id,
            )
            db.add(ay)
            db.flush()

        grade = db.query(ClassGrade).filter(ClassGrade.school_id == school_id).first()
        if not grade:
            grade = ClassGrade(id=str(uuid.uuid4()), name="Grade 9", code="GRD09", school_id=school_id)
            db.add(grade)
            db.flush()

        section = db.query(Section).filter(Section.school_id == school_id).first()
        if not section:
            section = Section(id=str(uuid.uuid4()), name="Grade 9 A", class_id=grade.id,
                              capacity=30, school_id=school_id)
            db.add(section)
            db.flush()

        existing = {s.student_id for s in db.query(Student).filter(Student.school_id == school_id).all()}
        created = 0
        for i, (fn, ln, g) in enumerate(zip(FIRST_NAMES, LAST_NAMES, itertools.cycle(GENDERS))):
            sid = f"RVA{i + 1:04d}"
            if sid in existing:
                continue
            db.add(Student(
                id=str(uuid.uuid4()), student_id=sid,
                first_name=fn, last_name=ln, gender=g,
                date_of_birth=date(2011, (i % 12) + 1, (i % 28) + 1),
                grade_id=grade.id, section_id=section.id,
                academic_year_id=ay.id, admission_date=date(2025, 9, 1),
                status="active", school_id=school_id,
            ))
            created += 1
        db.flush()
        total = db.query(Student).filter(Student.school_id == school_id).count()
        print(f"  students: created {created}, total {total}")

        db.commit()
        print("  Second school: Rift Valley Academy (RVA-DEMO)")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
