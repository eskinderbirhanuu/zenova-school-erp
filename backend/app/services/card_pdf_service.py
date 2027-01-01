import io

from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session
from app.models.student_card import StudentCard
from app.models.staff_card import StaffCard
from app.models.parent_card import ParentCard
from app.models.employee_card import EmployeeCard
from app.models.student import Student
from app.models.class_ import ClassGrade
from app.models.section import Section
from app.models.staff_profile import StaffProfile
from app.models.parent import Parent
from app.models.user import User
from app.models.school import School
from app.models.card_design import CardDesign
from app.models.employee_card import EmployeeCard
from app.models.parent import Parent
from app.models.parent_card import ParentCard
from app.models.school import School
from app.models.staff_card import StaffCard
from app.models.staff_profile import StaffProfile
from app.models.student import Student
from app.models.student_card import StudentCard
from app.models.user import User

CARD_W = 85 * mm
CARD_H = 54 * mm

# --- Per-audience visual language -------------------------------------------
# Each printed card audience gets a visibly distinct layout + accent + label.
# Values are (accent hex, front style, card label, back note).
_AUDIENCE_STYLES = {
    "student":  {"accent": "#2563eb", "style": "band",   "label": "STUDENT CARD",      "note": "If found, please return to the issuing school."},
    "teacher":  {"accent": "#7c3aed", "style": "stripe", "label": "TEACHER ID",        "note": "Faculty identification — property of the school."},
    "staff":    {"accent": "#0f766e", "style": "footer", "label": "STAFF ID",          "note": "Staff identification — property of the school."},
    "parent":   {"accent": "#d97706", "style": "tint",   "label": "PARENT / GUARDIAN", "note": "Authorized for student pick-up and school access."},
    "corporate": {"accent": "#334155", "style": "header", "label": "CORPORATE ID",     "note": "Corporate identification — property of the company."},
}


def _resolve_staff_audience(db: Session, staff_profile) -> str:
    """Teachers vs non-teaching staff: linked user's role name decides."""
    try:
        u = db.query(User).filter(User.id == staff_profile.user_id).first()
        if u:
            for role in getattr(u, "roles", None) or []:
                if "TEACHER" in (getattr(role, "name", "") or "").upper():
                    return "teacher"
    except Exception:
        pass
    return "staff"


def _load_logo(logo_url: str | None):
    if not logo_url:
        return None
    try:
        # Locally uploaded logos are stored under uploads/images (or legacy
        # /uploads) and referenced by URL path — read them from disk because
        # reportlab cannot fetch a relative URL.
        import os
        rel = None
        for prefix in ("/api/v1/uploads/", "/uploads/"):
            if logo_url.startswith(prefix):
                rel = logo_url[len(prefix):]
                break
        if rel:
            for base in ("uploads", os.path.join(os.path.dirname(__file__), "..", "..", "uploads")):
                candidate = os.path.normpath(os.path.join(base, rel))
                if os.path.commonpath([os.path.abspath(base), os.path.abspath(candidate)]) == os.path.abspath(base) and os.path.isfile(candidate):
                    return ImageReader(candidate)
            return None
        return ImageReader(logo_url)
    except Exception:
        return None


def _draw_zenova_watermark(c: canvas.Canvas, w: float, h: float):
    c.saveState()
    c.setFillColor(colors.Color(0, 0, 0, alpha=0.04))
    c.setFont("Helvetica-Bold", 28)
    c.translate(w / 2, h / 2)
    c.rotate(-15)
    c.drawCentredString(0, 0, "ZENOVA")
    c.restoreState()


def _draw_front(
    c: canvas.Canvas,
    school_name: str,
    full_name: str,
    ref_id: str,
    person_id: str,
    card_tier: str,
    logo: ImageReader | None,
    audience: str = "student",
):
    style = _AUDIENCE_STYLES.get(audience, _AUDIENCE_STYLES["student"])
    accent = colors.HexColor(style["accent"])
    front_style = style["style"]
    label = style["label"]

    tier_label = "DESFire EV2" if card_tier == "premium" else "MIFARE Classic 1K"
    tier_color = colors.HexColor("#f59e0b") if card_tier == "premium" else colors.HexColor("#3b82f6")

    dark = colors.HexColor("#1e293b")

    c.saveState()
    c.setFillColor(colors.white)
    c.rect(0, 0, CARD_W, CARD_H, fill=1, stroke=0)

    # --- audience background treatment --------------------------------------
    if front_style == "band":  # student: solid accent band across the top
        c.setFillColor(accent)
        c.rect(0, CARD_H - 10 * mm, CARD_W, 10 * mm, fill=1, stroke=0)
    elif front_style == "stripe":  # teacher: slim vertical stripe on the left
        c.setFillColor(accent)
        c.rect(0, 0, 3 * mm, CARD_H, fill=1, stroke=0)
        c.setFillColor(accent)
        c.rect(10, CARD_H - 40, 58, 1.4, fill=1, stroke=0)
    elif front_style == "footer":  # staff: accent band across the bottom
        c.setFillColor(accent)
        c.rect(0, 0, CARD_W, 8 * mm, fill=1, stroke=0)
        c.setFillColor(accent)
        c.rect(0, CARD_H - 2, CARD_W, 2, fill=1, stroke=0)
    elif front_style == "tint":  # parent: light tinted card + label chip
        c.setFillColor(colors.Color(0.85, 0.47, 0.02, alpha=0.10))
        c.rect(0, 0, CARD_W, CARD_H, fill=1, stroke=0)
    elif front_style == "header":  # corporate: dark full-width header band
        c.setFillColor(accent)
        c.rect(0, CARD_H - 12 * mm, CARD_W, 12 * mm, fill=1, stroke=0)

    _draw_zenova_watermark(c, CARD_W, CARD_H)

    # --- text colors depend on whether the top zone sits on a band ----------
    on_dark_top = front_style in ("band", "header")
    name_color = dark

    # School logo area
    if logo:
        c.drawImage(logo, 10, CARD_H - 22, width=18, height=18, preserveAspectRatio=True)
    c.setFont("Helvetica-Bold", 8)
    c.setFillColor(colors.white if on_dark_top else dark)
    c.drawString(32, CARD_H - 12, school_name[:30])

    # Tier badge (right-aligned so long tier names never clip)
    c.setFillColor(colors.white if on_dark_top else tier_color)
    c.setFont("Helvetica-Bold", 6)
    c.drawRightString(CARD_W - 10, CARD_H - 12, tier_label)

    # Audience label
    c.setFont("Helvetica-Bold", 6.5)
    if on_dark_top:
        c.setFillColor(colors.white)
        c.drawString(32, CARD_H - 22, label)
    elif front_style in ("stripe", "footer"):
        c.setFillColor(accent if front_style == "stripe" else dark)
        c.drawString(10, CARD_H - 22, label)
    elif front_style == "tint":
        c.setFillColor(accent)
        chip_w = c.stringWidth(label, "Helvetica-Bold", 6.5) + 10
        c.roundRect(10, CARD_H - 50, chip_w, 11, 3, fill=1, stroke=0)
        c.setFillColor(colors.white)
        c.drawString(15, CARD_H - 47, label)
    else:
        c.setFillColor(accent)
        c.drawString(10, CARD_H - 22, label)

    # Name (corporate header pushes it below the band)
    c.setFillColor(name_color)
    c.setFont("Helvetica-Bold", 14)
    name_y = CARD_H - 50 if front_style == "header" else CARD_H - 36
    c.drawString(10, name_y, full_name[:28])

    if front_style == "header":
        c.setFillColor(dark)
        c.setFont("Helvetica", 8)
        c.drawString(10, name_y - 12, ref_id)
        c.setFont("Helvetica", 7)
        c.drawString(10, name_y - 22, person_id[:30])
    elif front_style == "tint":
        # chip occupies the ref_id slot — shift the data lines down
        c.setFillColor(dark)
        c.setFont("Helvetica", 8)
        c.drawString(10, CARD_H - 62, ref_id)
        c.setFont("Helvetica", 7)
        c.drawString(10, CARD_H - 72, person_id[:30])
    else:
        c.setFillColor(dark)
        c.setFont("Helvetica", 8)
        c.drawString(10, CARD_H - 48, ref_id)
        c.setFont("Helvetica", 7)
        c.drawString(10, CARD_H - 56, person_id[:30])

    # Branding
    if front_style == "footer":
        c.setFillColor(colors.white)
        c.setFont("Helvetica", 5)
        c.drawString(10, 9, "Powered By ZENOVA")
        c.setFillColor(colors.white)
        c.drawCentredString(CARD_W / 2, 9, label)
        c.drawString(CARD_W - 50, 9, tier_label)
    else:
        c.setFillColor(colors.Color(0, 0, 0, alpha=0.3))
        c.setFont("Helvetica", 5)
        c.drawString(10, 3, "Powered By ZENOVA")
        c.drawString(CARD_W - 50, 3, tier_label)

    c.restoreState()


def _draw_back(
    c: canvas.Canvas,
    school_name: str,
    address: str,
    emergency: str,
    website: str,
    card_tier: str,
    logo: ImageReader | None,
    audience: str = "student",
):
    style = _AUDIENCE_STYLES.get(audience, _AUDIENCE_STYLES["student"])
    accent = colors.HexColor(style["accent"])

    c.saveState()
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.rect(0, 0, CARD_W, CARD_H, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#1e293b"))

    _draw_zenova_watermark(c, CARD_W, CARD_H)

    # QR placeholder
    c.setStrokeColor(colors.Color(0, 0, 0, alpha=0.2))
    c.setLineWidth(0.5)
    c.rect(CARD_W / 2 - 12, CARD_H / 2 - 12, 24, 24)
    c.setFont("Helvetica", 5)
    c.setFillColor(colors.Color(0, 0, 0, alpha=0.3))
    c.drawCentredString(CARD_W / 2, CARD_H / 2 - 2, "QR Code")

    c.setFillColor(colors.Color(0, 0, 0, alpha=0.5))
    c.setFont("Helvetica", 6)
    c.drawString(10, CARD_H - 22, f"{school_name}")
    c.drawString(10, CARD_H - 30, emergency)

    c.setFont("Helvetica", 5)
    c.drawString(10, CARD_H - 38, address)
    c.drawString(10, CARD_H - 44, website)

    # Audience-specific possession note + accent bar
    c.setFont("Helvetica-Oblique", 5.5)
    c.setFillColor(accent)
    c.drawString(10, CARD_H - 52, style["note"][:52])
    c.setFillColor(accent)
    c.rect(0, 0, CARD_W, 4 * mm, fill=1, stroke=0)

    # Footer
    c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
    c.setFont("Helvetica", 5)
    c.drawCentredString(CARD_W / 2, 5, "ZENOVA NFC Technology")

    c.restoreState()


def _get_person_info(db: Session, card_type: str, reference_id: str, school_id: str | None = None) -> dict | None:
    if card_type == "student":
        card = db.query(StudentCard).filter(StudentCard.student_id == reference_id).first()
        if not card:
            return None
        q = db.query(Student).filter(Student.id == reference_id)
        if school_id is not None:
            q = q.filter(Student.school_id == school_id)
        s = q.first()
        if not s:
            return None
        school = db.query(School).filter(School.id == s.school_id).first()
        # Print human-readable names, never raw ids. Scoped to the student's school.
        grade = (
            db.query(ClassGrade).filter(ClassGrade.id == s.grade_id, ClassGrade.school_id == s.school_id).first()
            if s.grade_id else None
        )
        section = (
            db.query(Section).filter(Section.id == s.section_id, Section.school_id == s.school_id).first()
            if s.section_id else None
        )
        return {
            "full_name": " ".join(filter(None, [s.first_name, s.middle_name, s.last_name])),
            "ref_id": s.student_id,
            "person_id": f"{grade.name if grade else '-'} / {section.name if section else '-'}",
            "school": school,
            "card_tier": card.card_tier,
            "audience": "student",
        }
    elif card_type == "staff":
        card = db.query(StaffCard).filter(StaffCard.staff_profile_id == reference_id).first()
        if not card:
            return None
        q = db.query(StaffProfile).filter(StaffProfile.id == reference_id)
        if school_id is not None:
            q = q.filter(StaffProfile.school_id == school_id)
        sp = q.first()
        if not sp:
            return None
        u = db.query(User).filter(User.id == sp.user_id).first()
        school = db.query(School).filter(School.id == sp.school_id).first()
        return {
            "full_name": u.full_name if u else "Staff",
            "ref_id": sp.staff_id,
            "person_id": sp.department or "",
            "school": school,
            "card_tier": card.card_tier,
            "audience": _resolve_staff_audience(db, sp),
        }
    elif card_type == "parent":
        card = db.query(ParentCard).filter(ParentCard.parent_id == reference_id).first()
        if not card:
            return None
        q = db.query(Parent).filter(Parent.id == reference_id)
        if school_id is not None:
            q = q.filter(Parent.school_id == school_id)
        p = q.first()
        if not p:
            return None
        school = db.query(School).filter(School.id == p.school_id).first()
        return {
            "full_name": p.full_name,
            "ref_id": p.parent_id or "",
            "person_id": p.phone_1 or "",
            "school": school,
            "card_tier": card.card_tier,
            "audience": "parent",
        }
    elif card_type == "employee":
        card = db.query(EmployeeCard).filter(EmployeeCard.employee_id == reference_id).first()
        if not card:
            return None
        from app.models.corporate_employee import CorporateEmployee
        ce = db.query(CorporateEmployee).filter(CorporateEmployee.id == reference_id).first()
        if not ce:
            return None
        return {
            "full_name": ce.full_name,
            "ref_id": ce.employee_id,
            "person_id": ce.position or "",
            "school": None,
            "card_tier": card.card_tier,
            "audience": "corporate",
        }
    return None


def generate_card_pdf(db: Session, card_type: str, reference_id: str, school_id: str | None = None) -> bytes | None:
    info = _get_person_info(db, card_type, reference_id, school_id)
    if not info:
        return None

    school = info["school"]
    school_name = school.name if school else "ZENOVA"
    address = school.address if school and school.address else "Addis Ababa, Ethiopia"
    emergency = f"Emergency: {school.phone}" if school and school.phone else "Emergency: +251-911-000000"
    website = school.website if school and school.website else "www.zenova.edu.et"

    design = None
    if school:
        design = db.query(CardDesign).filter(CardDesign.school_id == school.id).first()

    logo_url = design.logo_url if design and design.logo_url else (school.logo_url if school else None)
    logo = _load_logo(logo_url)

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(CARD_W, CARD_H))

    # Front
    audience = info.get("audience", "student")
    _draw_front(
        c, school_name, info["full_name"], info["ref_id"],
        info["person_id"], info["card_tier"], logo, audience,
    )
    c.showPage()

    # Back
    _draw_back(c, school_name, address, emergency, website, info["card_tier"], logo, audience)
    c.showPage()

    c.save()
    buf.seek(0)
    return buf.getvalue()
