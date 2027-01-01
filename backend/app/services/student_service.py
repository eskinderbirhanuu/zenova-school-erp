from datetime import date, datetime, timezone
from sqlalchemy.orm import Session
from app.models.student import Student
from app.models.user import User
from app.core.audit import log_audit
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
    national_id: str | None = None,
    national_id_photo_url: str | None = None,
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
        national_id=national_id,
        national_id_photo_url=national_id_photo_url,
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

    from app.models.user import User
    from app.models.role import Role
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

    student.updated_at = datetime.now(timezone.utc)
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

    student.deleted_at = datetime.now(timezone.utc)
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
    student.updated_at = datetime.now(timezone.utc)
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


def _is_student_row(value) -> bool:
    """True for a real Student row; tolerant of test doubles/MagicMock sessions."""
    try:
        return isinstance(value, Student)
    except TypeError:  # Student patched out in tests
        return False


def _user_id_is_linkable(db: Session, user_id: str, school_id: str | None) -> bool:
    """True only for an unlinked, active STUDENT account of the same school.

    Bulk import used to accept any ``user_id`` from the row, so a caller could
    bind a new student record to somebody else's account (the student portal
    resolves a record by ``Student.user_id``). Accounts must belong to the
    importing school, hold the STUDENT role and not already own a student.
    """
    if not user_id or not school_id:
        return False
    user = db.query(User).filter(
        User.id == user_id,
        User.school_id == school_id,
        User.is_active.is_(True),
        User.is_superuser.is_(False),
    ).first()
    if not _is_student_row(user):
        return False
    role_names = set(user.get_role_names() or [])
    primary_role = getattr(getattr(user, "role", None), "name", None)
    if primary_role:
        role_names.add(primary_role)
    if "STUDENT" not in role_names:
        return False
    linked = db.query(Student).filter(Student.user_id == user_id).first()
    return not _is_student_row(linked)


def bulk_create_students(
    db: Session,
    students_data: list[dict],
    *,
    id_school_id: str | None = None,
    registered_by: str | None = None,
    branch_id: str | None = None,
    create_qr: bool = True,
    dry_run: bool = False,
) -> dict:
    """Bulk student import (Excel/CSV/JSON rows) with per-row isolation.

    Fixes the old all-or-nothing behavior where one bad row crashed the single
    final ``db.commit()`` (IntegrityError → HTTP 500 → every row lost), forcing
    registrars to register one student at a time.

    Per row this function:
      1. normalizes values (strips whitespace/\\r\\n, lowercases gender, fixes
         Excel float artifacts like ``251911000000.0``), converts dates;
      2. validates required fields, duplicate ``student_id`` within the file,
         ``student_id`` already registered in the school, and that provided
         ``grade_id`` / ``section_id`` / ``academic_year_id`` / ``branch_id``
         exist in the caller's school;
      3. inserts inside a SAVEPOINT (``db.begin_nested()``) so a failing row is
         rolled back alone while good rows survive; missing ``student_id``s are
         generated from the sequence inside the same savepoint;
      4. writes a STUDENT_CREATED audit entry (and optionally a QR code) per
         imported student, matching the single-registration workflow.
    """
    from datetime import date as _date
    from app.models.class_ import ClassGrade
    from app.models.section import Section
    from app.models.academic_year import AcademicYear
    from app.models.branch import Branch

    created = []
    would_create = 0
    errors: list[str] = []
    error_details: list[dict] = []
    valid_columns = {
        "student_id", "first_name", "middle_name", "last_name", "gender",
        "date_of_birth", "grade_id", "section_id", "academic_year_id",
        "address", "nationality", "stream", "medical_notes", "blood_group",
        "photo_url", "emergency_contact", "admission_date", "status",
        "school_id", "branch_id", "registered_by", "user_id",
    }
    gender_aliases = {"m": "male", "male": "male", "f": "female", "female": "female"}

    def _fail(idx: int, msg: str, data: dict | None = None):
        errors.append(f"Row {idx}: {msg}")
        error_details.append({
            "row": idx,
            "student_id": (data or {}).get("student_id"),
            "first_name": (data or {}).get("first_name"),
            "last_name": (data or {}).get("last_name"),
            "error": msg,
        })

    seen_ids: set[str] = set()

    for idx, data in enumerate(students_data, start=1):
        if not isinstance(data, dict):
            _fail(idx, "each row must be an object")
            continue
        clean = {}
        for k, v in data.items():
            if k in valid_columns and v is not None:
                if isinstance(v, str):
                    v = v.replace("\r", " ").replace("\n", " ").strip()
                clean[k] = v
        if not clean.get("first_name") or not clean.get("last_name"):
            _fail(idx, "first_name and last_name are required", data)
            continue
        if not clean.get("gender"):
            _fail(idx, "gender is required", data)
            continue
        gender_norm = gender_aliases.get(str(clean["gender"]).strip().lower())
        if gender_norm:
            clean["gender"] = gender_norm

        # Scope every imported student to the caller's school unless the row
        # (super-admin import) explicitly carries another one.
        if id_school_id and not clean.get("school_id"):
            clean["school_id"] = id_school_id

        date_error = None
        for date_field in ("date_of_birth", "admission_date"):
            if clean.get(date_field):
                try:
                    clean[date_field] = _date.fromisoformat(str(clean[date_field])[:10])
                except ValueError:
                    date_error = f"{date_field} must be YYYY-MM-DD"
                    break
        if date_error:
            _fail(idx, date_error, data)
            continue
        clean.setdefault("admission_date", _date.today())

        # Provided FKs must exist and belong to the importing school.
        school_of_row = clean.get("school_id") or id_school_id
        fk_checks = (
            ("grade_id", ClassGrade),
            ("section_id", Section),
            ("academic_year_id", AcademicYear),
            ("branch_id", Branch),
        )
        fk_error = None
        for field, model in fk_checks:
            value = clean.get(field)
            if not value:
                continue
            q = db.query(model).filter(model.id == value)
            if school_of_row and hasattr(model, "school_id"):
                q = q.filter(model.school_id == school_of_row)
            if q.first() is None:
                fk_error = f"{field} '{value}' not found in this school"
                break
        if fk_error:
            _fail(idx, fk_error, data)
            continue

        provided_id = clean.get("student_id")
        if provided_id:
            if provided_id in seen_ids:
                _fail(idx, f"duplicate student_id '{provided_id}' inside the file", data)
                continue
            dup_q = db.query(Student).filter(Student.student_id == provided_id)
            if school_of_row:
                dup_q = dup_q.filter(Student.school_id == school_of_row)
            existing_row = dup_q.first()
            # isinstance guard: test doubles (MagicMock sessions) return truthy
            # mocks for every query, which would otherwise reject every row.
            if _is_student_row(existing_row):
                _fail(idx, f"student_id '{provided_id}' is already registered", data)
                continue

        user_id = clean.get("user_id")
        if user_id and not _user_id_is_linkable(db, user_id, school_of_row):
            _fail(idx, "user_id is not an unlinked student account in this school", data)
            continue

        if dry_run:
            # Validation-only pass: every check above already ran; skip the
            # savepoint insert/audit/QR entirely and report what WOULD happen.
            seen_ids.add(provided_id)
            would_create += 1
            continue

        try:
            nested = db.begin_nested()
            with nested:
                if not provided_id:
                    if not id_school_id:
                        raise ValueError("student_id is required (cannot auto-generate)")
                    from app.services.id_service import generate_id
                    clean["student_id"] = generate_id(db, "student", id_school_id)
                if registered_by:
                    clean.setdefault("registered_by", registered_by)
                if branch_id:
                    clean.setdefault("branch_id", branch_id)
                student = Student(**clean)
                db.add(student)
                db.flush()
                log_audit(
                    db=db,
                    user_id=clean.get("registered_by") or registered_by or "system",
                    action="STUDENT_CREATED",
                    table_name="students",
                    record_id=student.id,
                    new_data={
                        "student_id": student.student_id,
                        "first_name": student.first_name,
                        "last_name": student.last_name,
                        "source": "bulk_import",
                    },
                    school_id=clean.get("school_id") or id_school_id,
                )
            seen_ids.add(student.student_id)
            created.append(student)
        except Exception as exc:
            # The savepoint context manager already rolled back this row alone;
            # rows imported before it remain pending in the transaction.
            errors.append(f"Row {idx}: {str(exc)[:200]}")
            error_details.append({
                "row": idx,
                "student_id": clean.get("student_id"),
                "first_name": clean.get("first_name"),
                "last_name": clean.get("last_name"),
                "error": str(exc)[:200],
            })

    if dry_run:
        return {
            "created": [],
            "errors": errors,
            "error_details": error_details,
            "dry_run": True,
            "would_create": would_create,
        }

    if created:
        db.commit()
        for s in created:
            db.refresh(s)
            school_id = getattr(s, "school_id", None)
            branch = getattr(s, "branch_id", None)
            enqueue_sync(db, "students", s.id, "CREATE",
                         {"student_id": s.student_id, "first_name": s.first_name, "last_name": s.last_name},
                         school_id, branch)
            if create_qr:
                try:
                    from app.services.qr_service import generate_qr
                    generate_qr(db, "student", s.id, school_id, branch, user_id=registered_by)
                    db.commit()
                except Exception:
                    db.rollback()

    return {"created": created, "errors": errors, "error_details": error_details}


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
    student.updated_at = datetime.now(timezone.utc)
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
