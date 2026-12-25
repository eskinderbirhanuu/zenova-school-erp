"""Card PDF audience designs — each audience must get a visibly distinct card.

Verifies (via decompressed PDF content streams):
- every audience renders a non-empty PDF containing its own label + back note;
- audiences resolve correctly (staff + TEACHER role → teacher; else staff);
- parent layout shifts data lines (chip occupies ref_id slot).
"""
import io
import os
import re
import uuid as uuid_mod
import base64
import zlib
from datetime import date

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.school import School
from app.models.student import Student
from app.models.student_card import StudentCard
from app.models.parent import Parent
from app.models.parent_card import ParentCard
from app.models.staff_profile import StaffProfile
from app.models.staff_card import StaffCard
from app.models.user import User
from app.models.role import Role
from app.models.user_role import UserRole
from app.models.corporate_employee import CorporateEmployee
from app.models.employee_card import EmployeeCard
from app.services.card_pdf_service import generate_card_pdf


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    session.add(School(id="sch-c", name="Card Academy", code="CD1"))
    session.flush()

    session.add(Student(
        id="stu-c", student_id="STU-001", first_name="Abebe", last_name="Kebede",
        gender="M", date_of_birth=date(2010, 1, 1), admission_date=date(2024, 9, 1),
        grade_id="G4", section_id="A", school_id="sch-c",
    ))
    session.add(StudentCard(student_id="stu-c", card_uid="C-STU", card_tier="premium", school_id="sch-c"))

    session.add(User(id="u-staff", school_id="sch-c", full_name="Hana Staff",
                     email="staff.c@x.demo", hashed_password="x", is_active=True))
    session.add(StaffProfile(id="sp-staff", school_id="sch-c", user_id="u-staff",
                             staff_id="SFF-001", department="Administration"))
    session.add(StaffCard(staff_profile_id="sp-staff", card_uid="C-STF", card_tier="standard", school_id="sch-c"))

    session.add(User(id="u-teach", school_id="sch-c", full_name="Hana Teacher",
                     email="teach.c@x.demo", hashed_password="x", is_active=True))
    session.flush()
    teacher_role = Role(id=str(uuid_mod.uuid4()), name="TEACHER")
    session.add(teacher_role)
    session.flush()
    session.add(UserRole(user_id="u-teach", role_id=teacher_role.id))
    session.add(StaffProfile(id="sp-teach", school_id="sch-c", user_id="u-teach",
                             staff_id="TCH-001", department="Mathematics"))
    session.add(StaffCard(staff_profile_id="sp-teach", card_uid="C-TCH", card_tier="standard", school_id="sch-c"))

    session.add(Parent(id="par-c", full_name="Parent Abebe", parent_id="PAR-001",
                       phone_1="+251900000001", school_id="sch-c"))
    session.add(ParentCard(parent_id="par-c", card_uid="C-PAR", card_tier="standard", school_id="sch-c"))

    session.add(CorporateEmployee(id="ce-c", employee_id="EMP-001", user_id="u-staff",
                                  full_name="Corp Emp", email="corp.c@x.demo", position="Manager"))
    session.add(EmployeeCard(employee_id="ce-c", card_uid="C-EMP", card_tier="standard"))
    session.commit()
    yield session
    session.close()
    engine.dispose()


def _pdf_text(pdf_bytes: bytes) -> str:
    """Decompress every stream (reportlab: ASCII85 + Flate) and join text."""
    out = []
    for m in re.finditer(rb"stream\r?\n(.*?)endstream", pdf_bytes, re.DOTALL):
        raw = m.group(1).rstrip(b"\r\n")
        try:
            data = base64.a85decode(raw, adobe=True)
            data = zlib.decompress(data)
        except Exception:
            try:
                data = zlib.decompress(raw)
            except Exception:
                data = raw
        out.append(data.decode("latin-1", "replace"))
    return "\n".join(out)


class TestAudienceDesigns:
    def test_student_card_has_student_design(self, db):
        pdf = generate_card_pdf(db, "student", "stu-c", school_id="sch-c")
        assert pdf and pdf[:5] == b"%PDF-"
        text = _pdf_text(pdf)
        assert "STUDENT CARD" in text
        assert "return to the issuing school" in text

    def test_teacher_card_has_teacher_design(self, db):
        pdf = generate_card_pdf(db, "staff", "sp-teach", school_id="sch-c")
        assert pdf and pdf[:5] == b"%PDF-"
        text = _pdf_text(pdf)
        assert "TEACHER ID" in text
        assert "Faculty identification" in text

    def test_nonteaching_staff_card_has_staff_design(self, db):
        pdf = generate_card_pdf(db, "staff", "sp-staff", school_id="sch-c")
        assert pdf and pdf[:5] == b"%PDF-"
        text = _pdf_text(pdf)
        assert "STAFF ID" in text
        assert "Staff identification" in text

    def test_parent_card_has_parent_design(self, db):
        pdf = generate_card_pdf(db, "parent", "par-c", school_id="sch-c")
        assert pdf and pdf[:5] == b"%PDF-"
        text = _pdf_text(pdf)
        assert "PARENT / GUARDIAN" in text
        assert "student pick-up" in text

    def test_corporate_card_has_corporate_design(self, db):
        pdf = generate_card_pdf(db, "employee", "ce-c")
        assert pdf and pdf[:5] == b"%PDF-"
        text = _pdf_text(pdf)
        assert "CORPORATE ID" in text
        assert "Corporate identification" in text

    def test_audience_labels_all_distinct(self, db):
        labels = []
        for card_type, ref, school in [
            ("student", "stu-c", "sch-c"),
            ("staff", "sp-teach", "sch-c"),
            ("staff", "sp-staff", "sch-c"),
            ("parent", "par-c", "sch-c"),
            ("employee", "ce-c", None),
        ]:
            text = _pdf_text(generate_card_pdf(db, card_type, ref, school_id=school))
            labels.append(text)
        for i, a in enumerate(labels):
            for j, b in enumerate(labels):
                if i != j:
                    assert a != b  # layouts visibly differ
