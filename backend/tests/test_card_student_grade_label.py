"""Student card PDF must show the class and section NAMES, never the raw database ids.

Regression: `_get_person_info` printed `s.grade_id` (a UUID FK to `classes.id`) and
`s.section_id` directly, so cards read "Grade: 8d6112f8-…".
"""
import base64
import os
import re
import zlib
from datetime import date

os.environ.setdefault("SECRET_KEY", "x" * 48)

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.class_ import ClassGrade
from app.models.school import School
from app.models.section import Section
from app.models.student import Student
from app.models.student_card import StudentCard
from app.services.card_pdf_service import generate_card_pdf

CLASS_ID = "8d6112f8-43f5-40d3-953b-000000000001"
SECTION_ID = "5a1c2b3d-0000-4000-8000-00000000000a"


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(School(id="sch-g", name="Grade Academy", code="GA1"))
    session.flush()
    session.add(ClassGrade(id=CLASS_ID, name="Grade 4", code="G4", school_id="sch-g"))
    session.flush()
    session.add(Section(id=SECTION_ID, name="A", class_id=CLASS_ID, school_id="sch-g"))
    session.add(Student(
        id="stu-g", student_id="STU-G1", first_name="Selam", last_name="Tesfaye",
        gender="F", date_of_birth=date(2014, 3, 3), admission_date=date(2024, 9, 1),
        grade_id=CLASS_ID, section_id=SECTION_ID, school_id="sch-g",
    ))
    session.add(StudentCard(student_id="stu-g", card_uid="C-G1", card_tier="standard", school_id="sch-g"))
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
            data = zlib.decompress(base64.a85decode(raw, adobe=True))
        except Exception:
            try:
                data = zlib.decompress(raw)
            except Exception:
                data = raw
        out.append(data.decode("latin-1", "replace"))
    return "\n".join(out)


def test_student_card_shows_class_and_section_names(db):
    pdf = generate_card_pdf(db, "student", "stu-g", school_id="sch-g")
    text = _pdf_text(pdf)
    # Label fits the card line (person_id is clipped at 30 chars): "<grade> / <section>".
    assert "Grade 4 / A" in text


def test_student_card_never_prints_raw_database_ids(db):
    # reportlab clips long strings, so the printed id is an 8-char prefix: assert on the prefix.
    pdf = generate_card_pdf(db, "student", "stu-g", school_id="sch-g")
    text = _pdf_text(pdf)
    assert CLASS_ID[:8] not in text
    assert SECTION_ID[:8] not in text
