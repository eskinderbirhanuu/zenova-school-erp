import logging

from fastapi import APIRouter, Depends, HTTPException, status
from app.core.feature_flags import require_feature
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, require_licensed_feature
from app.api.v1.deps import rate_limit as _rate_limit
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.user import User
from app.schemas.nfc_v2 import (
    BulkAssignItem,
    BulkAssignResult,
    CardPrintRequestCreate,
    CardPrintRequestResponse,
    EmployeeCardResponse,
    PrintDeskAssignRequest,
    NfcAssignRequest,
    NfcScanLogResponse,
    NfcScanRequest,
    NfcScanResponse,
    ParentCardResponse,
    StaffCardResponse,
    StudentCardResponse,
)
from app.services import nfc_v2_service
from app.core.auth_deps import require_control_center_staff

logger = logging.getLogger(__name__)

router = APIRouter(dependencies=[Depends(require_feature('nfc'))],tags=["nfc"])

NFC_PUBLIC_LOOKUP_LIMIT = _rate_limit("nfc_public_lookup", limit=60, window_seconds=60)


@router.post("/nfc/student/assign", response_model=StudentCardResponse, status_code=status.HTTP_201_CREATED)
def assign_student_card(
    data: NfcAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("nfc")),
):
    try:
        card = nfc_v2_service.assign_student_card(db, data.reference_id, data.card_uid, current_user.id, data.card_tier)
        return StudentCardResponse.model_validate(card)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))


@router.post("/nfc/staff/assign", response_model=StaffCardResponse, status_code=status.HTTP_201_CREATED)
def assign_staff_card(
    data: NfcAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("nfc")),
):
    try:
        card = nfc_v2_service.assign_staff_card(db, data.reference_id, data.card_uid, current_user.id, data.card_tier)
        return StaffCardResponse.model_validate(card)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))


@router.post("/nfc/parent/assign", response_model=ParentCardResponse, status_code=status.HTTP_201_CREATED)
def assign_parent_card(
    data: NfcAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("nfc")),
):
    try:
        card = nfc_v2_service.assign_parent_card(db, data.reference_id, data.card_uid, current_user.id, data.card_tier)
        return ParentCardResponse.model_validate(card)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))


@router.post("/nfc/employee/assign", response_model=EmployeeCardResponse, status_code=status.HTTP_201_CREATED)
def assign_employee_card(
    data: NfcAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("nfc")),
):
    try:
        card = nfc_v2_service.assign_employee_card(db, data.reference_id, data.card_uid, current_user.id, data.card_tier)
        return EmployeeCardResponse.model_validate(card)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))


@router.post("/nfc/bulk-assign", response_model=BulkAssignResult, status_code=status.HTTP_200_OK)
def bulk_assign_cards(
    items: list[BulkAssignItem],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
    _: None = Depends(require_licensed_feature("nfc")),
):
    result = nfc_v2_service.bulk_assign_cards(
        db, [item.model_dump() for item in items], current_user.id
    )
    return BulkAssignResult(**result)


@router.get("/nfc/public/lookup")
def public_lookup_card(
    card_uid: str,
    db: Session = Depends(get_db),
    _=Depends(NFC_PUBLIC_LOOKUP_LIMIT),
):
    """Public endpoint — no authentication required.
    Returns ONLY whether the card belongs to ZENOVA, with contact info.
    NEVER returns any personal identifiable information."""
    return nfc_v2_service.public_lookup_card(db, card_uid)


@router.post("/nfc/scan", response_model=NfcScanResponse)
async def scan_nfc_card(
    data: NfcScanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = nfc_v2_service.scan_nfc(db, data.card_uid, data.scan_type, data.reader_location)
    if not result["success"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=result["message"])
    # Broadcast NFC scan event to connected WebSocket clients
    broadcast_payload = result.pop("_broadcast", None)
    if broadcast_payload:
        from app.services.scan_event_manager import scan_event_manager
        try:
            await scan_event_manager.broadcast("nfc-scans", broadcast_payload)
        except Exception:
            logger.warning("WebSocket broadcast failed during NFC scan")
    return NfcScanResponse(**result)


@router.get("/nfc/student/by-card/{card_uid}")
def get_student_by_card_uid(
    card_uid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    student = nfc_v2_service.get_student_by_card(db, card_uid, current_user.school_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found for this card")
    return {
        "student_id": student.student_id,
        "first_name": student.first_name,
        "middle_name": student.middle_name,
        "last_name": student.last_name,
        "photo_url": student.photo_url,
        "grade_id": student.grade_id,
        "section_id": student.section_id,
        "status": student.status,
    }


@router.get("/nfc/staff/by-card/{card_uid}")
def get_staff_by_card_uid(
    card_uid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = nfc_v2_service.get_staff_by_card(db, card_uid, current_user.school_id)
    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Staff not found for this card")
    return {
        "staff_id": result["staff_profile"].staff_id,
        "full_name": result["user"].full_name,
        "department": result["staff_profile"].department,
        "photo_url": result["user"].photo_url,
        "email": result["user"].email,
    }


@router.get("/nfc/parent/by-card/{card_uid}")
def get_parent_by_card_uid(
    card_uid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    parent = nfc_v2_service.get_parent_by_card(db, card_uid, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent not found for this card")
    return {
        "parent_id": parent.parent_id,
        "full_name": parent.full_name,
        "phone_1": parent.phone_1,
        "photo_url": parent.photo_url,
    }


@router.get("/nfc/employee/by-card/{card_uid}")
def get_employee_by_card_uid(
    card_uid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = nfc_v2_service.get_employee_by_card(db, card_uid, current_user.school_id)
    if not result:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found for this card")
    emp = result["employee"]
    return {
        "employee_id": emp.employee_id,
        "full_name": emp.full_name,
        "department_id": emp.department_id,
        "position": emp.position,
        "photo_url": emp.photo_url,
    }


@router.patch("/nfc/card/{card_type}/{card_id}/status")
def update_nfc_card_status(
    card_type: str,
    card_id: str,
    status: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
):
    ok = nfc_v2_service.update_card_status(db, card_type, card_id, status, current_user.id)
    if not ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found")
    return {"detail": "Card status updated"}


@router.post("/nfc/print-request", response_model=CardPrintRequestResponse, status_code=status.HTTP_201_CREATED)
def create_print_request(
    data: CardPrintRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.CARD_PRINT, Permission.CARD_PRINT_REQUEST),
):
    req = nfc_v2_service.request_card_print(db, data.card_type, data.reference_id, current_user.id, data.notes, current_user.school_id)
    return CardPrintRequestResponse.model_validate(req)


@router.get("/nfc/print-requests", response_model=list[CardPrintRequestResponse])
def list_print_requests(
    status_filter: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.CARD_PRINT, Permission.CARD_PRINT_REQUEST),
):
    reqs = nfc_v2_service.list_print_requests(db, status_filter, current_user.school_id)
    return [CardPrintRequestResponse.model_validate(r) for r in reqs]


@router.patch("/nfc/print-request/{request_id}/process", response_model=CardPrintRequestResponse)
def process_print_request(
    request_id: str,
    action: str = "approve",
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
):
    req = nfc_v2_service.process_print_request(db, request_id, current_user.id, action)
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Print request not found")
    return CardPrintRequestResponse.model_validate(req)


@router.get("/nfc/print-card/{card_type}/{reference_id}")
def download_card_pdf(
    card_type: str,
    reference_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
):
    from app.services.card_pdf_service import generate_card_pdf
    pdf_bytes = generate_card_pdf(db, card_type, reference_id, current_user.school_id)
    if not pdf_bytes:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card or person not found")
    return StreamingResponse(
        iter([pdf_bytes]),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={card_type}_{reference_id}.pdf"},
    )


@router.get("/nfc/card-qr/{card_uid}")
def get_card_qr_code(
    card_uid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
):
    from app.services.card_qr_service import generate_card_qr_png, resolve_card_type
    card_type = resolve_card_type(card_uid, db, current_user.school_id if not current_user.is_superuser else None)
    if not card_type:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Card not found")
    png = generate_card_qr_png(card_uid)
    return StreamingResponse(
        iter([png]),
        media_type="image/png",
        headers={"Content-Disposition": f"inline; filename=card_{card_uid}.png"},
    )


@router.post("/nfc/print-desk/assign-card")
def print_desk_assign_card(
    data: PrintDeskAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
):
    """Bind an NFC card UID to a student/staff/parent — printing team only."""
    try:
        if data.card_type == "student":
            nfc_v2_service.assign_student_card(db, data.reference_id, data.card_uid, current_user.id, data.card_tier)
        elif data.card_type == "staff":
            nfc_v2_service.assign_staff_card(db, data.reference_id, data.card_uid, current_user.id, data.card_tier)
        else:
            nfc_v2_service.assign_parent_card(db, data.reference_id, data.card_uid, current_user.id, data.card_tier)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e))
    if data.request_id:
        nfc_v2_service.process_print_request(db, data.request_id, current_user.id, "print")
    return {"detail": "NFC card assigned", "card_type": data.card_type, "reference_id": data.reference_id}


@router.get("/nfc/print-desk/qr-sheet")
def print_desk_qr_sheet(
    student_ids: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_control_center_staff()),
):
    """Printable QR label sheet (PDF) — control-center printing team only."""
    import io as _io

    from reportlab.lib.pagesizes import A4
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas as pdfcanvas

    from app.models.student import Student
    from app.services import qr_service
    from app.services.card_qr_service import generate_card_qr_png

    refs = [r.strip() for r in student_ids.split(",") if r.strip()][:60]
    if not refs:
        raise HTTPException(status_code=400, detail="student_ids is required")
    school_id = None if current_user.is_superuser else current_user.school_id
    labels = []
    for ref in refs:
        q = db.query(Student).filter(Student.id == ref)
        if school_id:
            q = q.filter(Student.school_id == school_id)
        student = q.first()
        if not student:
            q = db.query(Student).filter(Student.student_id == ref)
            if school_id:
                q = q.filter(Student.school_id == school_id)
            student = q.first()
        if not student:
            continue
        qr = qr_service.get_qr_by_reference(db, "student", student.id, student.school_id)
        if not qr:
            qr = qr_service.generate_qr(db, "student", student.id, student.school_id, student.branch_id, user_id=current_user.id)
        labels.append((f"{student.first_name} {student.last_name}", student.student_id, qr.uuid))
    if not labels:
        raise HTTPException(status_code=404, detail="No students found")

    buf = _io.BytesIO()
    page_w, page_h = A4
    c = pdfcanvas.Canvas(buf, pagesize=A4)
    margin, cols, rows = 24, 3, 7
    cell_w = (page_w - 2 * margin) / cols
    cell_h = (page_h - 2 * margin) / rows
    for idx, (name, sid, uuid_val) in enumerate(labels):
        pos = idx % (cols * rows)
        if idx and pos == 0:
            c.showPage()
        col, row = pos % cols, pos // cols
        x = margin + col * cell_w
        y = page_h - margin - (row + 1) * cell_h
        c.setLineWidth(0.6)
        c.rect(x + 4, y + 4, cell_w - 8, cell_h - 8)
        qr_size = 64
        png = generate_card_qr_png(uuid_val)
        c.drawImage(ImageReader(_io.BytesIO(png)), x + 12, y + (cell_h - qr_size) / 2, qr_size, qr_size)
        tx = x + 12 + qr_size + 6
        c.setFont("Helvetica-Bold", 8.5)
        c.drawString(tx, y + cell_h - 26, name[:24])
        c.setFont("Helvetica", 7.5)
        c.drawString(tx, y + cell_h - 38, sid)
        c.setFont("Courier", 5.5)
        c.drawString(tx, y + cell_h - 50, uuid_val[:28])
    c.save()
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=student_qr_labels.pdf"},
    )


@router.get("/nfc/cards/recent")
def list_recent_cards(
    limit: int = 10,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Latest assigned NFC cards for the caller's school (all card types)."""
    cards = nfc_v2_service.list_recent_cards(
        db,
        None if current_user.is_superuser else current_user.school_id,
        min(max(limit, 1), 50),
    )
    return [
        {
            "card_type": c["card_type"],
            "card_id": c["card_id"],
            "reference_id": c["reference_id"],
            "card_uid": c["card_uid"],
            "card_tier": c["card_tier"],
            "status": c["status"],
            "assigned_at": c["assigned_at"].isoformat() if c["assigned_at"] else None,
        }
        for c in cards
    ]


@router.get("/nfc/scan-logs", response_model=list[NfcScanLogResponse])
def list_nfc_scan_logs(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.AUDIT_VIEW),
):
    school_id = current_user.school_id if not current_user.is_superuser else None
    logs = nfc_v2_service.list_scan_logs(db, school_id)
    return [NfcScanLogResponse.model_validate(l) for l in logs]
