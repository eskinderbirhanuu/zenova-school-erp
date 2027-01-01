"""Provision isolation + MFA fixtures for the mobile-app contract suite.

Runs INSIDE the school backend container (it imports the backend's own models
only so it can never drift from the schema). Idempotent: re-running reuses the
same rows and resets the two MFA fixture users back to "MFA disabled" so the
MFA contract suite can run again.

Run (example, one-command from the repo root):

  ssh <school> "docker cp fixtures/provision_isolation.py <backend>:/tmp/oca_fixtures.py \
    && docker cp /tmp/oca_fixture_spec.json <backend>:/tmp/oca_fixture_spec.json \
    && docker exec <backend> python /tmp/oca_fixtures.py /tmp/oca_fixture_spec.json \
    && rm -f /tmp/oca_fixtures.py /tmp/oca_fixture_spec.json"

The spec JSON (chmod 600, never committed) holds:

  {
    "password": "<fixture user password>",
    "emails": {
      "foreign_parent": "foreign.parent@example.test",
      "main_parent": "apptest.parent@zenova-demo.com",
      "main_admin": "apptest.admin@zenova-demo.com",
      "mfa_user": "apptest.mfa@zenova-demo.com",
      "bootstrap_user": "apptest.finance@zenova-demo.com"
    },
    "main_school_id": "<optional; defaults to the first active school>"
  }

Outputs ONE JSON line to stdout with the fixture IDs (no passwords) which the
operator merges into the secrets file under `isolation`.
"""
from __future__ import annotations

import json
import sys
import uuid
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

sys.path.insert(0, "/app")

from app.core.security import get_password_hash  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models.academic_year import AcademicYear  # noqa: E402
from app.models.communication import Message, Notification  # noqa: E402
from app.models.invoice import Invoice, InvoiceLine  # noqa: E402
from app.models.parent import Parent  # noqa: E402
from app.models.parent_student_link import ParentStudentLink  # noqa: E402
from app.models.qr_code import QRCode  # noqa: E402
from app.models.role import Role  # noqa: E402
from app.models.school import School  # noqa: E402
from app.models.student import Student  # noqa: E402
from app.models.user import User  # noqa: E402
from app.models.user_role import UserRole  # noqa: E402

FOREIGN_CODE = "oca-foreign-fixture"


def role_id(db, name: str) -> str:
    role = (
        db.query(Role)
        .filter(Role.name == name, Role.school_id.is_(None), Role.deleted_at.is_(None))
        .first()
    )
    if not role:
        raise SystemExit(f"global role {name} missing")
    return role.id


def ensure_user(db, *, email: str, password: str, full_name: str, school_id: str, role: str):
    rid = role_id(db, role)
    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            full_name=full_name,
            hashed_password=get_password_hash(password),
            is_active=True,
            must_change_password=False,
            role_id=rid,
            school_id=school_id,
        )
        db.add(user)
        db.flush()
    else:
        user.role_id = rid
        user.school_id = school_id
        user.is_active = True
        user.must_change_password = False
        user.mfa_enabled = False
        user.mfa_secret = None
        user.mfa_backup_codes = None
    has_link = (
        db.query(UserRole)
        .filter(UserRole.user_id == user.id, UserRole.role_id == rid, UserRole.deleted_at.is_(None))
        .first()
    )
    if not has_link:
        db.add(UserRole(user_id=user.id, role_id=rid, assigned_at=datetime.now(UTC)))
    return user


def main() -> None:
    spec_path = sys.argv[1]
    with open(spec_path, "r", encoding="utf-8") as fh:
        spec = json.load(fh)
    password = spec["password"]
    emails = spec["emails"]

    db = SessionLocal()
    try:
        main_school = None
        if spec.get("main_school_id"):
            main_school = db.query(School).filter(School.id == spec["main_school_id"]).first()
        if not main_school:
            main_school = (
                db.query(School)
                .filter(School.deleted_at.is_(None))
                .order_by(School.created_at.asc())
                .first()
            )
        if not main_school:
            raise SystemExit("no school in database")
        main_id = main_school.id
        main_year = (
            db.query(AcademicYear)
            .filter(AcademicYear.school_id == main_id, AcademicYear.deleted_at.is_(None))
            .first()
        )
        if not main_year:
            raise SystemExit("main school has no academic year")
        main_admin = db.query(User).filter(User.email == emails["main_admin"]).first()
        main_parent_user = db.query(User).filter(User.email == emails["main_parent"]).first()
        if not main_admin or not main_parent_user:
            raise SystemExit("main admin or main parent user missing (run the app seed first)")

        # ── foreign school ───────────────────────────────────────────────
        foreign = db.query(School).filter(School.code == FOREIGN_CODE).first()
        if not foreign:
            foreign = School(
                name="OCA Foreign Fixture School",
                code=FOREIGN_CODE,
                is_active=True,
                is_setup_complete=True,
            )
            db.add(foreign)
            db.flush()
        foreign_year = (
            db.query(AcademicYear)
            .filter(AcademicYear.school_id == foreign.id, AcademicYear.deleted_at.is_(None))
            .first()
        )
        if not foreign_year:
            foreign_year = AcademicYear(
                name="2026/27",
                start_date=date(2026, 9, 1),
                end_date=date(2027, 6, 30),
                is_current=True,
                school_id=foreign.id,
            )
            db.add(foreign_year)
            db.flush()
        foreign_parent_user = ensure_user(
            db,
            email=emails["foreign_parent"],
            password=password,
            full_name="OCA Foreign Parent",
            school_id=foreign.id,
            role="PARENT",
        )
        foreign_parent = (
            db.query(Parent)
            .filter(Parent.user_id == foreign_parent_user.id, Parent.school_id == foreign.id)
            .first()
        )
        if not foreign_parent:
            foreign_parent = Parent(
                parent_id="PAR-OCA-FOR-0001",
                full_name="OCA Foreign Parent",
                relationship="father",
                phone_1="+251911000099",
                school_id=foreign.id,
                user_id=foreign_parent_user.id,
            )
            db.add(foreign_parent)
            db.flush()
        foreign_student = db.query(Student).filter(Student.student_id == "STU-OCA-FOR-00001").first()
        if not foreign_student:
            foreign_student = Student(
                student_id="STU-OCA-FOR-00001",
                first_name="Foreign",
                last_name="Student",
                gender="male",
                date_of_birth=date(2012, 1, 1),
                admission_date=date(2026, 9, 1),
                status="active",
                school_id=foreign.id,
            )
            db.add(foreign_student)
            db.flush()
        if not db.get(ParentStudentLink, {"parent_id": foreign_parent.id, "student_id": foreign_student.id}):
            db.add(
                ParentStudentLink(
                    parent_id=foreign_parent.id,
                    student_id=foreign_student.id,
                    school_id=foreign.id,
                    relationship="father",
                    is_primary=True,
                )
            )
        foreign_invoice = (
            db.query(Invoice)
            .filter(Invoice.invoice_number == "INV-OCA-FOREIGN-01", Invoice.school_id == foreign.id)
            .first()
        )
        if not foreign_invoice:
            foreign_invoice = Invoice(
                invoice_number="INV-OCA-FOREIGN-01",
                student_id=foreign_student.id,
                academic_year_id=foreign_year.id,
                issue_date=date.today(),
                due_date=date.today() + timedelta(days=14),
                total_amount=Decimal("1234.00"),
                paid_amount=Decimal("0.00"),
                status="sent",
                currency_code="ETB",
                school_id=foreign.id,
                created_by=foreign_parent_user.id,
            )
            db.add(foreign_invoice)
            db.flush()
            db.add(
                InvoiceLine(
                    invoice_id=foreign_invoice.id,
                    school_id=foreign.id,
                    description="Foreign tuition",
                    amount=Decimal("1234.00"),
                )
            )
        foreign_qr = (
            db.query(QRCode)
            .filter(QRCode.reference_id == foreign_student.id, QRCode.school_id == foreign.id)
            .first()
        )
        if not foreign_qr:
            foreign_qr = QRCode(
                uuid=str(uuid.uuid4()),
                encrypted_token="oca-foreign-fixture",
                reference_type="student",
                reference_id=foreign_student.id,
                school_id=foreign.id,
                is_active=True,
            )
            db.add(foreign_qr)
        foreign_notif = (
            db.query(Notification)
            .filter(Notification.user_id == foreign_parent_user.id, Notification.notification_type == "oca_fixture")
            .first()
        )
        if not foreign_notif:
            foreign_notif = Notification(
                user_id=foreign_parent_user.id,
                school_id=foreign.id,
                title="Foreign fixture notification",
                message="Belongs to the foreign school only",
                notification_type="oca_fixture",
                is_read=False,
            )
            db.add(foreign_notif)
        foreign_msg = (
            db.query(Message)
            .filter(Message.recipient_id == foreign_parent_user.id, Message.subject == "OCA foreign message")
            .first()
        )
        if not foreign_msg:
            foreign_msg = Message(
                sender_id=foreign_parent_user.id,
                recipient_id=foreign_parent_user.id,
                subject="OCA foreign message",
                message="Belongs to the foreign school only",
                is_read=False,
                school_id=foreign.id,
            )
            db.add(foreign_msg)

        # ── same-school other child (NOT linked to the main parent) ──────
        other_child = db.query(Student).filter(Student.student_id == "STU-OCA-OTHER-01").first()
        if not other_child:
            other_child = Student(
                student_id="STU-OCA-OTHER-01",
                first_name="Other",
                last_name="Child",
                gender="female",
                date_of_birth=date(2011, 2, 2),
                admission_date=date(2026, 9, 1),
                status="active",
                school_id=main_id,
            )
            db.add(other_child)
            db.flush()
        other_invoice = (
            db.query(Invoice)
            .filter(Invoice.invoice_number == "INV-OCA-OTHER-01", Invoice.school_id == main_id)
            .first()
        )
        if not other_invoice:
            other_invoice = Invoice(
                invoice_number="INV-OCA-OTHER-01",
                student_id=other_child.id,
                academic_year_id=main_year.id,
                issue_date=date.today(),
                due_date=date.today() + timedelta(days=14),
                total_amount=Decimal("7777.00"),
                paid_amount=Decimal("0.00"),
                status="sent",
                currency_code="ETB",
                school_id=main_id,
                created_by=main_admin.id,
            )
            db.add(other_invoice)
            db.flush()
            db.add(
                InvoiceLine(
                    invoice_id=other_invoice.id,
                    school_id=main_id,
                    description="Other child tuition",
                    amount=Decimal("7777.00"),
                )
            )

        # ── positive fixtures owned by the main parent ───────────────────
        main_notif = (
            db.query(Notification)
            .filter(Notification.user_id == main_parent_user.id, Notification.notification_type == "oca_fixture")
            .first()
        )
        if not main_notif:
            main_notif = Notification(
                user_id=main_parent_user.id,
                school_id=main_id,
                title="OCA fixture notice",
                message="Fixture notification for contract checks",
                notification_type="oca_fixture",
                is_read=False,
            )
            db.add(main_notif)
        main_msg = (
            db.query(Message)
            .filter(Message.recipient_id == main_parent_user.id, Message.subject == "OCA fixture message")
            .first()
        )
        if not main_msg:
            main_msg = Message(
                sender_id=main_admin.id,
                recipient_id=main_parent_user.id,
                subject="OCA fixture message",
                message="Fixture message for contract checks",
                is_read=False,
                school_id=main_id,
            )
            db.add(main_msg)

        # ── MFA fixture users (always reset to MFA disabled) ─────────────
        mfa_user = ensure_user(
            db,
            email=emails["mfa_user"],
            password=password,
            full_name="OCA MFA Teacher",
            school_id=main_id,
            role="TEACHER",
        )
        bootstrap_user = ensure_user(
            db,
            email=emails["bootstrap_user"],
            password=password,
            full_name="OCA Bootstrap Finance",
            school_id=main_id,
            role="FINANCE",
        )
        db.commit()

        out = {
            "main_school_id": main_id,
            "foreign_school_id": foreign.id,
            "foreign_parent_user_id": foreign_parent_user.id,
            "foreign_parent_id": foreign_parent.id,
            "foreign_student_id": foreign_student.id,
            "foreign_invoice_id": foreign_invoice.id,
            "foreign_qr_uuid": foreign_qr.uuid,
            "foreign_notification_id": foreign_notif.id,
            "foreign_message_id": foreign_msg.id,
            "other_child_id": other_child.id,
            "other_child_code": other_child.student_id,
            "other_child_invoice_id": other_invoice.id,
            "same_school_notification_id": main_notif.id,
            "same_school_message_id": main_msg.id,
            "mfa_user_email": mfa_user.email,
            "bootstrap_user_email": bootstrap_user.email,
        }
        print(json.dumps(out))
    finally:
        db.close()


if __name__ == "__main__":
    main()
