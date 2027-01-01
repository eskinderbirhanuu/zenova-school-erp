from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from datetime import datetime

from app.api.v1.deps import get_current_user, get_db
from app.core.pagination import build_paginated_response, paginate
from app.core.permissions import Permission, require_permission
from app.models.academic_year import AcademicYear
from app.models.assignment import Assignment
from app.models.exam import Exam, ExamResult, ExamType
from app.models.section import Section
from app.models.student import Student
from app.models.teacher_profile import TeacherProfile
from app.models.timetable import TimetableEntry
from app.schemas.academic import (
    AcademicYearCreate,
    AcademicYearResponse,
    BulkExamResultCreate,
    BulkPromotionCreate,
    ClassGradeCreate,
    ClassGradeResponse,
    ClassGradeUpdate,
    ClassroomCreate,
    ClassroomResponse,
    ClassroomUpdate,
    ExamCreate,
    ExamResponse,
    ExamResultCreate,
    ExamResultResponse,
    ExamResultUpdate,
    ExamTypeCreate,
    ExamTypeResponse,
    ExamUpdate,
    PromotionCreate,
    PromotionResponse,
    SectionCreate,
    SectionResponse,
    SectionUpdate,
    SemesterCreate,
    SemesterResponse,
    SubjectCreate,
    SubjectResponse,
    SubjectUpdate,
    TimetableEntryCreate,
    TimetableEntryResponse,
    TimetableEntryUpdate,
)
from app.services import academic_service
from app.utils.excel import excel_response, parse_excel


def _get_current_academic_year(db: Session) -> AcademicYear | None:
    return db.query(AcademicYear).filter(AcademicYear.is_current == True).first()

router = APIRouter()

DIRECTOR_CREATE = [require_permission(Permission.STUDENT_CREATE)]
# Grade entry: the office (students.create) or the teacher who holds the class
# (grades.enter). A teacher's writes are then scoped to their own sections by
# _require_teacher_can_grade.
GRADE_WRITE = [require_permission(Permission.STUDENT_CREATE, Permission.GRADE_ENTER)]
DIRECTOR_ONLY = [require_permission(Permission.TEACHER_CREATE)]


def _scoped_exam_student_ids(db: Session, current_user) -> set[str] | None:
    """Student-id restriction for PARENT/STUDENT callers (exam results).

    Thin alias for the unified scoping helper in
    ``app.core.student_scoping`` — the single source of truth for student
    ownership across the API.

    None => staff viewer (school-wide allowed); set => only these students;
    empty set => parent/student with no authorized students.
    """
    from app.core.student_scoping import resolve_accessible_student_ids

    return resolve_accessible_student_ids(db, current_user)


@router.get("/academic-years", response_model=list[AcademicYearResponse])
def list_academic_years(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    result = academic_service.get_academic_years(db, current_user.school_id, include_deleted=include_deleted)
    return result[skip:skip + limit]


@router.post("/academic-years", response_model=AcademicYearResponse, dependencies=DIRECTOR_CREATE)
def create_academic_year(data: AcademicYearCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_academic_year(db, current_user.school_id, data, current_user.id)


@router.patch("/academic-years/{year_id}/set-current", response_model=AcademicYearResponse, dependencies=DIRECTOR_ONLY)
def set_current_year(year_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.set_current_academic_year(db, year_id, current_user.school_id, current_user.id)


@router.post("/semesters", response_model=SemesterResponse, dependencies=DIRECTOR_CREATE)
def create_semester(data: SemesterCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_semester(db, current_user.school_id, data, current_user.id)


@router.get("/semesters", response_model=list[SemesterResponse])
def list_semesters(
    academic_year_id: str = Query(...),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    result = academic_service.get_semesters(db, current_user.school_id, academic_year_id, include_deleted=include_deleted)
    return result[skip:skip + limit]


@router.post("/classes", response_model=ClassGradeResponse, dependencies=DIRECTOR_CREATE)
def create_class(data: ClassGradeCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_class_grade(db, current_user.school_id, data, current_user.id)


@router.get("/classes", response_model=list[ClassGradeResponse])
def list_classes(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    result = academic_service.get_classes(db, current_user.school_id, include_deleted=include_deleted)
    return result[skip:skip + limit]


@router.patch("/classes/{class_id}", response_model=ClassGradeResponse, dependencies=DIRECTOR_CREATE)
def update_class(class_id: str, data: ClassGradeUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.update_class_grade(db, class_id, data, current_user.id, current_user.school_id)


@router.delete("/classes/{class_id}", dependencies=DIRECTOR_CREATE)
def delete_class(class_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    academic_service.delete_class_grade(db, class_id, current_user.id, current_user.school_id)
    return {"message": "Class deleted"}


@router.post("/sections", response_model=SectionResponse, dependencies=DIRECTOR_CREATE)
def create_section(data: SectionCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_section(db, current_user.school_id, data, current_user.id)


@router.get("/sections", response_model=list[SectionResponse])
def list_sections(
    class_id: str = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """List sections; ``class_id`` optional since §10.32 (without it, the
    newest ``limit`` sections for the school are returned — portal callers
    that list across classes were getting a guaranteed 422)."""
    include_deleted = current_user.can_include_deleted()
    result = academic_service.get_sections(db, current_user.school_id, class_id, include_deleted=include_deleted)
    return result[skip:skip + limit]


@router.patch("/sections/{section_id}", response_model=SectionResponse, dependencies=DIRECTOR_CREATE)
def update_section(section_id: str, data: SectionUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.update_section(db, section_id, data, current_user.id, current_user.school_id)


@router.delete("/sections/{section_id}", dependencies=DIRECTOR_CREATE)
def delete_section(section_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    academic_service.delete_section(db, section_id, current_user.id, current_user.school_id)
    return {"message": "Section deleted"}


@router.post("/subjects", response_model=SubjectResponse, dependencies=DIRECTOR_CREATE)
def create_subject(data: SubjectCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_subject(db, current_user.school_id, data, current_user.id)


@router.get("/subjects", response_model=list[SubjectResponse])
def list_subjects(
    class_id: str | None = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    result = academic_service.get_subjects(db, current_user.school_id, class_id, include_deleted=include_deleted)
    return result[skip:skip + limit]


@router.patch("/subjects/{subject_id}", response_model=SubjectResponse, dependencies=DIRECTOR_CREATE)
def update_subject(subject_id: str, data: SubjectUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.update_subject(db, subject_id, data, current_user.id, current_user.school_id)


@router.delete("/subjects/{subject_id}", dependencies=DIRECTOR_CREATE)
def delete_subject(subject_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    academic_service.delete_subject(db, subject_id, current_user.id, current_user.school_id)
    return {"message": "Subject deleted"}


@router.post("/classrooms", response_model=ClassroomResponse, dependencies=DIRECTOR_CREATE)
def create_classroom(data: ClassroomCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_classroom(db, current_user.school_id, data, current_user.id)


@router.get("/classrooms", response_model=list[ClassroomResponse])
def list_classrooms(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    result = academic_service.get_classrooms(db, current_user.school_id, include_deleted=include_deleted)
    return result[skip:skip + limit]


@router.patch("/classrooms/{classroom_id}", response_model=ClassroomResponse, dependencies=DIRECTOR_CREATE)
def update_classroom(classroom_id: str, data: ClassroomUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.update_classroom(db, classroom_id, data, current_user.id, current_user.school_id)


@router.delete("/classrooms/{classroom_id}", dependencies=DIRECTOR_CREATE)
def delete_classroom(classroom_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    academic_service.delete_classroom(db, classroom_id, current_user.id, current_user.school_id)
    return {"message": "Classroom deleted"}


@router.post("/timetable", response_model=TimetableEntryResponse, dependencies=DIRECTOR_CREATE)
def create_timetable_entry(data: TimetableEntryCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_timetable_entry(db, current_user.school_id, data, current_user.id)


@router.patch("/timetable/{entry_id}", response_model=TimetableEntryResponse, dependencies=DIRECTOR_CREATE)
def update_timetable_entry(entry_id: str, data: TimetableEntryUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.update_timetable_entry(db, entry_id, data, current_user.id, current_user.school_id)


@router.delete("/timetable/{entry_id}", dependencies=DIRECTOR_CREATE)
def delete_timetable_entry(entry_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    academic_service.delete_timetable_entry(db, entry_id, current_user.id, current_user.school_id)
    return {"message": "Timetable entry deleted"}


@router.get("/timetable", response_model=list[TimetableEntryResponse])
def get_timetable(
    section_id: str = Query(...),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    result = academic_service.get_timetable(db, current_user.school_id, section_id, include_deleted=include_deleted)
    return result[skip:skip + limit]


@router.get("/timetable/by-teacher", response_model=list[TimetableEntryResponse])
def get_teacher_timetable(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """The caller's own weekly timetable, enriched with subject names.

    §10.32: a teacher without a TeacherProfile row now gets an empty list
    instead of a 404 — the portal dashboard treats "no timetable" as honest
    empty state, not an error. admin/director fallback preserved.
    """
    tp = db.query(TeacherProfile).filter(TeacherProfile.user_id == current_user.id).first()
    teacher_id = tp.id if tp else None
    if not teacher_id:
        if current_user.role and current_user.role.name in ("ADMIN", "DIRECTOR"):
            teacher_id = current_user.id
        else:
            return []
    rows = db.query(TimetableEntry).filter(
        TimetableEntry.school_id == current_user.school_id,
        TimetableEntry.teacher_id == teacher_id,
    ).order_by(TimetableEntry.day_of_week, TimetableEntry.start_time).all()
    if not rows:
        return []
    from app.models.subject import Subject

    subject_ids = {r.subject_id for r in rows}
    subjects = {
        s.id: s.name
        for s in db.query(Subject).filter(Subject.id.in_(subject_ids)).all()
    }
    return [
        {
            "id": r.id,
            "day_of_week": r.day_of_week,
            "start_time": r.start_time,
            "end_time": r.end_time,
            "subject_id": r.subject_id,
            "teacher_id": r.teacher_id,
            "section_id": r.section_id,
            "classroom_id": r.classroom_id,
            "created_at": r.created_at,
            "subject_name": subjects.get(r.subject_id),
        }
        for r in rows
    ]


@router.post("/timetable/check-conflicts")
def check_conflicts(
    data: TimetableEntryCreate, db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    conflicts = academic_service.check_timetable_conflicts(
        db, current_user.school_id, data.day_of_week,
        data.start_time, data.end_time,
        teacher_id=data.teacher_id, section_id=data.section_id,
        classroom_id=data.classroom_id,
    )
    return {"conflicts": conflicts}


@router.post("/exam-types", response_model=ExamTypeResponse, dependencies=DIRECTOR_CREATE)
def create_exam_type(data: ExamTypeCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_exam_type(db, current_user.school_id, data, current_user.id)


@router.get("/exam-types")
def list_exam_types(
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user=Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    q = db.query(ExamType).filter(ExamType.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    q = q.order_by(ExamType.name)
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    items = paginated_q.all()
    return build_paginated_response(
        items=[ExamTypeResponse.model_validate(et) for et in items],
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.post("/exams", response_model=ExamResponse, dependencies=DIRECTOR_ONLY)
def create_exam(data: ExamCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.create_exam(db, current_user.school_id, data, current_user.id)


@router.patch("/exams/{exam_id}", response_model=ExamResponse, dependencies=DIRECTOR_CREATE)
def update_exam(exam_id: str, data: ExamUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.update_exam(db, exam_id, data, current_user.id, current_user.school_id)


@router.get("/exams", response_model=list[ExamResponse])
def list_exams(
    class_id: str = Query(None), subject_id: str = Query(None),
    semester_id: str = Query(None), db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    include_deleted = current_user.can_include_deleted()
    exams = academic_service.get_exams(db, current_user.school_id, class_id, subject_id, semester_id, include_deleted=include_deleted)
    return _enrich_exams(db, exams)


def _enrich_exams(db: Session, exams: list) -> list[dict]:
    """Attach exam-type/subject/class display names to Exam rows.

    Same rationale as ``_enrich_exam_results``: the /academic/exams table renders
    Type/Subject/Class, and the exporter/teacher views benefit too. Dict rows
    satisfy ``ExamResponse`` (the enriched fields are Optional).
    """
    if not exams:
        return []
    # Function-local imports mirror the §10.32 Subject fix — these models are not
    # imported at module scope to keep this router's import graph lean.
    from app.models.class_ import ClassGrade
    from app.models.subject import Subject

    type_ids = {e.exam_type_id for e in exams if e.exam_type_id}
    subject_ids = {e.subject_id for e in exams if e.subject_id}
    class_ids = {e.class_id for e in exams if e.class_id}
    types = (
        {t.id: t for t in db.query(ExamType).filter(ExamType.id.in_(type_ids)).all()}
        if type_ids else {}
    )
    subjects = (
        {s.id: s for s in db.query(Subject).filter(Subject.id.in_(subject_ids)).all()}
        if subject_ids else {}
    )
    classes = (
        {c.id: c for c in db.query(ClassGrade).filter(ClassGrade.id.in_(class_ids)).all()}
        if class_ids else {}
    )
    return [
        {
            "id": e.id,
            "name": e.name,
            "exam_type_id": e.exam_type_id,
            "subject_id": e.subject_id,
            "class_id": e.class_id,
            "semester_id": e.semester_id,
            "exam_date": e.exam_date,
            "max_score": e.max_score,
            "created_at": e.created_at,
            "exam_type_name": types[e.exam_type_id].name if e.exam_type_id in types else None,
            "subject_name": subjects[e.subject_id].name if e.subject_id in subjects else None,
            "class_name": classes[e.class_id].name if e.class_id in classes else None,
        }
        for e in exams
    ]


def _require_teacher_can_grade(db: Session, current_user, student_id: str) -> None:
    """A teacher may only write results for students in their own sections."""
    role = getattr(getattr(current_user, "role", None), "name", None)
    if role != "TEACHER":
        return
    from app.services.viewer_scope import build_viewer, teacher_section_ids

    allowed = teacher_section_ids(db, build_viewer(db, current_user))
    student = db.query(Student).filter(
        Student.id == student_id,
        Student.school_id == current_user.school_id,
    ).first()
    if student is None or student.section_id not in allowed:
        raise HTTPException(status_code=404, detail="Student not found")


@router.post("/exam-results", response_model=ExamResultResponse, dependencies=GRADE_WRITE)
def create_exam_result(data: ExamResultCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    _require_teacher_can_grade(db, current_user, data.student_id)
    return academic_service.create_exam_result(db, current_user.school_id, data, current_user.id)


@router.patch("/exam-results/{result_id}", response_model=ExamResultResponse, dependencies=GRADE_WRITE)
def update_exam_result(result_id: str, data: ExamResultUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    existing = db.query(ExamResult).filter(
        ExamResult.id == result_id,
        ExamResult.school_id == current_user.school_id,
    ).first()
    if existing is not None:
        _require_teacher_can_grade(db, current_user, existing.student_id)
    return academic_service.update_exam_result(db, result_id, data, current_user.id, current_user.school_id)


@router.get("/exam-results", response_model=list[ExamResultResponse])
def list_exam_results(
    exam_id: str = Query(None), limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db), current_user=Depends(get_current_user),
):
    """List exam results, optionally scoped to one exam.

    ``exam_id`` was mandatory, which 422'd every caller that lists results
    across exams (parent/student/teacher portal pages pass only ``limit``).
    Without ``exam_id`` the newest ``limit`` results for the school are
    returned; PARENT/STUDENT callers remain scoped to their own students
    regardless. Name fields are enriched per row for direct portal display.
    """
    if exam_id:
        results = academic_service.get_exam_results(
            db, current_user.school_id, exam_id,
            include_deleted=current_user.can_include_deleted(),
        )
    else:
        q = db.query(ExamResult).filter(ExamResult.school_id == current_user.school_id)
        if not current_user.can_include_deleted():
            q = q.execution_options(include_deleted=False)
        results = q.order_by(ExamResult.created_at.desc().nullslast()).limit(limit).all()
    # Parent/Student callers see results only for their own children/self.
    allowed = _scoped_exam_student_ids(db, current_user)
    if allowed is not None:
        results = [r for r in results if r.student_id in allowed]
    return _enrich_exam_results(db, results)


def _enrich_exam_results(db: Session, results: list) -> list[dict]:
    """Attach exam/subject/student display names to ExamResult rows.

    ``ExamResultResponse`` is schema-driven (from_attributes on the ORM row);
    extra keys for fields not present on the model were silently dropped, so
    portal pages received ids only. Dict rows with the name fields joined in
    satisfy the same response model (all enriched fields are Optional).
    """
    if not results:
        return []
    exam_ids = {r.exam_id for r in results}
    student_ids = {r.student_id for r in results}
    exams = {e.id: e for e in db.query(Exam).filter(Exam.id.in_(exam_ids)).all()}
    from app.models.subject import Subject

    subject_ids = {e.subject_id for e in exams.values() if e.subject_id}
    subjects = (
        {s.id: s for s in db.query(Subject).filter(Subject.id.in_(subject_ids)).all()}
        if subject_ids else {}
    )
    students = {
        s.id: s
        for s in db.query(Student).filter(Student.id.in_(student_ids)).all()
    }
    out = []
    for r in results:
        exam = exams.get(r.exam_id)
        subject = subjects.get(exam.subject_id) if exam else None
        student = students.get(r.student_id)
        out.append({
            "id": r.id,
            "exam_id": r.exam_id,
            "student_id": r.student_id,
            "score": r.score,
            "grade": r.grade,
            "remarks": r.remarks,
            "entered_by": r.entered_by,
            "created_at": r.created_at,
            "exam_name": exam.name if exam else None,
            "exam_date": exam.exam_date if exam else None,
            "max_score": exam.max_score if exam else None,
            "subject_name": subject.name if subject else None,
            "student_name": (
                f"{student.first_name} {student.last_name}" if student else None
            ),
        })
    return out


@router.get("/exam-results/marksheet")
def marksheet_view(
    subject_id: str = Query(...), section_id: str = Query(...),
    db: Session = Depends(get_db), current_user=Depends(get_current_user),
):
    section = db.query(Section).filter(Section.id == section_id, Section.school_id == current_user.school_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    students = db.query(Student).filter(
        Student.section_id == section_id, Student.school_id == current_user.school_id
    ).order_by(Student.first_name).all()

    # Parent/Student callers may only see marks of their own children/self.
    allowed = _scoped_exam_student_ids(db, current_user)
    if allowed is not None:
        students = [s for s in students if s.id in allowed]

    exams = db.query(Exam).filter(
        Exam.subject_id == subject_id, Exam.school_id == current_user.school_id
    ).order_by(Exam.exam_date).all()
    exam_ids = [e.id for e in exams]

    results = db.query(ExamResult).filter(
        ExamResult.exam_id.in_(exam_ids),
        ExamResult.school_id == current_user.school_id,
    ).all() if exam_ids else []

    result_map: dict[str, dict[str, float]] = {}
    for r in results:
        if r.student_id not in result_map:
            result_map[r.student_id] = {}
        result_map[r.student_id][r.exam_id] = float(r.score) if r.score else 0

    students_data = []
    for s in students:
        student_results = {}
        total = 0
        count = 0
        for e in exams:
            score = result_map.get(s.id, {}).get(e.id)
            student_results[e.id] = score
            if score is not None:
                total += score
                count += 1
        students_data.append({
            "id": s.id,
            "student_id": s.student_id,
            "full_name": f"{s.first_name} {s.middle_name or ''} {s.last_name}".strip(),
            "results": student_results,
            "average": round(total / count, 1) if count > 0 else None,
        })

    return {
        "subject_id": subject_id,
        "section_id": section_id,
        "section_name": section.name,
        "exams": [{"id": e.id, "name": e.name, "max_score": float(e.max_score) if e.max_score else 100, "exam_date": str(e.exam_date) if e.exam_date else None} for e in exams],
        "students": students_data,
    }


@router.post("/promotions", response_model=PromotionResponse, dependencies=DIRECTOR_CREATE)
def promote_student(data: PromotionCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    year = _get_current_academic_year(db)
    academic_year_id = year.id if year else None
    return academic_service.promote_student(db, current_user.school_id, data.student_id, data.to_class_id, academic_year_id, current_user.id)


@router.get("/promotions", response_model=list[PromotionResponse])
def get_promotions(student_id: str = Query(...), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return academic_service.get_promotion_history(db, current_user.school_id, student_id)


@router.post("/exam-results/bulk", dependencies=DIRECTOR_CREATE)
def bulk_create_exam_results(data: BulkExamResultCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    results = academic_service.bulk_create_exam_results(db, current_user.school_id, data.results, current_user.id)
    return {"message": f"{len(results)} results recorded", "count": len(results)}


@router.post("/promotions/bulk", dependencies=DIRECTOR_CREATE)
def bulk_promote_students(data: BulkPromotionCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    year = _get_current_academic_year(db)
    academic_year_id = year.id if year else None
    promoted = academic_service.bulk_promote_students(db, data.student_ids, data.to_class_id, academic_year_id, current_user.id, current_user.school_id)
    return {"message": f"{len(promoted)} students promoted", "count": len(promoted)}


@router.post("/exam-results/import-excel", dependencies=DIRECTOR_CREATE)
def import_exam_results_excel(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    data = parse_excel(file)
    results = []
    exam_max_scores: dict[str, float] = {}
    for row in data:
        exam_id = row.get("exam_id")
        student_id = row.get("student_id")
        score = row.get("score")
        if not exam_id or not student_id:
            continue
        if exam_id not in exam_max_scores:
            exam = db.query(Exam).filter(Exam.id == exam_id).first()
            exam_max_scores[exam_id] = float(exam.max_score) if exam and exam.max_score else 100
        max_score = exam_max_scores[exam_id]
        try:
            score_val = float(score) if score else 0
        except ValueError:
            score_val = 0
        if score_val < 0 or score_val > max_score:
            continue
        results.append(ExamResultCreate(exam_id=exam_id, student_id=student_id, score=score_val, remarks=row.get("remarks")))
    created = academic_service.bulk_create_exam_results(db, current_user.school_id, results, current_user.id)
    return {"message": f"{len(created)} results imported", "count": len(created)}


@router.get("/exam-results/export-excel")
def export_exam_results_excel(
    exam_id: str = Query(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    results = academic_service.get_exam_results(db, current_user.school_id, exam_id)
    exam = db.query(Exam).filter(Exam.id == exam_id, Exam.school_id == current_user.school_id).first()

    # Batch-load student names to avoid N+1 queries
    student_ids = {r.student_id for r in results if r.student_id}
    students = db.query(Student).filter(Student.id.in_(student_ids)).all() if student_ids else []
    student_map = {s.id: f"{s.first_name} {s.last_name}" for s in students}

    headers = ["Student ID", "Student Name", "Score", "Remarks"]
    rows = []
    for r in results:
        name = student_map.get(r.student_id, r.student_id)
        rows.append([r.student_id, name, r.score, r.remarks or ""])
    filename = f"exam_results_{exam.name if exam else exam_id}.xlsx"
    return excel_response(headers, rows, filename)


@router.get("/assignments")
def list_assignments(section_id: str = Query(None), skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200),
                     db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    q = db.query(Assignment).filter(Assignment.school_id == current_user.school_id)
    if section_id:
        q = q.filter(Assignment.section_id == section_id)
    total = q.count()
    assignments = q.order_by(Assignment.created_at.desc()).offset(skip).limit(limit).all()
    return {
        "total": total,
        "data": [{
            "id": a.id, "title": a.title, "subject": a.subject_name,
            "due_date": a.due_date.isoformat() if a.due_date else None,
            "status": a.status, "grade": None,
        } for a in assignments],
        "skip": skip, "limit": limit,
    }
