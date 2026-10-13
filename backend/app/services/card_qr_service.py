import io

import qrcode
from sqlalchemy.orm import Session

from app.models.employee_card import EmployeeCard
from app.models.parent_card import ParentCard
from app.models.staff_card import StaffCard
from app.models.student_card import StudentCard
from app.utils.uid_hash import hash_card_uid


def generate_card_qr_png(card_uid: str) -> bytes:
    """Generate a QR code PNG image containing the card UID."""
    qr = qrcode.QRCode(box_size=6, border=2)
    qr.add_data(card_uid)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf.getvalue()


def resolve_card_type(card_uid: str, db: Session, school_id: str | None = None) -> str | None:
    """Check which table a card UID belongs to.

    Tenant isolation: when a school context is supplied, only cards belonging
    to that school match — identical card UIDs across schools can never be
    confused with each other. A None school_id (superuser) matches any school.
    """
    uid_hash = hash_card_uid(card_uid)
    def _match(model):
        query = db.query(model).filter(model.card_uid == uid_hash)
        if school_id:
            query = query.filter(model.school_id == school_id)
        return query.first()
    if _match(StudentCard):
        return "student"
    if _match(StaffCard):
        return "staff"
    if _match(ParentCard):
        return "parent"
    if _match(EmployeeCard):
        return "employee"
    return None
