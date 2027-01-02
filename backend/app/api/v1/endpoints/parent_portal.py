from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.database import get_db
from app.models.attendance import Attendance
from app.models.class_ import ClassGrade
from app.models.exam import Exam, ExamResult
from app.models.invoice import Invoice
from app.models.parent_student_link import ParentStudentLink
from app.models.student import Student
from app.models.subject import Subject
from app.models.user import User
from app.schemas.finance import PaymentCreate
from app.services import finance_service

router = APIRouter(tags=["parent-portal"])


def _build_attendance_summary(db: Session, student_ids: list, school_id: str) -> dict:
    att_rows = db.query(Attendance.student_id, Attendance.status, func.count(Attendance.id)).filter(
        Attendance.student_id.in_(student_ids),
        Attendance.school_id == school_id,
    ).group_by(Attendance.student_id, Attendance.status).all()
    att_by_student = {}
    for sid, status, cnt in att_rows:
        a = att_by_student.setdefault(sid, {})
        a[status] = cnt
        a["_total"] = a.get("_total", 0) + cnt
    return att_by_student


def _build_grades(db: Session, student_ids: list, school_id: str) -> dict:
    exam_results = db.query(ExamResult, Exam, Subject).join(Exam, ExamResult.exam_id == Exam.id).join(Subject, Exam.subject_id == Subject.id).filter(
        ExamResult.student_id.in_(student_ids),
        Exam.school_id == school_id,
    ).all()
    grades_by_student = {}
    for er, ex, sub in exam_results:
        row = {
            "subject": sub.name,
            "exam": ex.name,
            "score": float(er.score) if er.score else 0,
            "grade": er.grade,
            "max_score": float(ex.max_score) if ex.max_score else 100,
        }
        grades_by_student.setdefault(er.student_id, []).append(row)
    return grades_by_student


def _build_fees(db: Session, student_ids: list, school_id: str) -> dict:
    invoices = db.query(Invoice).filter(
        Invoice.student_id.in_(student_ids),
        Invoice.school_id == school_id,
    ).order_by(Invoice.due_date.desc()).all()
    fees_by_student = {}
    for inv in invoices:
        row = {
            "label": f"Invoice {inv.invoice_number}",
            "amount": str(inv.total_amount),
            "paid": str(inv.paid_amount),
            "due": inv.due_date.isoformat() if inv.due_date else None,
            "status": inv.status,
        }
        fees_by_student.setdefault(inv.student_id, []).append(row)
    return fees_by_student


@router.get("/parent-portal/dashboard")
def parent_portal_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User is not linked to a parent profile")

    links = db.query(ParentStudentLink).filter(
        ParentStudentLink.parent_id == parent.id,
        ParentStudentLink.school_id == current_user.school_id,
        ParentStudentLink.deleted_at.is_(None),
    ).all()
    student_ids = [l.student_id for l in links]

    if not student_ids:
        return {
            "parent": {"id": parent.id, "full_name": parent.full_name, "phone": parent.phone_1},
            "children": [],
        }

    students = db.query(Student).filter(
        Student.id.in_(student_ids),
        Student.school_id == current_user.school_id,
    ).all()
    student_map = {s.id: s for s in students}
    link_map = {l.student_id: l for l in links}

    class_ids = [s.grade_id for s in students if s.grade_id]
    class_map = {}
    if class_ids:
        for c in db.query(ClassGrade).filter(
            ClassGrade.id.in_(class_ids),
            ClassGrade.school_id == current_user.school_id,
        ).all():
            class_map[c.id] = c

    att_by_student = _build_attendance_summary(db, student_ids, current_user.school_id)
    grades_by_student = _build_grades(db, student_ids, current_user.school_id)
    fees_by_student = _build_fees(db, student_ids, current_user.school_id)

    children_data = []
    for sid in student_ids:
        student = student_map.get(sid)
        if not student:
            continue
        link = link_map.get(sid)
        parent_class = class_map.get(student.grade_id) if student.grade_id else None
        a = att_by_student.get(sid, {})
        total = a.get("_total", 0)
        present = a.get("present", 0)
        attendance_pct = round(present / total * 100) if total > 0 else 0

        children_data.append({
            "id": student.id,
            "name": f"{student.first_name} {student.last_name}",
            "full_name": f"{student.first_name} {student.middle_name or ''} {student.last_name}",
            "student_id": student.student_id,
            "class_name": parent_class.name if parent_class else "\u2014",
            "class_code": parent_class.code if parent_class else "\u2014",
            "relationship": link.relationship if link else "\u2014",
            "attendance_pct": attendance_pct,
            "attendance_present": present,
            "attendance_total": total,
            "attendance_absent": a.get("absent", 0),
            "attendance_late": a.get("late", 0),
            "photo_url": student.photo_url,
            "grades": grades_by_student.get(sid, [])[:20],
            "fees": fees_by_student.get(sid, [])[:10],
        })

    return {
        "parent": {
            "id": parent.id,
            "full_name": parent.full_name,
            "phone": parent.phone_1,
        },
        "children": children_data,
    }


@router.get("/parent-portal/teachers")
def parent_portal_teachers(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Directory of the parent's children's teachers for messaging.

    Read-only names/subjects/emails — no phone or address data.
    """
    from app.models.teacher_profile import TeacherProfile
    from app.models.teacher_grade_assignment import TeacherGradeAssignment
    from app.models.teacher_subject import TeacherSubject
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User is not linked to a parent profile")

    student_ids = [
        l.student_id for l in db.query(ParentStudentLink).filter(
            ParentStudentLink.parent_id == parent.id,
            ParentStudentLink.deleted_at.is_(None),
        ).all()
    ]
    if not student_ids:
        return {"teachers": []}

    students = db.query(Student).filter(Student.id.in_(student_ids)).all()
    class_ids = list({s.grade_id for s in students if s.grade_id})
    if not class_ids:
        return {"teachers": []}

    classes = {c.id: c.name for c in db.query(ClassGrade).filter(ClassGrade.id.in_(class_ids)).all()}

    assignments = db.query(TeacherGradeAssignment).filter(
        TeacherGradeAssignment.grade_id.in_(class_ids),
        TeacherGradeAssignment.deleted_at.is_(None),
    ).all()
    teacher_ids = list({a.teacher_id for a in assignments})
    if not teacher_ids:
        return {"teachers": []}

    profiles = db.query(TeacherProfile).filter(
        TeacherProfile.id.in_(teacher_ids),
        TeacherProfile.deleted_at.is_(None),
    ).all()
    user_ids = [p.user_id for p in profiles if p.user_id]
    users = {}
    if user_ids:
        from app.models.user import User as UserModel
        users = {u.id: u for u in db.query(UserModel).filter(UserModel.id.in_(user_ids)).all()}

    subject_rows = db.query(TeacherSubject, Subject).join(
        Subject, Subject.id == TeacherSubject.subject_id
    ).filter(
        TeacherSubject.teacher_profile_id.in_(teacher_ids),
        TeacherSubject.deleted_at.is_(None),
    ).all()
    subjects_by_teacher: dict[str, set[str]] = {}
    classes_by_teacher: dict[str, set[str]] = {}
    for ts, subj in subject_rows:
        subjects_by_teacher.setdefault(ts.teacher_profile_id, set()).add(subj.name)
    for a in assignments:
        if a.grade_id in classes:
            classes_by_teacher.setdefault(a.teacher_id, set()).add(classes[a.grade_id])

    teachers = []
    for p in profiles:
        u = users.get(p.user_id)
        teachers.append({
            "teacher_id": p.teacher_id,
            "full_name": u.full_name if u else p.teacher_id,
            "email": u.email if u else None,
            "subjects": sorted(subjects_by_teacher.get(p.id, set())),
            "classes": sorted(classes_by_teacher.get(p.id, set())),
        })
    return {"teachers": teachers}


def get_linked_student_ids(db: Session, current_user: User) -> list[str]:
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")
    links = db.query(ParentStudentLink).filter(
        ParentStudentLink.parent_id == parent.id,
        ParentStudentLink.school_id == current_user.school_id,
        ParentStudentLink.deleted_at.is_(None),
    ).all()
    return [l.student_id for l in links]


@router.get("/parent-portal/invoices")
def parent_invoices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    student_ids = get_linked_student_ids(db, current_user)
    invoices = db.query(Invoice).filter(
        Invoice.student_id.in_(student_ids),
        Invoice.school_id == current_user.school_id,
    ).order_by(Invoice.due_date.desc()).all()
    return [
        {
            "id": inv.id,
            "invoice_number": inv.invoice_number,
            "student_id": inv.student_id,
            "total_amount": inv.total_amount,
            "paid_amount": inv.paid_amount,
            "due_date": inv.due_date.isoformat() if inv.due_date else None,
            "status": inv.status,
        }
        for inv in invoices
    ]


@router.post("/parent-portal/payments")
def parent_make_payment(
    data: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.models.receipt import Receipt
    from app.services.parent_service import get_parent_for_user
    from app.services.receipt_service import create_receipt_from_payment

    student_ids = get_linked_student_ids(db, current_user)
    invoice = db.query(Invoice).filter(
        Invoice.id == data.invoice_id,
        Invoice.school_id == current_user.school_id,
    ).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.student_id not in student_ids:
        raise HTTPException(status_code=403, detail="Invoice does not belong to a linked student")
    if invoice.status == "paid":
        raise HTTPException(status_code=400, detail="Invoice is already paid")

    if not data.idempotency_key:
        data.idempotency_key = f"parent:{current_user.id}:{invoice.id}:{int(datetime.now(UTC).timestamp() // 60)}"
    # The payment always belongs to the invoice's student, whether or not the
    # client echoed the id back. A mismatched id is a client bug, not a choice.
    if data.student_id and data.student_id != invoice.student_id:
        raise HTTPException(status_code=400, detail="Payment student does not match the invoice")
    data.student_id = invoice.student_id
    payment = finance_service.record_payment(db, current_user.school_id, data, current_user.id)

    # Every payment the parent makes must show up in their receipts list
    # (GET /parent-payments/receipts reads Receipt rows, not Payment rows), so
    # the receipt is created here in the same request. An idempotent replay of
    # the same payment reuses its receipt instead of minting a second one.
    receipt = db.query(Receipt).filter(
        Receipt.payment_id == payment.id,
        Receipt.school_id == current_user.school_id,
    ).first()
    if receipt is None:
        parent = get_parent_for_user(db, current_user.id, current_user.school_id)
        if parent is None:
            raise HTTPException(status_code=400, detail="User is not linked to a parent profile")
        receipt = create_receipt_from_payment(
            db, payment, invoice.student_id, parent.id, current_user.school_id, invoice.id
        )
        db.commit()
        db.refresh(receipt)

    return {
        "id": payment.id,
        "payment_number": payment.payment_number,
        "amount": payment.amount,
        "payment_method": payment.payment_method,
        "payment_date": payment.payment_date.isoformat() if payment.payment_date else None,
        "status": "completed",
        "receipt_id": receipt.id,
        "receipt_number": receipt.receipt_number,
    }


@router.get("/parent-portal/profile")
def parent_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The signed-in parent's own profile (ownership-scoped)."""
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")
    return {
        "id": parent.id,
        "parent_id": parent.parent_id,
        "full_name": parent.full_name,
        "first_name": parent.full_name.split(" ")[0] if parent.full_name else "",
        "last_name": " ".join(parent.full_name.split(" ")[1:]) if parent.full_name else "",
        "email": current_user.email,
        "phone": parent.phone_1,
        "phone_2": parent.phone_2,
        "address": parent.address,
        "occupation": parent.occupation,
        "relationship": parent.relationship,
    }


class ParentProfileUpdate(BaseModel):
    phone: str | None = None
    phone_2: str | None = None
    address: str | None = None
    occupation: str | None = None


@router.patch("/parent-portal/profile")
def parent_update_profile(
    data: ParentProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update the signed-in parent's own contact info (ownership-scoped).

    Only contact fields are editable — names/relationship require the school office.
    """
    from app.services.parent_service import get_parent_for_user
    from app.core.audit import log_audit

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    allowed = {"phone": "phone_1", "phone_2": "phone_2", "address": "address", "occupation": "occupation"}
    changes = {db_field: value for key, db_field in allowed.items()
               if (value := getattr(data, key)) is not None}
    if not changes:
        raise HTTPException(status_code=422, detail="No editable fields provided")

    old = {f: getattr(parent, f) for f in changes}
    for field, value in changes.items():
        setattr(parent, field, value)
    db.flush()
    log_audit(
        db, user_id=current_user.id, action="UPDATE", table_name="parents",
        record_id=parent.id, old_data=old, new_data=changes,
        school_id=current_user.school_id,
    )
    db.commit()
    return {"ok": True, "updated_fields": list(changes.keys())}


class AttendanceComment(BaseModel):
    student_id: str
    date: str
    note: str


@router.post("/parent-portal/attendance-comment")
def parent_attendance_comment(
    data: AttendanceComment,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """A parent's note on one of their children's attendance records.

    The note becomes the record's ``reason`` — the same field a teacher sees
    when a day is excused or late — so it stays one timeline, not a second one.
    """
    from datetime import date as date_type
    from app.core.audit import log_audit

    try:
        day = date_type.fromisoformat(data.date)
    except ValueError:
        raise HTTPException(status_code=422, detail="Date must be YYYY-MM-DD")

    linked = get_linked_student_ids(db, current_user)
    if data.student_id not in linked:
        raise HTTPException(status_code=404, detail="Student is not linked to this parent")

    note = data.note.strip()
    if not note:
        raise HTTPException(status_code=422, detail="A note is required")

    record = db.query(Attendance).filter(
        Attendance.student_id == data.student_id,
        Attendance.date == day,
        Attendance.school_id == current_user.school_id,
        Attendance.deleted_at.is_(None),
    ).first()
    if record is None:
        raise HTTPException(status_code=404, detail="No attendance recorded for that day")

    previous = record.reason
    record.reason = note[:500]
    db.flush()
    log_audit(
        db, user_id=current_user.id, action="UPDATE", table_name="attendance",
        record_id=record.id, old_data={"reason": previous}, new_data={"reason": record.reason},
        school_id=current_user.school_id,
    )
    db.commit()
    return {"id": record.id, "reason": record.reason, "date": record.date.isoformat()}
