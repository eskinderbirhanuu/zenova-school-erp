"""Parent Payment Service - handles all payment operations for parents."""
import json
import logging
import secrets
import uuid
from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

from app.core.audit import log_audit
from app.core.error_codes import ErrorCode
from app.core.exceptions import AppException
from app.models.account import Account
from app.models.invoice import Invoice, InvoiceLine
from app.models.journal import JournalEntry, JournalLine
from app.models.parent_student_link import ParentStudentLink
from app.models.payment import Payment
from app.models.payment_session import PaymentSession
from app.models.receipt import Receipt, ReceiptLine
from app.models.refund import Refund
from app.models.student import Student
from app.utils.sequence import next_sequence_number as _next_sequence_number


class PaymentError(AppException):
    """Custom payment exception."""
    def __init__(self, detail: str = "Payment error"):
        super().__init__(detail, status_code=502, code=ErrorCode.SERVICE_UNAVAILABLE)


def get_parent_children_invoices(db: Session, parent_id: str, school_id: str) -> list[dict]:
    """Get all invoices for children of a parent."""
    links = db.query(ParentStudentLink).filter(ParentStudentLink.parent_id == parent_id).all()
    student_ids = [link.student_id for link in links]

    invoices = db.query(Invoice).filter(
        Invoice.student_id.in_(student_ids),
        Invoice.school_id == school_id,
        Invoice.status.in_(['pending', 'partial', 'overdue'])
    ).order_by(Invoice.due_date.asc()).all()

    student_ids_from_invoices = {inv.student_id for inv in invoices}
    students = {
        s.id: s for s in db.query(Student).filter(
            Student.id.in_(student_ids_from_invoices), Student.school_id == school_id
        ).all()
    } if student_ids_from_invoices else {}

    invoice_ids = [inv.id for inv in invoices]
    lines_by_invoice: dict[str, list] = {}
    if invoice_ids:
        for line in db.query(InvoiceLine).filter(InvoiceLine.invoice_id.in_(invoice_ids)).all():
            lines_by_invoice.setdefault(line.invoice_id, []).append(line)

    return [
        {
            "id": inv.id,
            "invoice_number": inv.invoice_number,
            "student_id": inv.student_id,
            "student_name": students[inv.student_id].first_name + " " + students[inv.student_id].last_name
                if inv.student_id in students else "Unknown",
            "total_amount": float(inv.total_amount),
            "paid_amount": float(inv.paid_amount),
            "balance": float(inv.total_amount) - float(inv.paid_amount),
            "status": inv.status,
            "due_date": inv.due_date.isoformat() if inv.due_date else None,
            "issue_date": inv.issue_date.isoformat() if inv.issue_date else None,
            "lines": [{"description": line.description, "amount": float(line.amount)} for line in lines_by_invoice.get(inv.id, [])]
        }
        for inv in invoices
    ]


def get_parent_dashboard(db: Session, parent_id: str, school_id: str) -> dict:
    """Get parent dashboard data with outstanding balances."""
    links = db.query(ParentStudentLink).filter(
        ParentStudentLink.parent_id == parent_id
    ).all()
    student_ids = [link.student_id for link in links]

    students = {
        s.id: s for s in db.query(Student).filter(
            Student.id.in_(student_ids), Student.school_id == school_id
        ).all()
    } if student_ids else {}

    invoices_by_student: dict[str, list] = {}
    if student_ids:
        for inv in db.query(Invoice).filter(
            Invoice.student_id.in_(student_ids), Invoice.school_id == school_id
        ).all():
            invoices_by_student.setdefault(inv.student_id, []).append(inv)

    children_data = []
    total_outstanding = Decimal("0")
    total_paid = Decimal("0")

    for sid, invoices in invoices_by_student.items():
        student = students.get(sid)
        if not student:
            continue

        student_total = sum(inv.total_amount for inv in invoices)
        student_paid = sum(inv.paid_amount for inv in invoices)
        student_outstanding = sum(
            inv.total_amount - inv.paid_amount
            for inv in invoices if inv.status in ['pending', 'partial', 'overdue']
        )

        total_outstanding += student_outstanding
        total_paid += student_paid

        children_data.append({
            "id": student.id,
            "name": f"{student.first_name} {student.last_name}",
            "student_id": student.student_id,
            "total_fees": float(student_total),
            "paid_amount": float(student_paid),
            "outstanding_balance": float(student_outstanding),
        })

    # Also include students with no invoices (still enrolled, no fees)
    for sid in student_ids:
        if sid not in invoices_by_student:
            student = students.get(sid)
            if student:
                children_data.append({
                    "id": student.id,
                    "name": f"{student.first_name} {student.last_name}",
                    "student_id": student.student_id,
                    "total_fees": 0.0,
                    "paid_amount": 0.0,
                    "outstanding_balance": 0.0,
                })

    # Get recent payments with batch receipt lookup
    recent_payments = db.query(Payment).filter(
        Payment.student_id.in_(student_ids),
        Payment.school_id == school_id
    ).order_by(Payment.created_at.desc()).limit(10).all()

    payment_ids = [p.id for p in recent_payments]
    receipts_by_payment = {
        r.payment_id: r for r in db.query(Receipt).filter(Receipt.payment_id.in_(payment_ids)).all()
    } if payment_ids else {}

    payment_history = [
        {
            "id": payment.id,
            "amount": float(payment.amount),
            "method": payment.payment_method,
            "date": payment.payment_date.isoformat() if payment.payment_date else None,
            "status": "completed" if payment.id in receipts_by_payment else "pending",
            "receipt_id": receipts_by_payment[payment.id].id if payment.id in receipts_by_payment else None,
            "receipt_number": receipts_by_payment[payment.id].receipt_number if payment.id in receipts_by_payment else None,
        }
        for payment in recent_payments
    ]

    return {
        "parent_id": parent_id,
        "total_outstanding": float(total_outstanding),
        "total_paid": float(total_paid),
        "children": children_data,
        "payment_history": payment_history,
        "recent_invoices": get_parent_children_invoices(db, parent_id, school_id)[:5],
    }


def create_payment_session(
    db: Session,
    parent_id: str,
    student_id: str,
    invoice_id: str | None,
    amount: Decimal,
    payment_method: str,
    school_id: str
) -> PaymentSession:
    """Create a new payment session for online payment."""
    # SECURITY (F-02): reject zero/negative amounts before touching the DB.
    try:
        amt = Decimal(str(amount))
    except Exception:
        raise PaymentError("Invalid payment amount")
    if not amt.is_finite() or amt <= 0:
        raise PaymentError("Payment amount must be greater than zero")
    # Validate parent-student relationship
    link = db.query(ParentStudentLink).filter(
        ParentStudentLink.parent_id == parent_id,
        ParentStudentLink.student_id == student_id
    ).first()
    if not link:
        raise PaymentError("Parent is not linked to this student")

    # Validate invoice if provided
    if invoice_id:
        invoice = db.query(Invoice).filter(
            Invoice.id == invoice_id,
            Invoice.student_id == student_id,
            Invoice.school_id == school_id
        ).first()
        if not invoice:
            raise PaymentError("Invoice not found")
        if invoice.status == "paid":
            raise PaymentError("Invoice is already paid")
        balance = invoice.total_amount - invoice.paid_amount
        if amount > balance:
            raise PaymentError(f"Payment amount exceeds invoice balance of {balance}")

    # Generate unique session ID
    session_id = f"ZPS-{secrets.token_urlsafe(16)}"

    session = PaymentSession(
        id=str(uuid.uuid4()),
        session_id=session_id,
        invoice_id=invoice_id,
        student_id=student_id,
        parent_id=parent_id,
        school_id=school_id,
        amount=amount,
        currency="ETB",
        payment_method=payment_method,
        gateway=payment_method,  # LPesa, Chapa, etc.
        status="pending",
        expires_at=datetime.now(UTC) + timedelta(hours=24),
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    return session


def process_chapa_payment(
    db: Session,
    session_id: str,
    chapa_response: dict[str, Any]
) -> Payment:
    """Process Chapa payment callback."""
    # Concurrency safety: lock the payment session row so two concurrent
    # webhook callbacks cannot both see "pending" and create duplicate payments.
    session = db.query(PaymentSession).filter(
        PaymentSession.session_id == session_id
    ).with_for_update().first()
    if not session:
        raise PaymentError("Payment session not found")

    if session.status != "pending":
        raise PaymentError(f"Payment session is already {session.status}")

    # Validate Chapa response fields
    if not _validate_chapa_response(chapa_response):
        raise PaymentError("Invalid Chapa signature")

    # Only successful transactions may settle a session. The webhook route
    # filters on status == "success" before calling us, but this service is
    # also reachable directly — a signed "failed" callback must never
    # complete a session or record a payment.
    if chapa_response.get("status") not in ("success", "completed"):
        # Record the failed attempt on the session so the screen stops showing
        # a pending payment that the gateway already rejected.
        try:
            session.status = "failed"
            db.commit()
        except Exception:
            db.rollback()
        raise PaymentError(
            f"Refusing to settle a {chapa_response.get('status')!r} transaction")

    # Bind the callback to the session being settled: the tx_ref in the
    # payload must be this session's id.
    payload_tx_ref = chapa_response.get("tx_ref")
    if payload_tx_ref and payload_tx_ref != session_id:
        raise PaymentError("Callback tx_ref does not match the payment session")

    # Amount binding: if the provider echoes the amount, it must equal the
    # session amount (what the parent actually owes). The webhook route
    # additionally checks the amount returned by server-side verification.
    payload_amount = chapa_response.get("amount")
    if payload_amount is not None:
        try:
            callback_amount = Decimal(str(payload_amount))
        except Exception:
            raise PaymentError("Callback amount is not a valid number")
        if callback_amount != Decimal(str(session.amount)):
            raise PaymentError(
                f"Callback amount {callback_amount} does not match the session amount {session.amount}")

    # Idempotency: check if payment already exists for this Chapa reference
    existing = db.query(Payment).filter(
        Payment.reference == chapa_response.get("reference"),
        Payment.school_id == session.school_id
    ).with_for_update().first()
    if existing:
        raise PaymentError(f"Payment already processed: {existing.payment_number}")

    # Update session
    session.status = "completed"
    session.webhook_received = datetime.now(UTC)
    session.webhook_payload = json.dumps(chapa_response)
    session.webhook_verified = datetime.now(UTC)

    # Create payment record
    payment = Payment(
        id=str(uuid.uuid4()),
        payment_number=_next_sequence_number(db, "PAY", session.school_id),
        invoice_id=session.invoice_id,
        student_id=session.student_id,
        parent_id=session.parent_id,
        amount=session.amount,
        payment_method="chapa",
        reference=chapa_response.get("reference"),
        payment_date=datetime.now(UTC).date(),
        school_id=session.school_id,
        received_by="system",  # Webhook is system-initiated
    )
    db.add(payment)
    db.flush()

    # Update invoice with concurrency lock
    if session.invoice_id:
        invoice = db.query(Invoice).filter(
            Invoice.id == session.invoice_id,
            Invoice.school_id == session.school_id
        ).with_for_update().first()
        if invoice:
            invoice.paid_amount += session.amount
            if invoice.paid_amount >= invoice.total_amount:
                invoice.status = "paid"
            else:
                invoice.status = "partial"

    # Create receipt
    receipt = _create_receipt(db, payment, session)

    # Create journal entry
    je = _create_payment_journal_entry(db, payment, session.school_id)
    if je is not None:
        payment.journal_entry_id = je.id
        db.flush()

    # Record platform commission (log but don't fail the payment on error)
    try:
        from app.services.platform_commission_service import record_platform_fee, record_transaction
        txn = record_transaction(
            db=db,
            school_id=session.school_id,
            amount=payment.amount,
            payment_method=payment.payment_method,
            payment_id=payment.id,
            student_id=payment.student_id,
            invoice_id=payment.invoice_id,
            transaction_reference=payment.reference,
        )
        record_platform_fee(db, txn)
    except Exception as exc:
        logger.warning("Platform commission recording failed for payment %s: %s", payment.id, exc)

    db.commit()

    # Log audit
    log_audit(
        db,
        "system",
        "PAYMENT_RECEIVED",
        "payment",
        payment.id,
        f"Payment {payment.payment_number} received via Chapa: {payment.amount} ETB",
        school_id=payment.school_id,
    )

    return payment


def verify_chapa_against_session(session: PaymentSession, verified: Dict[str, Any]) -> None:
    """SECURITY (A-03/A-04): the Chapa verify response must confirm the status, tx_ref,
    currency and amount of OUR payment session. Before this check the webhook trusted
    only data.status, and recorded session.amount, whatever Chapa actually charged.
    Field names follow Chapa's verify response (data.status, data.tx_ref, data.currency,
    data.amount). Fails closed: any mismatch or missing field raises PaymentError."""
    top = verified or {}
    data = top.get("data") or {}
    if top.get("status") != "success" or data.get("status") != "success":
        raise PaymentError("Chapa verification did not confirm success")
    if data.get("tx_ref") != session.session_id:
        raise PaymentError("Chapa verification tx_ref does not match the payment session")
    currency = str(data.get("currency") or "").upper()
    expected_currency = str(session.currency or "ETB").upper()
    if currency != expected_currency:
        raise PaymentError(f"Chapa charged in {currency or 'unknown'}, expected {expected_currency}")
    try:
        charged = Decimal(str(data.get("amount")))
    except Exception:
        raise PaymentError("Chapa verification has no usable amount")
    expected = Decimal(str(session.amount)).quantize(Decimal("0.01"))
    if not charged.is_finite() or charged.quantize(Decimal("0.01")) != expected:
        raise PaymentError(f"Chapa charged {charged}, expected {expected}")


def _validate_chapa_response(payload: dict[str, Any]) -> bool:
    """Validate Chapa response has required fields and a known status (HMAC verified upstream)."""
    required = ["tx_ref", "status", "reference"]
    if not all(k in payload for k in required):
        return False
    if payload.get("status") not in ("success", "completed", "failed"):
        return False
    return True


def _create_receipt(db: Session, payment: Payment, session: PaymentSession) -> Receipt:
    """Generate receipt for a payment."""
    receipt_number = _next_sequence_number(db, "RCP", session.school_id)

    receipt = Receipt(
        id=str(uuid.uuid4()),
        receipt_number=receipt_number,
        payment_id=payment.id,
        invoice_id=session.invoice_id,
        student_id=session.student_id,
        parent_id=session.parent_id,
        school_id=session.school_id,
        amount_paid=payment.amount,
        payment_method=payment.payment_method,
        payment_date=datetime.now(UTC),
        transaction_id=payment.reference,
        status="active",
    )
    db.add(receipt)
    db.flush()

    # Add receipt lines from invoice lines
    if session.invoice_id:
        invoice_lines = db.query(InvoiceLine).filter(
            InvoiceLine.invoice_id == session.invoice_id
        ).all()
        for line in invoice_lines:
            receipt_line = ReceiptLine(
                id=str(uuid.uuid4()),
                receipt_id=receipt.id,
                invoice_line_id=line.id,
                description=line.description,
                amount=line.amount,
            )
            db.add(receipt_line)

    return receipt


def _create_payment_journal_entry(db: Session, payment: Payment, school_id: str):
    """Create journal entry for a payment (Dr Cash / Cr Receivable).

    Auto-creates the default cash & receivable accounts when missing so the
    books always balance — mirroring finance_service._create_payment_journal_entry.
    """
    cash_account = db.query(Account).filter(
        Account.school_id == school_id,
        Account.account_type == "asset",
        Account.name.ilike("%cash%")
    ).first()
    if not cash_account:
        cash_account = Account(
            id=str(uuid.uuid4()), account_number="1001", name="Cash on Hand",
            account_type="asset", normal_side="debit", school_id=school_id, is_active=True,
        )
        db.add(cash_account)
        db.flush()

    receivable_account = db.query(Account).filter(
        Account.school_id == school_id,
        Account.account_type == "asset",
        Account.name.ilike("%receivable%")
    ).first()
    if not receivable_account:
        receivable_account = Account(
            id=str(uuid.uuid4()), account_number="1201", name="Student Fees Receivable",
            account_type="asset", normal_side="debit", school_id=school_id, is_active=True,
        )
        db.add(receivable_account)
        db.flush()

    entry = JournalEntry(
        id=str(uuid.uuid4()),
        entry_number=_next_sequence_number(db, "JE", school_id),
        entry_date=datetime.now(timezone.utc).date(),
        description=f"Payment received: {payment.payment_number}",
        school_id=school_id,
        created_by="system",
    )
    db.add(entry)
    db.flush()

    amt = Decimal(str(payment.amount))
    db.add(JournalLine(
        id=str(uuid.uuid4()),
        journal_entry_id=entry.id,
        school_id=school_id,
        account_id=cash_account.id,
        debit=amt,
        credit=Decimal("0"),
        description="Cash/Bank",
    ))
    db.add(JournalLine(
        id=str(uuid.uuid4()),
        journal_entry_id=entry.id,
        school_id=school_id,
        account_id=receivable_account.id,
        debit=Decimal("0"),
        credit=amt,
        description="Student Receivable",
    ))
    return entry


def request_refund(
    db: Session,
    payment_id: str,
    amount: Decimal,
    reason: str,
    requested_by: str,
    school_id: str | None = None,
) -> Refund:
    """Request a refund for a payment."""
    # Concurrency safety: lock the payment row so two concurrent refund
    # requests cannot both pass the "existing refund" check.
    payment = db.query(Payment).filter(Payment.id == payment_id)
    if school_id is not None:
        payment = payment.filter(Payment.school_id == school_id)
    payment = payment.with_for_update().first()
    if not payment:
        raise PaymentError("Payment not found")

    amt = Decimal(str(amount))
    if amt <= 0:
        raise PaymentError("Refund amount must be greater than zero")
    try:
        payment_amount = Decimal(str(payment.amount))
    except (ArithmeticError, ValueError, TypeError):
        payment_amount = amt
    if amt > payment_amount:
        raise PaymentError(f"Refund amount exceeds payment amount ({payment.amount})")

    # Check if refund already exists (locked row prevents race)
    existing = db.query(Refund).filter(
        Refund.payment_id == payment_id,
        Refund.status.in_(['pending', 'approved'])
    ).with_for_update().first()
    if existing:
        raise PaymentError("Refund already requested for this payment")

    # refunds.parent_id is NOT NULL. Office-recorded payments (cash/bank at the
    # desk) carry no parent_id, so resolve the parent from the student's link.
    parent_id = payment.parent_id
    if not parent_id and payment.student_id:
        link = db.query(ParentStudentLink).filter(
            ParentStudentLink.student_id == payment.student_id,
            ParentStudentLink.school_id == payment.school_id,
        ).order_by(ParentStudentLink.is_primary.desc()).first()
        parent_id = link.parent_id if link else None
    if not parent_id:
        raise PaymentError("No parent is linked to this payment's student")
    # SECURITY (R-1): cap refunds cumulatively. Processed refunds count too. Before this,
    # once a refund was processed the same payment could be refunded again, without limit.
    prior = db.query(Refund.amount).filter(
        Refund.payment_id == payment_id,
        Refund.status.in_(['pending', 'approved', 'processed']),
    ).all()
    already = sum((Decimal(str(row[0])) for row in prior), Decimal("0"))
    try:
        payment_total = Decimal(str(payment.amount))
    except (ArithmeticError, ValueError, TypeError):
        payment_total = amt  # unreadable amount: fall through to the earlier bound
    if payment_total is not None and already + amt > payment_total:
        raise PaymentError(
            f"Refund would exceed payment amount ({payment.amount}); already refunded or pending: {already}"
        )

    refund = Refund(
        id=str(uuid.uuid4()),
        refund_number=_next_sequence_number(db, "RFD", payment.school_id),
        payment_id=payment_id,
        receipt_id=None,  # Will be set if receipt exists
        invoice_id=payment.invoice_id,
        student_id=payment.student_id,
        parent_id=parent_id,
        school_id=payment.school_id,
        amount=amt,
        reason=reason,
        refund_method="original",
        status="pending",
        requested_by=requested_by,
    )
    db.add(refund)
    db.commit()
    db.refresh(refund)

    return refund


def approve_refund(db: Session, refund_id: str, approved_by: str, school_id: str) -> Refund:
    """Approve a refund request."""
    refund = db.query(Refund).filter(
        Refund.id == refund_id,
        Refund.school_id == school_id
    ).first()
    if not refund:
        raise PaymentError("Refund not found")
    # Row lock + re-read: the status check and the update must be atomic (see process_refund).
    db.refresh(refund, with_for_update=True)
    if refund.status != "pending":
        raise PaymentError(f"Refund is already {refund.status}")

    refund.status = "approved"
    refund.approved_by = approved_by
    refund.approved_at = datetime.now(UTC)
    db.commit()
    db.refresh(refund)

    return refund


def process_refund(db: Session, refund_id: str, processed_by: str, school_id: str) -> Refund:
    """Process an approved refund."""
    refund = db.query(Refund).filter(
        Refund.id == refund_id,
        Refund.school_id == school_id
    ).first()
    if not refund:
        raise PaymentError("Refund not found")
    # SECURITY (R-2): lock and re-read the row before checking status. Without this, two
    # concurrent calls both saw "approved" and both decremented the invoice and posted the
    # reversal journal entry.
    db.refresh(refund, with_for_update=True)
    if refund.status != "approved":
        raise PaymentError("Refund must be approved before processing")

    refund.status = "processed"
    refund.processed_at = datetime.now(UTC)
    refund.processed_by = processed_by

    _create_refund_journal_entry(db, refund, refund.school_id)

    # Cancel associated receipt
    receipt = db.query(Receipt).filter(
        Receipt.payment_id == refund.payment_id,
        Receipt.status == "active",
        Receipt.school_id == school_id
    ).first()
    if receipt:
        receipt.status = "cancelled"
        receipt.notes = f"Cancelled by refund {refund.refund_number}"

    # Update invoice if applicable
    if refund.invoice_id:
        invoice = db.query(Invoice).filter(
            Invoice.id == refund.invoice_id,
            Invoice.school_id == school_id
        ).first()
        if invoice:
            try:
                invoice.paid_amount = max(
                    Decimal("0"),
                    Decimal(str(invoice.paid_amount or 0)) - Decimal(str(refund.amount)),
                )
            except (ArithmeticError, ValueError, TypeError):
                invoice.paid_amount = Decimal("0")
            if invoice.paid_amount <= 0:
                invoice.status = "pending"
            else:
                invoice.status = "partial"

    db.commit()
    db.refresh(refund)

    return refund


def _get_or_create_asset_account(db: Session, school_id: str, name: str, number: str) -> Account:
    acct = db.query(Account).filter(
        Account.school_id == school_id, Account.name == name, Account.is_active == True  # noqa: E712
    ).first()
    if acct is None:
        acct = Account(account_number=number, name=name, account_type="asset",
                       normal_side="debit", school_id=school_id, is_active=True)
        db.add(acct)
        db.flush()
    return acct


def _create_refund_journal_entry(db: Session, refund: Refund, school_id: str):
    """Journal entry for a processed refund (Dr Receivable / Cr Cash) so the
    books reflect the money returned."""
    # SECURITY (A-25): reverse the SAME accounts the payment posted to (exact names, as in
    # finance_service._create_payment_journal_entry), and create them if missing. The old
    # ilike '%cash%' lookup could hit an unrelated account (e.g. "Petty Cash"), and a missing
    # account returned None, so the refund was processed with no book entry at all.
    cash_account = _get_or_create_asset_account(db, school_id, "Cash on Hand", "1001")
    receivable_account = _get_or_create_asset_account(db, school_id, "Student Fees Receivable", "1201")
    entry = JournalEntry(
        id=str(uuid.uuid4()),
        entry_number=_next_sequence_number(db, "JE", school_id),
        entry_date=datetime.now(timezone.utc).date(),
        description=f"Refund {refund.refund_number}: {refund.reason[:80]}",
        school_id=school_id,
        created_by="system",
    )
    db.add(entry)
    db.flush()
    amt = Decimal(str(refund.amount))
    db.add(JournalLine(
        id=str(uuid.uuid4()), journal_entry_id=entry.id, school_id=school_id,
        account_id=receivable_account.id, debit=amt, credit=Decimal("0"),
        description=f"Refund {refund.refund_number}",
    ))
    db.add(JournalLine(
        id=str(uuid.uuid4()), journal_entry_id=entry.id, school_id=school_id,
        account_id=cash_account.id, debit=Decimal("0"), credit=amt,
        description=f"Refund {refund.refund_number}",
    ))
    return entry


def get_receipt_by_id(db: Session, receipt_id: str, parent_id: str) -> Optional[Receipt]:
    """Get receipt by ID, ensuring parent ownership."""
    receipt = db.query(Receipt).filter(
        Receipt.id == receipt_id,
        Receipt.parent_id == parent_id
    ).first()
    return receipt


def get_payment_receipts(db: Session, payment_id: str, school_id: str) -> list[Receipt]:
    """Get all receipts for a payment."""
    return db.query(Receipt).filter(
        Receipt.payment_id == payment_id,
        Receipt.school_id == school_id
    ).all()
