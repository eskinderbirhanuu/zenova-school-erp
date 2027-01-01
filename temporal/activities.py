"""Temporal activity wrappers for ZENOVA's Chapa fee-payment confirmation flow.

Each activity wraps an existing module-level function from the FastAPI backend at
backend/app/. The imports happen inside the activity body so this module imports
without the app dependencies installed (the isolated retry check uses stand-ins).
"""
from __future__ import annotations

from decimal import Decimal

from temporalio import activity


@activity.defn(name="verify_payment")
def verify_payment(payload: dict) -> dict:
    """Step 1: verify the Chapa transaction server-side.

    Wraps backend/app/services/chapa_service.py::verify_transaction.
    Network call to the gateway: timeouts and 5xx responses are retryable.
    """
    from app.database import SessionLocal
    from app.services import chapa_service

    tx_ref = payload["session_id"]
    school_id = payload.get("school_id")

    db = SessionLocal()
    try:
        result = chapa_service.verify_transaction(tx_ref, db=db, school_id=school_id)
    finally:
        db.close()

    data = result.get("data") or {}
    amount = data.get("amount")
    return {
        "success": data.get("status") == "success",
        "gateway_reference": data.get("reference", ""),
        "amount": str(amount) if amount is not None else None,
    }


@activity.defn(name="record_payment")
def record_payment(payload: dict) -> dict:
    """Step 2: record the payment, settle the invoice and create the receipt.

    Wraps backend/app/services/parent_payment_service.py::process_chapa_payment.
    Transient database failures are retryable; the service already rejects
    duplicate references and non-pending sessions.
    """
    from app.database import SessionLocal
    from app.models.receipt import Receipt
    from app.services.parent_payment_service import process_chapa_payment

    db = SessionLocal()
    try:
        payment = process_chapa_payment(db, payload["session_id"], payload["chapa_response"])
        receipt = db.query(Receipt).filter(Receipt.payment_id == payment.id).first()
        return {
            "payment_id": payment.id,
            "student_id": payment.student_id,
            "amount": str(payment.amount),
            "receipt_id": receipt.id if receipt else None,
        }
    finally:
        db.close()


@activity.defn(name="notify_payment")
def notify_payment(payload: dict) -> dict:
    """Step 3: send the payment confirmation through the configured channels.

    Wraps backend/app/core/notifications.py::send_payment_confirmation.
    Email/SMS delivery failures are retryable.
    """
    from app.core.notifications import send_payment_confirmation
    from app.database import SessionLocal

    db = SessionLocal()
    try:
        send_payment_confirmation(
            payment_id=payload["payment_id"],
            student_id=payload["student_id"],
            amount=Decimal(payload["amount"]),
            db=db,
        )
    finally:
        db.close()
    return {"notified": True, "payment_id": payload["payment_id"]}


@activity.defn(name="email_receipt")
def email_receipt(payload: dict) -> dict:
    """Step 4: email the PDF receipt to the parent.

    Wraps backend/app/services/receipt_service.py::email_receipt_pdf. The parent
    email address is looked up inside the activity, so it never enters workflow
    history. A failed send raises so Temporal can retry it.
    """
    from app.database import SessionLocal
    from app.models.parent import Parent
    from app.models.receipt import Receipt
    from app.services.receipt_service import email_receipt_pdf

    receipt_id = payload.get("receipt_id")
    if not receipt_id:
        return {"emailed": False, "reason": "no receipt"}

    db = SessionLocal()
    try:
        receipt = db.query(Receipt).filter(Receipt.id == receipt_id).first()
        if not receipt:
            return {"emailed": False, "reason": "receipt not found"}
        parent = db.query(Parent).filter(Parent.id == receipt.parent_id).first()
        if not parent or not parent.email:
            return {"emailed": False, "reason": "no parent email"}
        sent = email_receipt_pdf(db, receipt.id, parent.email)
        if not sent:
            raise RuntimeError(f"Receipt email could not be sent for receipt {receipt_id}")
        return {"emailed": True, "receipt_id": receipt_id}
    finally:
        db.close()