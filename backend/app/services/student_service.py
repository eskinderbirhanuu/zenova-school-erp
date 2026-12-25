from datetime import UTC, date, datetime
from uuid import uuid4

from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.models.parent_student_link import ParentStudentLink
from app.models.student import Student
from app.services.sync_service import enqueue_sync


def create_student(
    db: Session,
    student_id: str,
    first_name: str,
    middle_name: str,
    last_name: str,
    gender: str,
    date_of_birth: date,
    admission_date: date | None = None,
    grade_id: str | None = None,
    section_id: str | None = None,
    stream: str | None = None,
    medical_notes: str | None = None,
    academic_year_id: str | None = None,
    address: str | None = None,
    nationality: str | None = None,
    blood_group: str | None = None,
    photo_url: str | None = None,
    emergency_contact: str | None = None,
    school_id: str | None = None,
    branch_id: str | None = None,
    registered_by: str | None = None,
) -> Student:
    """Register a new student"""
    student = Student(
        student_id=student_id,
        first_name=first_name,
        middle_name=middle_name,
        last_name=last_name,
        gender=gender,
        date_of_birth=date_of_birth,
        admission_date=admission_date or date.today(),
        grade_id=grade_id,
        section_id=section_id,
        stream=stream,
        medical_notes=medical_notes,
        academic_year_id=academic_year_id,
        address=address,
        nationality=nationality,
        blood_group=blood_group,
        photo_url=photo_url,
        emergency_contact=emergency_contact,
        school_id=school_id,
        branch_id=branch_id,
        registered_by=registered_by,
    )
    db.add(student)
    db.flush()
    log_audit(
        db=db,
        table_name="students",
        record_id=student.id,
        action="STUDENT_CREATED",
        new_data={
            "student_id": student_id,
            "first_name": first_name,
            "last_name": last_name,
            "gender": gender,
        },
        user_id=registered_by,
        school_id=school_id,
    )
    db.commit()
    db.refresh(student)
    enqueue_sync(db, "students", student.id, "CREATE",
                 {"student_id": student_id, "first_name": first_name, "last_name": last_name, "gender": gender},
                 school_id, branch_id)

    from app.models.role import Role
    from app.models.user import User
    from app.services.communication_service import send_notification
    admins = db.query(User).join(Role, User.role_id == Role.id).filter(
        Role.name.in_(["ADMIN", "DIRECTOR"]),
        User.school_id == school_id,
        User.is_active == True,
    ).all()
    for admin in admins:
        send_notification(
            db, admin.id,
            f"New Student: {first_name} {last_name}",
            f"Student {student_id} ({first_name} {last_name}) has been enrolled.",
            notification_type="student_enrolled",
            reference_type="student", reference_id=student.id,
            school_id=school_id,
        )

    return student


def get_student(db: Session, student_id: str, school_id: str = None, include_deleted: bool = False) -> Student | None:
    q = db.query(Student).filter(Student.id == student_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if school_id:
        q = q.filter(Student.school_id == school_id)
    return q.first()


def get_student_by_student_id(db: Session, student_id: str, school_id: str = None, include_deleted: bool = False) -> Student | None:
    q = db.query(Student).filter(Student.student_id == student_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if school_id:
        q = q.filter(Student.school_id == school_id)
    return q.first()


def search_students(
    db: Session,
    query: str | None = None,
    grade_id: str | None = None,
    section_id: str | None = None,
    status: str | None = None,
    school_id: str | None = None,
    skip: int = 0,
    limit: int = 50,
    include_deleted: bool = False,
) -> list[Student]:
    q = db.query(Student)
    if include_deleted:
        q = q.execution_options(include_deleted=True)

    if query:
        like = f"%{query}%"
        q = q.filter(
            db.or_(
                Student.student_id.ilike(like),
                Student.first_name.ilike(like),
                Student.middle_name.ilike(like),
                Student.last_name.ilike(like),
            )
        )
    if grade_id:
        q = q.filter(Student.grade_id == grade_id)
    if section_id:
        q = q.filter(Student.section_id == section_id)
    if status:
        q = q.filter(Student.status == status)
    if school_id:
        q = q.filter(Student.school_id == school_id)

    return q.order_by(Student.created_at.desc()).offset(skip).limit(limit).all()


def update_student(db: Session, student_id: str, data: dict, school_id: str = None, user_id: str = None, include_deleted: bool = False) -> Student | None:
    q = db.query(Student).filter(Student.id == student_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if school_id:
        q = q.filter(Student.school_id == school_id)
    student = q.first()
    if not student:
        return None

    old_data = {c.name: getattr(student, c.name) for c in student.__table__.columns}

    for key, value in data.items():
        if value is not None and hasattr(student, key):
            setattr(student, key, value)

    student.updated_at = datetime.now(UTC)
    log_audit(
        db=db,
        user_id=user_id or "system",
        table_name="students",
        record_id=student.id,
        action="STUDENT_UPDATED",
        old_data=old_data,
        new_data=data,
        school_id=school_id,
    )
    db.commit()

    return student


def delete_student(db: Session, student_id: str, school_id: str = None, user_id: str = None, include_deleted: bool = False) -> bool:
    q = db.query(Student).filter(Student.id == student_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if school_id:
        q = q.filter(Student.school_id == school_id)
    student = q.first()
    if not student:
        return False

    student.deleted_at = datetime.now(UTC)
    log_audit(
        db=db,
        user_id=user_id or "system",
        table_name="students",
        record_id=student.id,
        action="STUDENT_DELETED",
        school_id=school_id,
    )
    db.commit()

    return True


def transfer_student(db: Session, student_id: str, grade_id: str, section_id: str | None = None, reason: str | None = None, school_id: str = None, user_id: str = None, include_deleted: bool = False) -> Student | None:
    q = db.query(Student).filter(Student.id == student_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if school_id:
        q = q.filter(Student.school_id == school_id)
    student = q.first()
    if not student:
        return None

    old_data = {"grade_id": student.grade_id, "section_id": student.section_id}

    student.grade_id = grade_id
    if section_id:
        student.section_id = section_id
    student.updated_at = datetime.now(UTC)
    log_audit(
        db=db,
        user_id=user_id or "system",
        table_name="students",
        record_id=student.id,
        action="STUDENT_TRANSFERRED",
        old_data=old_data,
        new_data={"grade_id": grade_id, "section_id": section_id, "reason": reason},
        school_id=school_id,
    )
    db.commit()

    return student


IMPORTABLE_STUDENT_FIELDS = frozenset({
    "student_id", "first_name", "middle_name", "last_name", "gender",
    "date_of_birth", "grade_id", "section_id", "academic_year_id",
    "address", "nationality", "stream", "medical_notes", "blood_group",
    "photo_url", "emergency_contact", "admission_date", "status",
    "school_id", "branch_id", "registered_by", "user_id",
})


def _prepare_import_row(data: dict) -> dict:
    """Validate a single import row without touching the session.

    Raises ValueError with a user-facing message. Separating validation from
    insertion is the fix for VER-003: the previous implementation called
    ``db.rollback()`` inside the loop, which discarded rows staged by earlier
    iterations while still counting them as created.
    """
    from datetime import date as _date

    clean = {
        k: v for k, v in data.items()
        if k in IMPORTABLE_STUDENT_FIELDS and v is not None and str(v).strip() != ""
    }
    if not clean.get("first_name") or not clean.get("last_name"):
        raise ValueError("first_name and last_name are required")
    if not clean.get("gender"):
        raise ValueError("gender is required")
    for date_field in ("date_of_birth", "admission_date"):
        if clean.get(date_field):
            try:
                clean[date_field] = _date.fromisoformat(str(clean[date_field])[:10])
            except (ValueError, TypeError):
                raise ValueError(f"{date_field} must be YYYY-MM-DD") from None
    clean.setdefault("admission_date", _date.today())
    return clean


def bulk_create_students(
    db: Session,
    students_data: list[dict],
    *,
    allowed_user_ids: set[str] | None = None,
    row_numbers: list[int] | None = None,
    parent_links: dict[str, tuple[str, str | None]] | None = None,
    audit_user_id: str | None = None,
) -> dict:
    """Create validated students in one transaction.

    Two phases: every row is validated first, then valid rows are inserted and
    committed once. A failure during insertion rolls the whole batch back
    (verified reports an error instead of silently losing earlier rows).

    ``allowed_user_ids`` is the set of user accounts the caller may link to a
    student. When it is None (direct service callers) any ``user_id`` is
    rejected: only the import endpoint, which validates ownership, may link an
    account (VER-001). ``row_numbers`` maps positions back to the caller's
    original row numbers so error messages stay accurate after filtering.
    """
    created: list[Student] = []
    errors: list[str] = []
    prepared: list[tuple[int, dict]] = []

    for pos, data in enumerate(students_data):
        idx = row_numbers[pos] if row_numbers and pos < len(row_numbers) else pos + 1
        if not isinstance(data, dict):
            errors.append(f"Row {idx}: each row must be an object")
            continue
        try:
            clean = _prepare_import_row(data)
        except ValueError as exc:
            errors.append(f"Row {idx}: {exc}")
            continue
        user_id = clean.get("user_id")
        if user_id and (allowed_user_ids is None or user_id not in allowed_user_ids):
            errors.append(
                f"Row {idx}: user_id is not an unlinked student account in this school"
            )
            continue
        prepared.append((idx, clean))

    # Duplicate student_id: inside this batch and against existing rows (soft-
    # deleted rows still hold the unique index). Report per row; a raw unique
    # violation would roll back the whole batch.
    if prepared:
        wanted = {clean.get("student_id") for _i, clean in prepared if clean.get("student_id")}
        existing_ids: set[str] = set()
        if wanted:
            q = db.query(Student.student_id).filter(Student.student_id.in_(wanted))
            try:
                q = q.execution_options(include_deleted=True)
            except Exception:
                pass
            existing_ids = {row[0] for row in q.all() if row and row[0]}
        seen_ids: set[str] = set()
        deduped: list[tuple[int, dict]] = []
        for idx, clean in prepared:
            sid = clean.get("student_id")
            if sid:
                if sid in seen_ids or sid in existing_ids:
                    errors.append(f"Row {idx}: duplicate student_id '{sid}'")
                    continue
                seen_ids.add(sid)
            deduped.append((idx, clean))
        prepared = deduped

    if prepared:
        try:
            for _idx, clean in prepared:
                student = Student(**clean)
                db.add(student)
                created.append(student)
            if parent_links:
                db.flush()
                for student in created:
                    parent_link = parent_links.get(student.student_id)
                    if parent_link:
                        parent_id, relationship = parent_link
                        db.add(ParentStudentLink(
                            parent_id=parent_id,
                            student_id=student.id,
                            school_id=student.school_id,
                            relationship=relationship,
                            is_primary=True,
                        ))
            if audit_user_id and created:
                imported_by_school: dict[str, list[Student]] = {}
                for student in created:
                    imported_by_school.setdefault(student.school_id, []).append(student)
                for school_id, school_students in imported_by_school.items():
                    log_audit(
                        db,
                        user_id=audit_user_id,
                        action="STUDENT_IMPORT",
                        table_name="student_imports",
                        record_id=str(uuid4()),
                        school_id=school_id,
                        new_data={
                            "imported_count": len(school_students),
                            "student_ids": [student.student_id for student in school_students],
                        },
                    )
            db.commit()
        except Exception as exc:
            db.rollback()
            return {"created": [], "errors": errors + [f"Import failed: {exc}"]}
        for s in created:
            db.refresh(s)
            school_id = getattr(s, "school_id", None)
            branch_id = getattr(s, "branch_id", None)
            enqueue_sync(db, "students", s.id, "CREATE",
                         {"student_id": s.student_id, "first_name": s.first_name, "last_name": s.last_name},
                         school_id, branch_id)
    return {"created": created, "errors": errors}


def promote_student(db: Session, student_id: str, to_grade_id: str, academic_year_id: str, school_id: str = None, user_id: str = None, include_deleted: bool = False) -> Student | None:
    q = db.query(Student).filter(Student.id == student_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if school_id:
        q = q.filter(Student.school_id == school_id)
    student = q.first()
    if not student:
        return None

    old_data = {"grade_id": student.grade_id, "academic_year_id": student.academic_year_id}
    student.grade_id = to_grade_id
    student.academic_year_id = academic_year_id
    student.updated_at = datetime.now(UTC)
    log_audit(
        db=db,
        user_id=user_id or "system",
        table_name="students",
        record_id=student.id,
        action="STUDENT_PROMOTED",
        old_data=old_data,
        new_data={"to_grade_id": to_grade_id, "academic_year_id": academic_year_id},
        school_id=school_id,
    )
    db.commit()

    return student
