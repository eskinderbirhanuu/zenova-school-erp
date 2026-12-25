"""B7 regression: SubjectResponse must not fail when is_optional is NULL.

QA bug: GET /api/v1/subjects returned 500 INT_001 with

    ResponseValidationError: {'type': 'bool_type', 'loc': ('response', 0,
    'is_optional'), 'msg': 'Input should be a valid boolean', 'input': None}

because `subjects.is_optional` is a nullable column (migration 56e806ae8fa1)
while SubjectResponse declared `is_optional: bool`.
"""

from types import SimpleNamespace

from app.schemas.academic import SubjectResponse


def _subject_row(is_optional=False):
    return SimpleNamespace(
        id="11111111-1111-1111-1111-111111111111",
        name="Mathematics",
        code="MATH-01",
        class_id="22222222-2222-2222-2222-222222222222",
        is_optional=is_optional,
        created_at="2026-01-01T00:00:00Z",
    )


def test_subject_response_coalesces_null_is_optional():
    parsed = SubjectResponse.model_validate(_subject_row(is_optional=None))
    assert parsed.is_optional is False


def test_subject_response_keeps_true():
    parsed = SubjectResponse.model_validate(_subject_row(is_optional=True))
    assert parsed.is_optional is True


def test_subject_response_keeps_false():
    parsed = SubjectResponse.model_validate(_subject_row(is_optional=False))
    assert parsed.is_optional is False
