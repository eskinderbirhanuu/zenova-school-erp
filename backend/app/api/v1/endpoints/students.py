import csv
import io
import re
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_include_deleted, require_licensed_feature, require_staff_viewer
from app.core.constants import MAX_UPLOAD_SIZE
from app.core.pagination import build_paginated_response, paginate
from app.core.auth_deps import require_control_center_staff
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.academic_year import AcademicYear
from app.models.branch import Branch
from app.models.class_ import ClassGrade
from app.models.parent import Parent
from app.models.report_card import PromotionRecord
from app.models.section import Section
from app.models.student import Student
from app.models.student_document import StudentDocument
from app.models.user import User
from app.schemas.student import (
    PromoteRequest,
    StudentCreate,
    StudentImportRow,
    StudentResponse,
    StudentsImportEnvelope,
    StudentUpdate,
    TransferRequest,
)
from app.schemas.student_document import StudentDocumentResponse
from app.services import nfc_service, qr_service, student_service
from app.utils.excel import excel_response, parse_excel

router = APIRouter(tags=["students"])

STUDENT_IMPORT_TEMPLATE_HEADERS = [
    "student_id", "first_name", "middle_name", "last_name", "gender",
    "date_of_birth", "grade_id", "section_id", "academic_year_id",
    "parent_id", "relationship", "address", "nationality", "stream",
    "medical_notes", "blood_group", "emergency_contact", "admission_date",
]


@router.get("/students/import-template")
def download_student_import_template(
    current_user: User = require_permission(Permission.STUDENT_CREATE),
    _: None = Depends(require_licensed_feature("import")),
):
    """Download a blank template; no sample student or personal data is embedded."""
    return excel_response(
        STUDENT_IMPORT_TEMPLATE_HEADERS,
        [[""] * len(STUDENT_IMPORT_TEMPLATE_HEADERS)],
        "student_import_template.xlsx",
    )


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
        national_id=data.national_id,
        national_id_photo_url=data.national_id_photo_url,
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
    include_deleted: bool = Depends(get_include_deleted),
    # Role isolation: PARENT/STUDENT/etc. must use the scoped /parent-portal and
    # /student-portal endpoints — the full school roster is staff-only.
    _staff: User = require_staff_viewer(),
):
    """List/search students with pagination (staff with student-view permission)"""
    q = db.query(Student).filter(Student.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if query:
        like = f"%{query}%"
        q = q.filter(or_(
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


@router.get("/students/export-excel")
def export_students_excel(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_VIEW),
    include_deleted: bool = Depends(get_include_deleted),
):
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
    include_deleted: bool = Depends(get_include_deleted),
):
    student = student_service.get_student(db, student_id, school_id=current_user.school_id, include_deleted=include_deleted)
    if not student:
        # Fallback: the path value may be a business ID (STU-2026-00001)
        student = student_service.get_student_by_student_id(db, student_id, school_id=current_user.school_id, include_deleted=include_deleted)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")

    # Ownership gate: staff viewers see any student in their school; parent/
    # student accounts only their own children/self. 404 (not 403) to avoid
    # leaking record existence.
    from app.core.student_scoping import assert_student_accessible
    assert_student_accessible(db, current_user, student.id)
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
        # Fallback: the path value may be a business ID (STU-2026-00001)
        by_bid = student_service.get_student_by_student_id(db, student_id, school_id=current_user.school_id, include_deleted=True)
        if by_bid:
            student = student_service.update_student(db, by_bid.id, data.model_dump(exclude_none=True), school_id=current_user.school_id, user_id=current_user.id, include_deleted=True)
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
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("qr")),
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
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("nfc")),
):
    student = student_service.get_student(db, student_id, school_id=current_user.school_id, include_deleted=True)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
    try:
        nfc = nfc_service.assign_nfc(db, card_uid, "student", student.id, student.school_id, current_user.id)
        return {"card_uid": nfc.card_uid, "status": nfc.status, "reference_id": nfc.reference_id}
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))


def _allowed_import_user_ids(db: Session, user_ids: set[str], school_id: str | None) -> set[str]:
    """Accounts an import row may link to a student.

    An account qualifies only when it belongs to the same school, is active, is
    not a superuser, holds the STUDENT role and is not already linked to another
    student. This is the ownership validation for VER-001: without it a caller
    could bind a new student record to any user id, and the student portal
    (which resolves by ``Student.user_id``) would expose that record to them.
    """
    if not user_ids or not school_id:
        return set()
    users = db.query(User).filter(
        User.id.in_(user_ids),
        User.school_id == school_id,
        User.is_active.is_(True),
        User.is_superuser.is_(False),
    ).all()
    # Self-registered portal accounts carry role_id only (no user_roles row),
    # so accept either the primary role_id or a user_roles assignment.
    from app.models.role import Role

    student_role = db.query(Role).filter(Role.name == "STUDENT").first()
    student_accounts = {
        u.id for u in users
        if (student_role is not None and u.role_id == student_role.id)
        or any(getattr(r, "name", None) == "STUDENT" for r in (u.roles or []))
    }
    if not student_accounts:
        return set()
    linked = db.query(Student.user_id).filter(Student.user_id.in_(student_accounts)).all()
    linked_ids = {row[0] for row in linked if row and row[0]}
    return student_accounts - linked_ids


IMPORT_HEADER_ALIASES = {
    "student id": "student_id",
    "admission number": "student_id",
    "first name": "first_name",
    "middle name": "middle_name",
    "last name": "last_name",
    "date of birth": "date_of_birth",
    "grade id": "grade_id",
    "class id": "grade_id",
    "section id": "section_id",
    "academic year id": "academic_year_id",
    "parent id": "parent_id",
    "guardian id": "parent_id",
    "emergency contact": "emergency_contact",
    "blood group": "blood_group",
    "medical notes": "medical_notes",
}


def _normalize_import_headers(raw: dict) -> dict:
    normalized = {}
    for key, value in raw.items():
        if not isinstance(key, str):
            continue
        if key == "_source_row_number":
            normalized[key] = value
            continue
        header = key.strip().lower().replace("-", " ").replace("_", " ")
        normalized[IMPORT_HEADER_ALIASES.get(header, header.replace(" ", "_"))] = value
    return normalized


def _source_row_number(raw: object, fallback: int) -> int:
    if not isinstance(raw, dict):
        return fallback
    try:
        return int(raw.get("_source_row_number", fallback))
    except (TypeError, ValueError):
        return fallback


def _validate_import_rows(db: Session, rows: list, current_user: User) -> tuple[list, list[str]]:
    """Validate import rows without writing data; shared by preview and import."""
    from pydantic import ValidationError

    errors: list[str] = []
    parsed_rows: list[tuple[int, dict, str, str | None, str | None]] = []
    seen_student_ids: set[str] = set()
    seen_fingerprints: set[tuple[str, str, str, str]] = set()

    normalized_rows = []
    for position, raw_row in enumerate(rows, start=1):
        raw = _normalize_import_headers(raw_row) if isinstance(raw_row, dict) else raw_row
        source_row_number = raw.get("_source_row_number") if isinstance(raw, dict) else None
        try:
            idx = int(source_row_number) if source_row_number is not None else position
        except (TypeError, ValueError):
            idx = position
        normalized_rows.append((idx, raw))

    for idx, raw in normalized_rows:
        if not isinstance(raw, dict):
            errors.append(f"Row {idx}: each row must be an object")
            continue
        school_id = current_user.school_id
        if current_user.is_superuser and raw.get("school_id"):
            school_id = str(raw["school_id"])
        if not school_id:
            errors.append(f"Row {idx}: school_id is required for a superuser import")
            continue
        try:
            parsed = StudentImportRow.model_validate(raw)
        except ValidationError as exc:
            first = exc.errors()[0]
            field = ".".join(str(part) for part in first.get("loc", ())) or "row"
            errors.append(f"Row {idx}: {field}: {first.get('msg', 'invalid value')}")
            continue
        data = parsed.model_dump(exclude_none=True)
        parent_ref = data.pop("parent_id", None)
        relationship = data.pop("relationship", None)
        data["school_id"] = school_id
        data["registered_by"] = current_user.id  # never taken from the body

        if relationship and not parent_ref:
            errors.append(f"Row {idx}: relationship requires parent_id")
            continue
        if parent_ref:
            parent = db.query(Parent).filter(
                Parent.school_id == school_id,
                Parent.deleted_at.is_(None),
                or_(Parent.id == parent_ref, Parent.parent_id == parent_ref),
            ).first()
            if not parent:
                errors.append(f"Row {idx}: parent_id was not found in this school")
                continue
            parent_ref = parent.id

        grade_id = data.get("grade_id")
        if grade_id and not db.query(ClassGrade.id).filter(
            ClassGrade.id == grade_id,
            ClassGrade.school_id == school_id,
            ClassGrade.deleted_at.is_(None),
        ).first():
            errors.append(f"Row {idx}: grade_id was not found in this school")
            continue

        section_id = data.get("section_id")
        if section_id:
            section = db.query(Section).filter(
                Section.id == section_id,
                Section.school_id == school_id,
                Section.deleted_at.is_(None),
            ).first()
            if not section:
                errors.append(f"Row {idx}: section_id was not found in this school")
                continue
            if grade_id and section.class_id != grade_id:
                errors.append(f"Row {idx}: section_id does not belong to grade_id")
                continue
            if not grade_id:
                data["grade_id"] = section.class_id

        academic_year_id = data.get("academic_year_id")
        if academic_year_id and not db.query(AcademicYear.id).filter(
            AcademicYear.id == academic_year_id,
            AcademicYear.school_id == school_id,
            AcademicYear.deleted_at.is_(None),
        ).first():
            errors.append(f"Row {idx}: academic_year_id was not found in this school")
            continue

        branch_id = data.get("branch_id")
        if branch_id and not db.query(Branch.id).filter(
            Branch.id == branch_id,
            Branch.school_id == school_id,
            Branch.deleted_at.is_(None),
        ).first():
            errors.append(f"Row {idx}: branch_id was not found in this school")
            continue

        student_id = data.get("student_id")
        if student_id:
            normalized_id = str(student_id).strip().casefold()
            if normalized_id in seen_student_ids:
                errors.append(f"Row {idx}: duplicate student_id in this file")
                continue
            seen_student_ids.add(normalized_id)
            existing = db.query(Student.id).filter(
                Student.student_id == student_id,
            ).execution_options(include_deleted=True).first()
            if existing:
                errors.append(f"Row {idx}: student_id already exists")
                continue

        date_of_birth = str(data.get("date_of_birth", ""))
        fingerprint = (
            str(data.get("first_name", "")).strip().casefold(),
            str(data.get("middle_name", "")).strip().casefold(),
            str(data.get("last_name", "")).strip().casefold(),
            date_of_birth[:10],
        )
        if fingerprint in seen_fingerprints:
            errors.append(f"Row {idx}: duplicate student name and date of birth in this file")
            continue
        seen_fingerprints.add(fingerprint)
        parsed_rows.append((idx, data, school_id, parent_ref, relationship))

    requested_by_school: dict[str, set[str]] = {}
    for _idx, data, school_id, _parent_ref, _relationship in parsed_rows:
        if data.get("user_id"):
            requested_by_school.setdefault(school_id, set()).add(data["user_id"])
    allowed_by_school = {
        sid: _allowed_import_user_ids(db, ids, sid)
        for sid, ids in requested_by_school.items()
    }

    accepted = []
    for idx, data, school_id, parent_ref, relationship in parsed_rows:
        user_id = data.get("user_id")
        if user_id and user_id not in allowed_by_school.get(school_id, set()):
            errors.append(
                f"Row {idx}: user_id is not an unlinked student account in this school"
            )
            continue
        accepted.append((idx, data, school_id, parent_ref, relationship))

    return accepted, errors


def _row_error_details(errors: list[str]) -> list[dict]:
    details = []
    for error in errors:
        match = re.match(r"Row (\d+): (.*)", error)
        if not match:
            continue
        message = match.group(2)
        details.append({
            "row_number": int(match.group(1)),
            "message": message,
            "kind": "duplicate" if "duplicate" in message.casefold() or "already exists" in message.casefold() else "invalid",
        })
    return details


def _import_students(db: Session, rows: list, current_user: User, dry_run: bool = False) -> dict:
    """Validate and create import rows in one student/parent-link transaction."""
    from app.services import id_service

    accepted, errors = _validate_import_rows(db, rows, current_user)
    if not accepted and not errors and not rows:
        return {
            "message": "0 students imported", "count": 0, "errors": [],
            "total_rows": 0, "imported_count": 0, "failed_count": 0,
            "duplicate_count": 0, "skipped_count": 0, "row_errors": [],
        }

    payload_rows: list[dict] = []
    accepted_numbers: list[int] = []
    parent_links: dict[str, tuple[str, str | None]] = {}
    for idx, data, school_id, parent_ref, relationship in accepted:
        if not data.get("student_id"):
            data["student_id"] = id_service.generate_id(db, "student", school_id)
        payload_rows.append(data)
        accepted_numbers.append(idx)
        if parent_ref:
            parent_links[data["student_id"]] = (parent_ref, relationship)

    result = student_service.bulk_create_students(
        db,
        payload_rows,
        id_school_id=current_user.school_id,
        registered_by=current_user.id,
        branch_id=getattr(current_user, "branch_id", None),
        create_qr=False,
        dry_run=dry_run,
    )
    created = result["created"]
    service_errors = list(result.get("errors", []))
    errors.extend(service_errors)
    if dry_run:
        return {
            "message": f"Validation complete: {result.get('would_create', 0)} row(s) would import, {len(errors)} row(s) failed",
            "count": 0,
            "errors": errors,
            "total_rows": len(rows),
            "imported_count": 0,
            "would_create": result.get("would_create", 0),
            "failed_count": len({row["row_number"] for row in _row_error_details(errors)}),
            "duplicate_count": sum(1 for row in _row_error_details(errors) if row["kind"] == "duplicate"),
            "skipped_count": 0,
            "row_errors": _row_error_details(errors),
            "dry_run": True,
        }
    if parent_links and created:
        from app.models.parent_student_link import ParentStudentLink

        for student in created:
            link = parent_links.get(student.student_id)
            if not link:
                continue
            parent_id, relationship = link
            db.add(ParentStudentLink(
                parent_id=parent_id,
                student_id=student.id,
                school_id=student.school_id,
                relationship=relationship,
                is_primary=True,
            ))
        db.commit()
    if not created and service_errors:
        unnumbered_errors = [error for error in service_errors if not error.startswith("Row ")]
        if unnumbered_errors:
            errors.extend(
                f"Row {row_number}: {unnumbered_errors[-1]}"
                for row_number in accepted_numbers
            )

    message = f"{len(created)} students imported"
    if errors:
        message += f". {len(errors)} row(s) skipped: {errors[0]}"
        if len(errors) > 1:
            message += f" (+{len(errors) - 1} more)"
    row_errors = _row_error_details(errors)
    summary = {
        "message": message,
        "count": len(created),
        "errors": errors,
        "total_rows": len(rows),
        "imported_count": len(created),
        "failed_count": len({row["row_number"] for row in row_errors}),
        "duplicate_count": sum(1 for row in row_errors if row["kind"] == "duplicate"),
        "skipped_count": 0,
        "row_errors": row_errors,
    }
    if not created and errors:
        raise HTTPException(
            status_code=422,  # every submitted row failed (VER-004)
            detail=summary,
        )
    return summary


@router.post("/students/import-preview")
def preview_student_import(
    data: list[dict] | StudentsImportEnvelope,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_CREATE),
    _: None = Depends(require_licensed_feature("import")),
):
    input_rows = data.students if isinstance(data, StudentsImportEnvelope) else data
    rows = [
        _normalize_import_headers(row) if isinstance(row, dict) else row
        for row in input_rows
    ]
    valid_rows, errors = _validate_import_rows(db, rows, current_user)
    row_errors = _row_error_details(errors)
    errors_by_row: dict[int, list[str]] = {}
    for error in row_errors:
        errors_by_row.setdefault(error["row_number"], []).append(error["message"])
    return {
        "total_rows": len(rows),
        "valid_count": len(valid_rows),
        "failed_count": len({error["row_number"] for error in row_errors}),
        "duplicate_count": sum(1 for error in row_errors if error["kind"] == "duplicate"),
        "rows": [
            {
                "row_number": _source_row_number(raw, index),
                "data": raw if isinstance(raw, dict) else {},
                "errors": errors_by_row.get(_source_row_number(raw, index), []),
            }
            for index, raw in enumerate(rows, start=1)
        ],
    }


@router.post("/students/import-preview-file")
def preview_student_import_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_CREATE),
    _: None = Depends(require_licensed_feature("import")),
):
    file.file.seek(0, 2)
    file_size = file.file.tell()
    file.file.seek(0)
    if file_size > MAX_UPLOAD_SIZE:
        raise HTTPException(status_code=413, detail="File too large. Maximum size is 10 MB.")
    filename = (file.filename or "").lower()
    if filename.endswith(".csv"):
        content = file.file.read(MAX_UPLOAD_SIZE + 1)
        try:
            text = content.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(status_code=400, detail="CSV must use UTF-8 encoding.") from exc
        reader = csv.DictReader(io.StringIO(text, newline=""))
        if not reader.fieldnames or not any(name and name.strip() for name in reader.fieldnames):
            raise HTTPException(status_code=400, detail="CSV must contain a header row.")
        rows = list(reader)
    elif filename.endswith(".xlsx"):
        rows = parse_excel(file)
    else:
        raise HTTPException(status_code=400, detail="Choose a .csv or .xlsx file. Legacy .xls files are not supported.")
    if not rows:
        raise HTTPException(status_code=400, detail="File must contain at least one student row.")
    return preview_student_import(
        data=rows,
        db=db,
        current_user=current_user,
    )


@router.post("/students/bulk-import", status_code=status.HTTP_201_CREATED)
def bulk_import_students(
    data: list[dict] | StudentsImportEnvelope,
    dry_run: bool = False,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_CREATE),
    _: None = Depends(require_licensed_feature("import")),
):
    """Import students from a JSON array.

    FORM-1: both the raw list ``[{...}, ...]`` and the envelope
    ``{"students": [{...}, ...]}`` are accepted; each row is still validated
    individually and reported per-row on failure.
    """
    rows = data.students if isinstance(data, StudentsImportEnvelope) else data
    return _import_students(db, rows, current_user, dry_run=dry_run)


@router.post("/students/import-excel", status_code=status.HTTP_201_CREATED)
def import_students_excel(
    file: UploadFile = File(...),
    dry_run: bool = False,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_CREATE),
    _: None = Depends(require_licensed_feature("import")),
):
    return _import_students(db, parse_excel(file), current_user, dry_run=dry_run)


@router.get("/students/{student_id}/transcript")
def student_transcript(
    student_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.STUDENT_VIEW),
    include_deleted: bool = Depends(get_include_deleted),
):
    from app.models.academic_year import AcademicYear, Semester
    from app.models.class_ import ClassGrade
    from app.models.exam import Exam, ExamResult
    from app.models.subject import Subject
    from app.utils.grading import compute_grade as _compute_grade

    q = db.query(Student).filter(
        Student.id == student_id,
        Student.school_id == current_user.school_id,
    )
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    student = q.first()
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
    include_deleted: bool = Depends(get_include_deleted),
):
    q = db.query(Student).filter(Student.id == student_id, Student.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    student = q.first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Ownership gate: staff viewers see all; students/parents only their own records.
    from app.core.student_scoping import resolve_accessible_student_ids
    accessible = resolve_accessible_student_ids(db, current_user)
    if accessible is not None and student.id not in accessible:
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
    include_deleted: bool = Depends(get_include_deleted),
):
    q = db.query(Student).filter(Student.id == student_id, Student.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    student = q.first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Upload security: allow-list of document content types only.
    _ALLOWED_DOC_TYPES = {
        "application/pdf",
        "image/png", "image/jpeg", "image/webp",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }
    if file.content_type not in _ALLOWED_DOC_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {file.content_type}")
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
    include_deleted: bool = Depends(get_include_deleted),
):
    q = db.query(Student).filter(Student.id == student_id, Student.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    student = q.first()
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

    doc.deleted_at = datetime.now(UTC)
    db.commit()
