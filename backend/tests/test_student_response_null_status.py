"""B4 regression: StudentResponse must not 500 when DB rows have NULL status.

QA bug: /api/v1/students returned 500 INT_001 because rows seeded by legacy
imports bypassed the model's Python-side default and stored NULL status, while
StudentResponse declared `status: str`. The schema now coalesces None -> "active"
(matching the model default) before validation.
"""

from types import SimpleNamespace

from app.schemas.student import StudentResponse, StudentSearchResult


def _student_row(status=None):
    return SimpleNamespace(
        id="11111111-1111-1111-1111-111111111111",
        student_id="DSTU0001",
        first_name="Test",
        middle_name=None,
        last_name="Student",
        gender="male",
        date_of_birth="2015-01-01",
        grade_id=None,
        section_id=None,
        academic_year_id=None,
        address=None,
        nationality=None,
        stream=None,
        medical_notes=None,
        blood_group=None,
        photo_url=None,
        emergency_contact=None,
        admission_date="2025-09-01",
        status=status,
        school_id=None,
        branch_id=None,
        registered_by=None,
        created_at="2025-09-01T08:00:00Z",
        grade_name=None,
        section_name=None,
    )


def test_student_response_coalesces_null_status_to_active():
    row = _student_row(status=None)
    parsed = StudentResponse.model_validate(row)
    assert parsed.status == "active"


def test_student_response_keeps_explicit_status():
    row = _student_row(status="transferred")
    parsed = StudentResponse.model_validate(row)
    assert parsed.status == "transferred"


def test_student_search_result_coalesces_null_status():
    # StudentSearchResult is dict-shaped (no from_attributes); it is validated
    # from mapping data, so mirror that here.
    payload = {
        "id": "11111111-1111-1111-1111-111111111111",
        "student_id": "DSTU0002",
        "full_name": "Test Student",
        "gender": "female",
        "grade_name": None,
        "section_name": None,
        "status": None,
    }
    parsed = StudentSearchResult.model_validate(payload)
    assert parsed.status == "active"