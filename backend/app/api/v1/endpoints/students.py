import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.student import (
    StudentCreate, StudentUpdate, StudentResponse, TransferRequest, PromoteRequest,
)
from app.schemas.student_document import StudentDocumentResponse, StudentDocumentCreate
from app.services import student_service, qr_service, nfc_service
from app.api.v1.deps import get_current_user, require_licensed_feature
from app.core.permissions import require_permission, Permission
from app.core.pagination import paginate, build_paginated_response
from app.models.user import User
from app.models.student import Student
from app.models.student_document import StudentDocument
from app.models.report_card import PromotionRecord
from app.utils.excel import parse_excel, excel_response

router = APIRouter(tags=["students"])


@router.post("/students", response_model=StudentResponse, status_code=status.HTTP_201_CREATED)
def create_student(
    data: StudentCreate,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_CREATE),
):
    """Register a new student (REGISTRAR only)"""
    from app.services import id_service
    # Tenant scoping: a body-provided school_id is honored only for SUPER_ADMIN;
    # every other caller is pinned to their own tenant to prevent cross-tenant creation.
    school_id = (data.school_id if current_user.is_superuser else None) or current_user.school_id
    # Non-superusers may not move records into a branch outside their school.
    branch_id = (data.branch_id if current_user.is_superuser else None) or current_user.branch_id
    student_id = id_service.generate_id(db, "student", school_id)
    student = student_service.create_student(
        db=db,
        student_id=student_id,
        first_name=data.first_name,
        middle_name=data.middle_name,
        last_name=data.last_name,
        gender=data.gender,
        date_of_birth=data.date_of_birth,
        admission_date=data.admission_date,
        grade_id=data.grade_id,
        section_id=data.section_id,
        stream=data.stream,
        medical_notes=data.medical_notes,
        academic_year_id=data.academic_year_id,
        address=data.address,
        nationality=data.nationality,
        blood_group=data.blood_group,
        photo_url=data.photo_url,
        emergency_contact=data.emergency_contact,
        school_id=school_id,
        branch_id=branch_id,
        registered_by=current_user.id,
    )
    return StudentResponse.model_validate(student)


@router.get("/students")
def list_students(
    query: str | None = Query(None),
    grade_id: str | None = None,
    section_id: str | None = None,
    status: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List/search students with pagination"""
    include_deleted = current_user.can_include_deleted()
    q = db.query(Student).filter(Student.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if query:
        like = f"%{query}%"
        q = q.filter(db.or_(
            Student.student_id.ilike(like),
            Student.first_name.ilike(like),
            Student.middle_name.ilike(like),
            Student.last_name.ilike(like),
        ))
    if grade_id:
        q = q.filter(Student.grade_id == grade_id)
    if section_id:
        q = q.filter(Student.section_id == section_id)
    if status:
        q = q.filter(Student.status == status)
    q = q.order_by(Student.created_at.desc())
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    items = paginated_q.all()
    return build_paginated_response(
        items=[StudentResponse.model_validate(s) for s in items],
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.get("/students/me")
def get_my_student_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The signed-in student's own profile + QR uuid (digital ID card).

    Read-only self-service: returns ONLY the record linked to this account
    (tenant-scoped), never another student's data. The QR uuid is included so
    the student portal can render their digital ID without extra permissions.
    """
    student = db.query(Student).filter(
        Student.user_id == current_user.id,
        Student.school_id == current_user.school_id,
    ).first()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No student profile is linked to this account")
    qr = qr_service.get_qr_by_reference(db, "student", student.id, current_user.school_id)
    data = StudentResponse.model_validate(student).model_dump(mode="json")
    data["qr_uuid"] = qr.uuid if qr else None
    return data


@router.post("/students/me/qr")
def create_my_student_qr(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _licensed: None = Depends(require_licensed_feature("qr")),
):
    """Self-service digital ID: reuse the student's existing active QR, else create one.

    License-gated like every other QR surface; scoped to the caller's own record.
    """
    student = db.query(Student).filter(
        Student.user_id == current_user.id,
        Student.school_id == current_user.school_id,
    ).first()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No student profile is linked to this account")
    existing = qr_service.get_qr_by_reference(db, "student", student.id, current_user.school_id)
    if existing and existing.is_active:
        return {"uuid": existing.uuid, "reference_type": existing.reference_type, "reference_id": existing.reference_id, "reused": True}
    qr = qr_service.generate_qr(db, "student", student.id, student.school_id, student.branch_id, user_id=current_user.id)
    return {"uuid": qr.uuid, "reference_type": qr.reference_type, "reference_id": qr.reference_id, "reused": False}


@router.get("/students/{student_id}", response_model=StudentResponse)
def get_student(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    include_deleted = current_user.can_include_deleted()
    student = student_service.get_student(db, student_id, school_id=current_user.school_id, include_deleted=include_deleted)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return StudentResponse.model_validate(student)


@router.get("/students/{student_id}/guardians")
def list_student_guardians(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_VIEW),
):
    """Guardian directory for one student — teacher/director messaging picker.

    Returns names, relationship, and the guardian portal email (if linked).
    """
    from app.models.parent import Parent
    from app.models.parent_student_link import ParentStudentLink

    student = student_service.get_student(db, student_id, school_id=current_user.school_id, include_deleted=current_user.can_include_deleted())
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")

    links = db.query(ParentStudentLink).filter(
        ParentStudentLink.student_id == student_id,
        ParentStudentLink.deleted_at.is_(None),
    ).all()
    parent_ids = [l.parent_id for l in links]
    if not parent_ids:
        return {"student": {"id": student.id, "full_name": f"{student.first_name} {student.middle_name or ''} {student.last_name}".strip()}, "guardians": []}

    parents = db.query(Parent).filter(Parent.id.in_(parent_ids), Parent.deleted_at.is_(None)).all()
    rel_map = {l.parent_id: l.relationship for l in links}
    user_ids = [p.user_id for p in parents if p.user_id]
    users = {}
    if user_ids:
        users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()}

    return {
        "student": {"id": student.id, "full_name": f"{student.first_name} {student.middle_name or ''} {student.last_name}".strip()},
        "guardians": [
            {
                "id": p.id,
                "full_name": p.full_name,
                "relationship": rel_map.get(p.id),
                "email": users[p.user_id].email if p.user_id and p.user_id in users else None,
            }
            for p in parents
        ],
    }


@router.patch("/students/{student_id}", response_model=StudentResponse)
def update_student(
    student_id: str,
    data: StudentUpdate,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_EDIT),
):
    student = student_service.update_student(db, student_id, data.model_dump(exclude_none=True), school_id=current_user.school_id, user_id=current_user.id, include_deleted=True)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return StudentResponse.model_validate(student)


@router.delete("/students/{student_id}")
def delete_student(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_DELETE),
):
    deleted = student_service.delete_student(db, student_id, school_id=current_user.school_id, user_id=current_user.id, include_deleted=True)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return {"message": "Student deleted successfully"}


@router.post("/students/{student_id}/transfer", response_model=StudentResponse)
def transfer_student(
    student_id: str,
    data: TransferRequest,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_EDIT),
):
    student = student_service.transfer_student(db, student_id, data.grade_id, data.section_id, data.reason, school_id=current_user.school_id, user_id=current_user.id, include_deleted=True)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return StudentResponse.model_validate(student)


@router.post("/students/{student_id}/promote", response_model=StudentResponse)
def promote_student(
    student_id: str,
    data: PromoteRequest,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_EDIT),
):
    student = student_service.promote_student(db, student_id, data.to_grade_id, data.academic_year_id, school_id=current_user.school_id, user_id=current_user.id, include_deleted=True)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    return StudentResponse.model_validate(student)


@router.post("/students/{student_id}/generate-qr")
def generate_student_qr(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_EDIT),
):
    student = student_service.get_student(db, student_id, school_id=current_user.school_id, include_deleted=True)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    qr = qr_service.generate_qr(db, "student", student.id, student.school_id, student.branch_id, user_id=current_user.id)
    return {"uuid": qr.uuid, "reference_type": qr.reference_type, "reference_id": qr.reference_id}


@router.post("/students/{student_id}/assign-nfc")
def assign_student_nfc(
    student_id: str,
    card_uid: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_EDIT),
):
    student = student_service.get_student(db, student_id, school_id=current_user.school_id, include_deleted=True)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    try:
        nfc = nfc_service.assign_nfc(db, card_uid, "student", student.id, student.school_id, current_user.id)
        return {"card_uid": nfc.card_uid, "status": nfc.status, "reference_id": nfc.reference_id}
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))


@router.post("/students/bulk-import", status_code=status.HTTP_201_CREATED)
def bulk_import_students(
    data: list[dict],
    dry_run: bool = False,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_CREATE),
    _: None = Depends(require_licensed_feature("import")),
):
    # Tenant scoping: non-superusers import into their own school only; a body
    # school_id is forced to the caller's tenant to prevent cross-tenant creation.
    forced_school_id = current_user.school_id
    for d in data:
        if current_user.is_superuser and d.get("school_id"):
            forced_school_id = d["school_id"]
        d["school_id"] = forced_school_id
    result = student_service.bulk_create_students(
        db, data,
        id_school_id=forced_school_id,
        registered_by=current_user.id,
        branch_id=current_user.branch_id,
        dry_run=dry_run,
    )
    created = result["created"]
    errors = result["errors"]
    failed = len(errors)
    if result.get("dry_run"):
        return {
            "message": f"Validation complete: {result.get('would_create', 0)} row(s) would import, {failed} row(s) failed",
            "count": 0,
            "imported": 0,
            "would_create": result.get("would_create", 0),
            "failed": failed,
            "errors": errors,
            "error_details": result.get("error_details", []),
            "dry_run": True,
        }
    message = f"{len(created)} students imported"
    if errors:
        message += f", {failed} row(s) failed"
        message += f": {errors[0]}"
        if len(errors) > 1:
            message += f" (+{len(errors) - 1} more)"
    return {
        "message": message,
        "count": len(created),
        "imported": len(created),
        "failed": failed,
        "errors": errors,
        "error_details": result.get("error_details", []),
    }


@router.get("/students/import-template")
def students_import_template(
    current_user: User = require_permission(Permission.STUDENT_CREATE),
):
    """Downloadable Excel template for bulk student import (headers + sample rows)."""
    headers = ["first_name", "middle_name", "last_name", "gender", "date_of_birth",
               "grade_id", "section_id", "academic_year_id", "nationality", "blood_group",
               "address", "stream", "emergency_contact", "medical_notes", "admission_date"]
    rows = [
        ["Abebe", "Kebede", "Tadesse", "male", "2012-05-15", "", "", "",
         "Ethiopian", "O+", "Addis Ababa", "natural", "+251911000000", "", ""],
        ["Sara", "", "Girma", "female", "2013-01-20", "", "", "",
         "Ethiopian", "A+", "Adama", "social", "+251922000000", "", ""],
    ]
    return excel_response(headers, rows, "student_import_template.xlsx")


@router.post("/students/import-excel", status_code=status.HTTP_201_CREATED)
def import_students_excel(
    file: UploadFile = File(...),
    dry_run: bool = False,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_CREATE),
    _: None = Depends(require_licensed_feature("import")),
):
    data = parse_excel(file)
    forced_school_id = current_user.school_id
    for d in data:
        if current_user.is_superuser and d.get("school_id"):
            forced_school_id = d["school_id"]
        d["school_id"] = forced_school_id
    result = student_service.bulk_create_students(
        db, data,
        id_school_id=forced_school_id,
        registered_by=current_user.id,
        branch_id=current_user.branch_id,
        dry_run=dry_run,
    )
    created = result["created"]
    errors = result["errors"]
    failed = len(errors)
    if result.get("dry_run"):
        return {
            "message": f"Validation complete: {result.get('would_create', 0)} row(s) would import, {failed} row(s) failed",
            "count": 0,
            "imported": 0,
            "would_create": result.get("would_create", 0),
            "failed": failed,
            "errors": errors,
            "error_details": result.get("error_details", []),
            "dry_run": True,
        }
    message = f"{len(created)} students imported"
    if errors:
        message += f", {failed} row(s) failed"
        message += f": {errors[0]}"
        if len(errors) > 1:
            message += f" (+{len(errors) - 1} more)"
    return {
        "message": message,
        "count": len(created),
        "imported": len(created),
        "failed": failed,
        "errors": errors,
        "error_details": result.get("error_details", []),
    }


@router.get("/students/export-excel")
def export_students_excel(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_VIEW),
):
    include_deleted = current_user.can_include_deleted()
    students = student_service.search_students(db, school_id=current_user.school_id, limit=5000, include_deleted=include_deleted)
    headers = ["student_id", "first_name", "middle_name", "last_name", "gender", "date_of_birth",
               "grade_id", "section_id", "status", "address", "nationality", "blood_group",
               "emergency_contact", "admission_date", "stream", "medical_notes"]
    rows = []
    for s in students:
        rows.append([
            s.student_id, s.first_name, s.middle_name or "", s.last_name, s.gender,
            str(s.date_of_birth) if s.date_of_birth else "", s.grade_id or "", s.section_id or "",
            s.status, s.address or "", s.nationality or "", s.blood_group or "",
            s.emergency_contact or "", str(s.admission_date) if s.admission_date else "",
            s.stream or "", s.medical_notes or "",
        ])
    return excel_response(headers, rows, "students.xlsx")


@router.get("/students/{student_id}/transcript")
def student_transcript(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_VIEW),
):
    from app.models.class_ import ClassGrade
    from app.models.subject import Subject
    from app.models.exam import Exam, ExamResult
    from app.models.academic_year import AcademicYear, Semester
    from app.utils.grading import compute_grade as _compute_grade

    student = db.query(Student).filter(
        Student.id == student_id,
        Student.school_id == current_user.school_id,
    ).execution_options(include_deleted=True).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    class_ = db.query(ClassGrade).filter(ClassGrade.id == student.grade_id).first()
    promotion_history = db.query(PromotionRecord).filter(
        PromotionRecord.student_id == student_id,
    ).order_by(PromotionRecord.created_at.asc()).all()

    # Batch-load class grades to avoid N+1 queries
    class_ids = {pr.to_class_id for pr in promotion_history if pr.to_class_id}
    classes = db.query(ClassGrade).filter(ClassGrade.id.in_(class_ids)).all() if class_ids else []
    class_map = {c.id: c.name for c in classes}

    grade_history = []
    if promotion_history:
        for pr in promotion_history:
            name = class_map.get(pr.to_class_id)
            if name:
                grade_history.append(name)

    all_semesters = db.query(Semester).join(AcademicYear).filter(
        AcademicYear.school_id == current_user.school_id,
    ).order_by(AcademicYear.start_date, Semester.start_date).all()

    semesters_data = []
    overall_total_pct = 0
    overall_count = 0

    # Batch-load all exams for all semesters to avoid N+1 queries
    semester_ids = [sem.id for sem in all_semesters]
    all_exams = db.query(Exam).filter(
        Exam.semester_id.in_(semester_ids),
        Exam.class_id == student.grade_id,
        Exam.school_id == current_user.school_id,
    ).all() if semester_ids else []

    # Group exams by semester_id
    exams_by_semester = {}
    for e in all_exams:
        exams_by_semester.setdefault(e.semester_id, []).append(e)

    all_exam_ids = []
    for exams in exams_by_semester.values():
        all_exam_ids.extend(e.id for e in exams)
    all_results = db.query(ExamResult).filter(
        ExamResult.student_id == student_id,
        ExamResult.exam_id.in_(all_exam_ids),
    ).all() if all_exam_ids else []
    results_by_exam = {}
    for r in all_results:
        results_by_exam.setdefault(r.exam_id, []).append(r)

    all_subject_ids = set()
    for sem in all_semesters:
        for e in exams_by_semester.get(sem.id, []):
            if e.subject_id:
                all_subject_ids.add(e.subject_id)
    all_subjects = db.query(Subject).filter(Subject.id.in_(list(all_subject_ids))).all() if all_subject_ids else []
    subject_name_map = {s.id: s.name for s in all_subjects}

    for sem in all_semesters:
        exams = exams_by_semester.get(sem.id, [])
        if not exams:
            continue

        result_map = {}
        for e in exams:
            for r in results_by_exam.get(e.id, []):
                if e.subject_id:
                    result_map.setdefault(e.subject_id, []).append({
                        "exam_name": e.name,
                        "score": float(r.score) if r.score else 0,
                        "max_score": float(e.max_score) if e.max_score else 100,
                        "grade": r.grade,
                    })

        if not result_map:
            continue

        subject_grades = []
        sem_total = 0
        sem_count = 0
        for subj_id, scores in result_map.items():
            avg = sum(s["score"] for s in scores) / len(scores)
            max_avg = sum(s["max_score"] for s in scores) / len(scores)
            pct = round((avg / max_avg) * 100, 1) if max_avg > 0 else 0
            letter = _compute_grade(pct)
            subject_grades.append({
                "subject": subject_name_map.get(subj_id, "Unknown"),
                "average": round(avg, 1),
                "percentage": pct,
                "grade": letter,
            })
            sem_total += pct
            sem_count += 1

        sem_overall = round(sem_total / sem_count, 1) if sem_count > 0 else 0
        overall_total_pct += sem_overall
        overall_count += 1

        semesters_data.append({
            "semester_name": sem.name,
            "overall_percentage": sem_overall,
            "overall_grade": _compute_grade(sem_overall),
            "subjects": subject_grades,
        })

    return {
        "student_name": f"{student.first_name} {student.middle_name or ''} {student.last_name}".strip(),
        "student_id": student.student_id,
        "class": class_.name if class_ else "",
        "grade_history": grade_history,
        "semesters": semesters_data,
        "cumulative_average": round(overall_total_pct / overall_count, 1) if overall_count > 0 else 0,
        "cumulative_grade": _compute_grade(round(overall_total_pct / overall_count, 1)) if overall_count > 0 else "N/A",
    }


@router.get("/students/{student_id}/documents", response_model=list[StudentDocumentResponse])
def list_student_documents(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    student = db.query(Student).filter(Student.id == student_id, Student.school_id == current_user.school_id).execution_options(include_deleted=True).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    docs = db.query(StudentDocument).filter(
        StudentDocument.student_id == student_id
    ).order_by(StudentDocument.created_at.desc()).all()
    return [
        StudentDocumentResponse(
            id=str(doc.id), student_id=str(doc.student_id),
            filename=doc.filename, file_url=doc.file_url,
            file_type=doc.file_type,
            uploaded_by=str(doc.uploaded_by) if doc.uploaded_by else None,
            created_at=doc.created_at,
        )
        for doc in docs
    ]


@router.post("/students/{student_id}/documents", response_model=StudentDocumentResponse, status_code=status.HTTP_201_CREATED)
def upload_student_document(
    student_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_EDIT),
):
    student = db.query(Student).filter(Student.id == student_id, Student.school_id == current_user.school_id).execution_options(include_deleted=True).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    import os

    ALLOWED_EXTENSIONS = {"pdf", "jpg", "jpeg", "png", "gif", "webp", "doc", "docx", "xls", "xlsx", "csv", "txt"}
    ALLOWED_MIMETYPES = {
        "application/pdf", "image/jpeg", "image/png", "image/gif", "image/webp",
        "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/csv", "text/plain",
    }

    ext = file.filename.split(".")[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File extension '.{ext}' not allowed")
    if file.content_type and file.content_type not in ALLOWED_MIMETYPES:
        raise HTTPException(status_code=400, detail=f"File type '{file.content_type}' not allowed")

    # SECURITY (U-1): read at most one byte past the cap. An unbounded read() loaded the
    # whole upload into memory before the size check ran.
    MAX_FILE_SIZE = 10 * 1024 * 1024
    content = file.file.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File too large (max 10MB)")
    # SECURITY (U-2): the content must match the claimed type, not just the name.
    from app.utils.file_signature import matches_signature
    if not matches_signature(ext, content[:16]):
        raise HTTPException(status_code=400, detail="File content does not match its type")

    safe_name = f"{uuid.uuid4()}.{ext}"
    upload_dir = f"uploads/students/{student_id}"
    os.makedirs(upload_dir, exist_ok=True)
    file_path = f"{upload_dir}/{safe_name}"

    with open(file_path, "wb") as f:
        f.write(content)

    doc = StudentDocument(
        id=uuid.uuid4(),
        student_id=student_id,
        filename=file.filename,
        file_url=file_path,
        file_type=file.content_type,
        uploaded_by=current_user.id,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return StudentDocumentResponse(
        id=str(doc.id), student_id=str(doc.student_id),
        filename=doc.filename, file_url=doc.file_url,
        file_type=doc.file_type,
        uploaded_by=str(doc.uploaded_by) if doc.uploaded_by else None,
        created_at=doc.created_at,
    )


@router.delete("/students/{student_id}/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_student_document(
    student_id: str,
    doc_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_EDIT),
):
    student = db.query(Student).filter(Student.id == student_id, Student.school_id == current_user.school_id).execution_options(include_deleted=True).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    import os
    doc = db.query(StudentDocument).filter(
        StudentDocument.id == doc_id,
        StudentDocument.student_id == student_id,
    ).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    if os.path.exists(doc.file_url):
        os.remove(doc.file_url)

    doc.deleted_at = datetime.now(timezone.utc)
    db.commit()
