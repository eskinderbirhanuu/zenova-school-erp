"""Parent Payment API Endpoints."""
import logging
from decimal import Decimal

logger = logging.getLogger(__name__)
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.config import settings
from app.core.payment_gateway import PaymentGatewayFactory
from app.database import get_db
from app.models.invoice import Invoice
from app.models.parent import Parent
from app.models.parent_student_link import ParentStudentLink
from app.models.payment import Payment
from app.models.payment_session import PaymentSession
from app.models.receipt import Receipt
from app.models.student import Student
from app.models.user import User
from app.services.parent_payment_service import (
    verify_chapa_against_session,
    get_parent_dashboard,
    get_parent_children_invoices,
    create_payment_session,
    process_chapa_payment,
    request_refund,
    approve_refund,
    process_refund,
    get_receipt_by_id,
    PaymentError,
    approve_refund,
    create_payment_session,
    get_parent_children_invoices,
    get_parent_dashboard,
    get_receipt_by_id,
    process_chapa_payment,
    process_refund,
    request_refund,
)
from app.services.receipt_service import generate_receipt_pdf
from app.core.audit import log_audit
from app.core.permissions import require_permission, Permission

router = APIRouter(tags=["parent-payments"])


@router.get("/parent-payments/dashboard")
def parent_payment_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get parent payment dashboard with outstanding balances."""
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    return get_parent_dashboard(db, parent.id, current_user.school_id)


@router.get("/parent-payments/invoices")
def parent_invoices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all invoices for parent's children."""
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    return get_parent_children_invoices(db, parent.id, current_user.school_id)


@router.post("/parent-payments/create-session")
def create_payment_session_endpoint(
    student_id: str,
    amount: Decimal,
    payment_method: str,
    invoice_id: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a payment session for online payment."""
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    try:
        session = create_payment_session(
            db=db,
            parent_id=parent.id,
            student_id=student_id,
            invoice_id=invoice_id,
            amount=amount,
            payment_method=payment_method,
            school_id=current_user.school_id,
        )
        return {
            "session_id": session.session_id,
            "amount": session.amount,
            "currency": session.currency,
            "status": session.status,
            "expires_at": session.expires_at.isoformat(),
        }
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/parent-payments/chapa/initialize")
def initialize_chapa_payment(
    session_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Initialize a payment session via the configured gateway."""
    if not settings.feature_chapa:
        raise HTTPException(status_code=503, detail="Chapa is not available")
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")
    session = db.query(PaymentSession).filter(
        PaymentSession.session_id == session_id,
        PaymentSession.parent_id == parent.id,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Payment session not found")

    if session.status != "pending":
        raise HTTPException(status_code=400, detail=f"Session is already {session.status}")

    student = db.query(Student).filter(Student.id == session.student_id).first()
    parent = db.query(Parent).filter(Parent.id == session.parent_id).first()

    gateway = PaymentGatewayFactory.get_gateway(
        "chapa", db=db, school_id=current_user.school_id,
    )

    try:
        result = gateway.initialize_payment(
            amount=session.amount,
            currency=session.currency,
            email=parent.phone_1 + "@placeholder.com" if parent else "parent@zenova.com",
            first_name=student.first_name if student else "Parent",
            last_name=student.last_name if student else "User",
            tx_ref=session.session_id,
            callback_url=f"{settings.base_url}/api/v1/parent-payments/chapa/webhook",
            return_url=f"{settings.base_url}/parent/payment/success?session={session.session_id}",
            description=f"Payment for {student.first_name if student else 'Student'}",
        )

        session.gateway_reference = result.gateway_reference
        session.status = "processing"
        db.commit()

        return {
            "checkout_url": result.checkout_url,
            "reference": result.gateway_reference,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/parent-payments/session/{session_id}")
def get_payment_session_status(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Status of one payment session, for the gateway return pages.

    The gateway redirects the parent back to /parent/payment/success (or
    /failed) with ?session=<id>, and the receipt is written asynchronously by
    the webhook — so those pages poll this endpoint until receipt_id appears.
    Only the parent who owns the session can read it.
    """
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    session = db.query(PaymentSession).filter(
        PaymentSession.session_id == session_id,
        PaymentSession.parent_id == parent.id,
        PaymentSession.school_id == current_user.school_id,
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Payment session not found")

    student = db.query(Student).filter(Student.id == session.student_id).first()
    invoice = None
    if session.invoice_id:
        invoice = db.query(Invoice).filter(Invoice.id == session.invoice_id).first()

    # The webhook records the gateway reference on the Payment; initialize
    # stored that same reference on the session, so it is the stable link
    # between a session and its asynchronously created payment/receipt.
    payment = None
    if session.gateway_reference:
        payment = db.query(Payment).filter(
            Payment.reference == session.gateway_reference,
            Payment.school_id == session.school_id,
        ).first()
    receipt = None
    if payment is not None:
        receipt = db.query(Receipt).filter(Receipt.payment_id == payment.id).first()

    error_message = session.webhook_last_error
    if not error_message and session.status == "failed":
        error_message = "The payment was declined by the payment provider."

    student_name = None
    if student is not None:
        student_name = " ".join(
            part for part in (student.first_name, student.middle_name, student.last_name) if part
        )

    return {
        "session_id": session.session_id,
        "status": session.status,
        "amount": float(session.amount),
        "currency": session.currency or "ETB",
        "payment_method": session.payment_method,
        "gateway": session.gateway,
        "gateway_reference": session.gateway_reference,
        "student_id": session.student_id,
        "student_name": student_name,
        "invoice_id": session.invoice_id,
        "invoice_number": invoice.invoice_number if invoice else None,
        "receipt_id": receipt.id if receipt else None,
        "receipt_number": receipt.receipt_number if receipt else None,
        "error_message": error_message,
        "expires_at": session.expires_at.isoformat() if session.expires_at else None,
        "created_at": session.created_at.isoformat() if session.created_at else None,
    }


@router.post("/parent-payments/chapa/webhook")
async def chapa_webhook_handler(
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Handle payment gateway webhook callbacks."""
    if not settings.feature_chapa:
        raise HTTPException(status_code=503, detail="Chapa is not available")
    payload = await request.body()
    data = await request.json()
    tx_ref = data.get("tx_ref", "")
    status = data.get("status", "")

    # SECURITY (A-03): resolve the school from OUR payment session first. The signature and
    # the Chapa verify call then use that school's key (the global key only when the school
    # has none). Before this, the global key was always used, so a school with its own key
    # could never pass verification.
    from app.models.payment_session import PaymentSession
    ps = db.query(PaymentSession).filter(PaymentSession.session_id == tx_ref).first() if tx_ref else None
    gateway = PaymentGatewayFactory.get_gateway("chapa", db=db, school_id=ps.school_id if ps else None)

    signature = request.headers.get("X-Chapa-Signature", "")
    if not gateway.verify_webhook_signature(payload, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")
    if ps is None:
        # Signed by the global key, but no payment session matches: nothing to record.
        raise HTTPException(status_code=400, detail="Unknown payment reference")

    try:
        if status == "success":
            verification = gateway.verify_transaction(tx_ref)
            if verification.success:
                # SECURITY (A-04): the amount and currency Chapa actually charged must match
                # our session. A mismatch is refused, not recorded. There is no skip path.
                try:
                    verify_chapa_against_session(ps, verification.raw)
                except PaymentError as exc:
                    logging.getLogger(__name__).warning(
                        "Chapa verification mismatch for %s: %s", tx_ref, exc)
                    raise HTTPException(status_code=400, detail="Chapa verification does not match the payment")
                # The provider-verified reference must not already belong to a
                # recorded payment (double-charge protection).
                verified_ref = (verification.raw or {}).get("data", {}).get("reference")
                if verified_ref:
                    existing_ref = db.query(Payment).filter(
                        Payment.reference == verified_ref,
                        Payment.school_id == ps.school_id,
                    ).first()
                    if existing_ref:
                        raise HTTPException(status_code=400, detail="Payment already processed")
                payment = process_chapa_payment(db, tx_ref, data)

                background_tasks.add_task(
                    _send_payment_notification,
                    payment.id,
                    payment.student_id,
                    payment.amount,
                )

                return {"status": "success", "payment_id": payment.id}

        return {"status": "ignored"}
    except HTTPException:
        raise
    except Exception:
        logger = logging.getLogger(__name__)
        logger.exception("Payment webhook processing failed")
        raise HTTPException(status_code=500, detail="Webhook processing failed")


@router.get("/parent-payments/receipts")
def get_receipts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all receipts for parent's payments."""
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    receipts = db.query(Receipt).filter(
        Receipt.parent_id == parent.id,
        Receipt.school_id == current_user.school_id,
    ).order_by(Receipt.created_at.desc()).all()

    return [
        {
            "id": r.id,
            "receipt_number": r.receipt_number,
            "amount_paid": r.amount_paid,
            "payment_method": r.payment_method,
            "payment_date": r.payment_date.isoformat(),
            "status": r.status,
            "transaction_id": r.transaction_id,
        }
        for r in receipts
    ]


@router.get("/parent-payments/receipts/{receipt_id}/download")
def download_receipt(
    receipt_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Download receipt as PDF."""
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    receipt = get_receipt_by_id(db, receipt_id, parent.id)
    if not receipt:
        raise HTTPException(status_code=404, detail="Receipt not found")

    pdf_bytes = generate_receipt_pdf(db, receipt_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="receipt_{receipt.receipt_number}.pdf"',
        },
    )


class RefundRequestInput(BaseModel):
    payment_id: str
    amount: Decimal = Field(gt=0)
    reason: str = Field(min_length=1, max_length=500)


@router.post("/parent-payments/refund/request")
def request_refund_endpoint(
    data: RefundRequestInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Request a refund for a payment."""
    from app.services.parent_service import get_parent_for_user

    parent = get_parent_for_user(db, current_user.id, current_user.school_id)
    if not parent:
        raise HTTPException(status_code=400, detail="User is not linked to a parent profile")

    # Validate payment ownership: payment -> invoice -> student -> parent link
    # SECURITY (A-22): scope the payment to the caller's school (tenant isolation).
    payment = db.query(Payment).filter(
        Payment.id == data.payment_id,
        Payment.school_id == current_user.school_id,
    ).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    if not payment.student_id:
        raise HTTPException(status_code=400, detail="Payment has no associated student")
    link = db.query(ParentStudentLink).filter(
        ParentStudentLink.parent_id == parent.id,
        ParentStudentLink.student_id == payment.student_id,
    ).first()
    if not link:
        raise HTTPException(status_code=403, detail="This payment is not linked to your child")

    try:
        refund = request_refund(
            db=db,
            payment_id=data.payment_id,
            amount=Decimal(str(data.amount)),
            reason=data.reason,
            requested_by=current_user.id,
            school_id=current_user.school_id,
        )
        return {
            "refund_id": refund.id,
            "refund_number": refund.refund_number,
            "status": refund.status,
            "amount": refund.amount,
        }
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/parent-payments/refund/{refund_id}/approve")
def approve_refund_endpoint(
    refund_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.FINANCE_ENTRY),
):
    """Approve a refund request (Admin only)."""
    try:
        refund = approve_refund(db, refund_id, current_user.id, current_user.school_id)
        return {
            "refund_id": refund.id,
            "status": refund.status,
            "approved_at": refund.approved_at.isoformat() if refund.approved_at else None,
        }
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/parent-payments/refund/{refund_id}/process")
def process_refund_endpoint(
    refund_id: str,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.FINANCE_ENTRY),
):
    """Process an approved refund (Finance only)."""
    try:
        refund = process_refund(db, refund_id, current_user.id, current_user.school_id)
        return {
            "refund_id": refund.id,
            "status": refund.status,
            "processed_at": refund.processed_at.isoformat() if refund.processed_at else None,
        }
    except PaymentError as e:
        raise HTTPException(status_code=400, detail=str(e))


def _send_payment_notification(payment_id: str, student_id: str, amount: Decimal):
    """Send payment notification (SMS/Email/Push) and email receipt."""
    try:
        from app.database import SessionLocal
        db = SessionLocal()
        try:
            from app.core.notifications import send_payment_confirmation
            send_payment_confirmation(payment_id=payment_id, student_id=student_id, amount=amount, db=db)
            from app.services.receipt_service import email_receipt_pdf
            receipt = db.query(Receipt).filter(Receipt.payment_id == payment_id).first()
            if receipt:
                parent_record = db.query(Parent).filter(Parent.id == receipt.parent_id).first()
                if parent_record and parent_record.email:
                    email_receipt_pdf(db, receipt.id, parent_record.email)
        finally:
            db.close()
    except Exception:
        logger.warning("Payment notification failed for %s", payment_id, exc_info=True)
