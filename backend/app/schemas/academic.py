from datetime import date, datetime, time

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AcademicYearCreate(BaseModel):
    name: str
    start_date: date
    end_date: date


class AcademicYearUpdate(BaseModel):
    name: str | None = None
    start_date: date | None = None
    end_date: date | None = None
    is_current: bool | None = None


class AcademicYearResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    start_date: date
    end_date: date
    is_current: bool
    school_id: str
    created_at: datetime | None = None


class SemesterCreate(BaseModel):
    name: str
    academic_year_id: str
    start_date: date
    end_date: date


class SemesterResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    academic_year_id: str
    start_date: date
    end_date: date
    created_at: datetime | None = None


class ClassGradeCreate(BaseModel):
    name: str = Field(max_length=100)
    code: str = Field(max_length=50)


class ClassGradeUpdate(BaseModel):
    name: str | None = None
    code: str | None = None


class ClassGradeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    code: str
    school_id: str
    created_at: datetime | None = None


class SectionCreate(BaseModel):
    name: str = Field(max_length=100)
    class_id: str
    capacity: int | None = None


class SectionUpdate(BaseModel):
    name: str | None = None
    capacity: int | None = None


class SectionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    class_id: str
    capacity: int | None = None
    created_at: datetime | None = None


class SubjectCreate(BaseModel):
    name: str = Field(max_length=255)
    code: str = Field(max_length=50)
    # DB column is NOT NULL (every subject belongs to a class)
    class_id: str
    is_optional: bool = False


class SubjectUpdate(BaseModel):
    name: str | None = None
    code: str | None = None
    is_optional: bool | None = None


class SubjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    code: str
    class_id: str
    is_optional: bool = False
    created_at: datetime | None = None

    @field_validator("is_optional", mode="before")
    @classmethod
    def _is_optional_default(cls, v):
        # subjects.is_optional is a nullable column whose model default is False;
        # legacy rows can hold NULL, which 500'd GET /subjects with
        # ResponseValidationError (QA bug B7). Coalesce to the model default.
        return v if v is not None else False


class ClassroomCreate(BaseModel):
    name: str = Field(max_length=100)
    capacity: int | None = None


class ClassroomUpdate(BaseModel):
    name: str | None = None
    capacity: int | None = None


class ClassroomResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    capacity: int | None = None
    school_id: str
    created_at: datetime | None = None


class TimetableEntryCreate(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    subject_id: str
    teacher_id: str | None = None
    section_id: str
    classroom_id: str | None = None


class TimetableEntryUpdate(BaseModel):
    day_of_week: int | None = None
    start_time: time | None = None
    end_time: time | None = None
    subject_id: str | None = None
    teacher_id: str | None = None
    classroom_id: str | None = None


class TimetableEntryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    day_of_week: int
    start_time: time
    end_time: time
    subject_id: str
    teacher_id: str | None = None
    section_id: str
    classroom_id: str | None = None
    created_at: datetime | None = None
    # §10.32: display-name enrichment (by-teacher endpoint).
    subject_name: str | None = None


class ExamTypeCreate(BaseModel):
    name: str = Field(max_length=100)
    weight: float | None = None


class ExamTypeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    weight: float | None = None
    created_at: datetime | None = None


class ExamCreate(BaseModel):
    name: str = Field(max_length=255)
    exam_type_id: str
    subject_id: str
    class_id: str
    semester_id: str | None = None
    exam_date: date | None = None
    max_score: float | None = None


class ExamUpdate(BaseModel):
    name: str | None = None
    exam_date: date | None = None
    max_score: float | None = None


class ExamResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    exam_type_id: str
    subject_id: str
    class_id: str
    semester_id: str | None = None
    exam_date: date | None = None
    max_score: float | None = None
    created_at: datetime | None = None
    # §10.34: display-name enrichment supplied by the list endpoint (dict rows).
    # The legacy /academic/exams table renders Type/Subject/Class from these;
    # without them it fell back to printing raw UUIDs.
    exam_type_name: str | None = None
    subject_name: str | None = None
    class_name: str | None = None


class ExamResultCreate(BaseModel):
    exam_id: str
    student_id: str
    score: float
    remarks: str | None = None


class ExamResultUpdate(BaseModel):
    score: float | None = None
    remarks: str | None = None


class ExamResultResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    exam_id: str
    student_id: str
    score: float
    grade: str | None = None
    remarks: str | None = None
    entered_by: str | None = None
    created_at: datetime | None = None
    # Display-name enrichment added by the list endpoint (None elsewhere).
    exam_name: str | None = None
    exam_date: date | None = None
    max_score: float | None = None
    subject_name: str | None = None
    student_name: str | None = None


class PromotionCreate(BaseModel):
    student_id: str
    to_class_id: str


class PromotionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    student_id: str
    from_class_id: str
    to_class_id: str
    academic_year_id: str
    promoted_by: str | None = None
    created_at: datetime | None = None


class BulkExamResultCreate(BaseModel):
    results: list[ExamResultCreate]


class BulkPromotionCreate(BaseModel):
    student_ids: list[str]
    to_class_id: str
