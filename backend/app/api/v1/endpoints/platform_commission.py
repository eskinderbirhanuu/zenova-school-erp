"""Platform Commission API Endpoints — director dashboard, super admin dashboard, invoice payment."""
import logging
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

from fastapi import Request

from app.api.v1.deps import get_current_user
from app.config import settings
from app.core.payment_gateway import PaymentGatewayFactory
from app.core.permissions import Permission, require_permission
from app.database import get_db
from app.models.monthly_platform_invoice import MonthlyPlatformInvoice
from app.models.platform_fee import PlatformFee
from app.models.school import School
from app.models.user import User
from app.services.platform_commission_service import (
    get_school_dashboard,
    get_super_admin_dashboard,
    mark_invoice_paid,
)

router = APIRouter(tags=["platform-commission"])


@router.get("/platform/dashboard")
def platform_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Director dashboard — current month fees, invoice, history."""
    if not current_user.school_id:
        raise HTTPException(status_code=400, detail="No school associated")
    return get_school_dashboard(db, current_user.school_id)


@router.get("/platform/admin/dashboard")
def platform_admin_dashboard(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Super admin dashboard — platform revenue overview (super-admin only)."""
    return get_super_admin_dashboard(db)


@router.post("/platform/invoice/{invoice_id}/pay")
def pay_platform_invoice(
    invoice_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Initialize payment for a platform invoice via configured gateway."""
    if not settings.feature_chapa:
        raise HTTPException(status_code=503, detail="Chapa is not available")
    if not current_user.school_id:
        raise HTTPException(status_code=400, detail="No school associated")

    inv = db.query(MonthlyPlatformInvoice).filter(
        MonthlyPlatformInvoice.id == invoice_id,
        MonthlyPlatformInvoice.school_id == current_user.school_id,
    ).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if inv.status == "paid":
        raise HTTPException(status_code=400, detail="Invoice already paid")

    school = db.query(School).filter(School.id == current_user.school_id).first()

    gateway = PaymentGatewayFactory.get_gateway(settings.payment_gateway, db=db, school_id=current_user.school_id)

    try:
        result = gateway.initialize_payment(
            amount=inv.total_amount,
            currency=settings.payment_currency,
            email=current_user.email or settings.payment_platform_email,
            first_name=school.name if school else "School",
            last_name="Platform Fee",
            tx_ref=f"{settings.payment_invoice_prefix}{inv.invoice_number}",
            callback_url=f"{settings.base_url}/api/v1/platform/invoice/webhook",
            return_url=f"{settings.base_url}/platform/invoice/success?invoice={inv.invoice_number}",
            description=f"Platform fee invoice {inv.invoice_number}",
        )
        return {
            "checkout_url": result.checkout_url,
            "reference": result.gateway_reference,
            "invoice_number": inv.invoice_number,
            "amount": inv.total_amount,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/platform/invoice/webhook")
async def platform_invoice_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    """Handle payment gateway webhook for platform invoice payments."""
    if not settings.feature_chapa:
        raise HTTPException(status_code=503, detail="Chapa is not available")
    payload = await request.body()
    data = await request.json()
    tx_ref = data.get("tx_ref", "")
    status = data.get("status", "")

    gateway = PaymentGatewayFactory.get_gateway(settings.payment_gateway, db=db)
    signature = request.headers.get("X-Chapa-Signature", "")
    if not gateway.verify_webhook_signature(payload, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    try:
        prefix = settings.payment_invoice_prefix
        if status == "success" and tx_ref.startswith(prefix):
            invoice_number = tx_ref.replace(prefix, "")
            inv = db.query(MonthlyPlatformInvoice).filter(
                MonthlyPlatformInvoice.invoice_number == invoice_number,
            ).with_for_update().first()
            if inv and inv.status != "paid":
                mark_invoice_paid(db, inv.id, data.get("reference", ""), "system")
                db.commit()
            return {"status": "success"}

        return {"status": "ignored"}
    except Exception:
        logger.exception("Platform invoice webhook processing failed")
        raise HTTPException(status_code=500, detail="Webhook processing failed")


@router.get("/platform/reports/daily")
def daily_revenue_report(
    date_str: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Daily platform revenue report (super-admin only)."""
    from datetime import date as dt_date
    target = dt_date.fromisoformat(date_str) if date_str else dt_date.today()

    fees = db.query(PlatformFee).filter(
        func.date(PlatformFee.created_at) == target,
    ).all()

    total = sum(f.fee_amount for f in fees)
    return {
        "date": target.isoformat(),
        "total_fees": float(total),
        "pending": sum(1 for f in fees if f.status == "pending"),
        "paid": sum(1 for f in fees if f.status == "paid"),
        "invoiced": sum(1 for f in fees if f.status == "invoiced"),
        "count": len(fees),
    }


@router.get("/platform/reports/monthly")
def monthly_revenue_report(
    month: int | None = None,
    year: int | None = None,
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Monthly platform revenue report (super-admin only)."""
    now = datetime.now(UTC)
    m = month or now.month
    y = year or now.year

    invoices = db.query(MonthlyPlatformInvoice).filter(
        MonthlyPlatformInvoice.month == m,
        MonthlyPlatformInvoice.year == y,
    ).all()

    total_invoiced = sum(inv.total_amount for inv in invoices)
    total_paid = sum(inv.total_amount for inv in invoices if inv.status == "paid")
    total_transactions = sum(inv.transaction_count for inv in invoices)

    return {
        "month": m,
        "year": y,
        "total_transactions": total_transactions,
        "total_invoiced": float(total_invoiced),
        "total_paid": float(total_paid),
        "total_pending": float(total_invoiced - total_paid),
        "schools_invoiced": len(invoices),
    }


@router.get("/platform/reports/schools")
def school_revenue_report(
    db: Session = Depends(get_db),
    current_user: User = require_permission(Permission.LICENSE_MANAGE),
):
    """Per-school revenue breakdown (super-admin only)."""
    schools = db.query(School).filter(School.is_active == True).all()
    school_ids = [s.id for s in schools]

    # Batch-load platform fees to avoid N+1 queries
    all_fees = db.query(PlatformFee).filter(
        PlatformFee.school_id.in_(school_ids),
    ).all() if school_ids else []

    # Group fees by school_id
    fees_by_school = {}
    for f in all_fees:
        fees_by_school.setdefault(f.school_id, []).append(f)

    results = []
    for school in schools:
        fees = fees_by_school.get(school.id, [])
        total_fees = sum(f.fee_amount for f in fees)
        paid_fees = sum(f.fee_amount for f in fees if f.status == "paid")
        results.append({
            "school_id": school.id,
            "school_name": school.name,
            "total_fees": float(total_fees),
            "paid_fees": float(paid_fees),
            "pending_fees": float(total_fees - paid_fees),
            "transaction_count": len(fees),
        })

    return results
