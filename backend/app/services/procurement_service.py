"""Purchase-order lifecycle with real line items and stock-receiving.

A PO carries line items (``PurchaseOrderItem``) referencing inventory items
with real unit costs. Receiving a PO:
  - writes one ``StockMovement`` ("in") per received line,
  - increases ``InventoryItem.quantity``,
  - updates ``InventoryItem.unit_price`` to the weighted average cost
    (existing on-hand value + received value) / (qty + received qty),
  - marks the PO ``received`` (or ``partial``) with ``received_at``.

Receiving is idempotent per line: a line cannot receive more than
``quantity - quantity_received``.
"""
from datetime import date
from decimal import Decimal

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.exceptions import BadRequestException, NotFoundException
from app.models.account import Account
from app.models.inventory import InventoryItem, StockMovement
from app.models.journal import JournalEntry, JournalLine
from app.models.procurement import (
    GoodsReceipt, GoodsReceiptLine, PurchaseOrder, PurchaseOrderItem,
    SupplierPayment, SupplierPaymentAllocation,
)
from app.models.user import User
from app.utils.sequence import next_sequence_number as _next_sequence_number


def _d(value) -> Decimal:
    return Decimal(str(value))


def _load_po(db: Session, po_id: str, school_id: str) -> PurchaseOrder:
    po = db.query(PurchaseOrder).filter(
        PurchaseOrder.id == po_id,
        PurchaseOrder.school_id == school_id,
    ).first()
    if not po:
        raise NotFoundException("Purchase order not found")
    return po


def create_po(db: Session, school_id: str, data, user_id: str) -> PurchaseOrder:
    if not data.items:
        raise BadRequestException("A purchase order needs at least one line item")
    po = PurchaseOrder(
        po_number=_next_sequence_number(db, "PO", school_id),
        purchase_request_id=data.purchase_request_id,
        supplier=data.supplier,
        supplier_id=getattr(data, "supplier_id", None),
        expected_date=getattr(data, "expected_date", None),
        status="draft",
        school_id=school_id,
        created_by=user_id,
    )
    db.add(po)
    db.flush()
    for line in data.items:
        db.add(PurchaseOrderItem(
            purchase_order_id=po.id,
            item_id=line.item_id,
            description=line.description,
            quantity=_d(line.quantity),
            unit_cost=_d(line.unit_cost),
            quantity_received=Decimal("0.00"),
            school_id=school_id,
        ))
    # autoflush=False: sum the validated payload directly instead of querying
    # lines that are still pending in the session.
    po.total_amount = sum((_d(i.quantity) * _d(i.unit_cost) for i in data.items), Decimal("0.00"))
    log_audit(db, user_id, "PURCHASE_ORDER_CREATED", "purchase_order", po.id,
              f"PO {po.po_number} created ({len(data.items)} lines, total {po.total_amount})",
              school_id=school_id)
    db.commit()
    db.refresh(po)
    return po


def get_po(db: Session, po_id: str, school_id: str) -> PurchaseOrder:
    return _load_po(db, po_id, school_id)


def list_pos(db: Session, school_id: str, status: str | None = None,
             include_deleted: bool = False, skip: int = 0, limit: int = 200) -> list[PurchaseOrder]:
    q = db.query(PurchaseOrder).filter(PurchaseOrder.school_id == school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if status:
        q = q.filter(PurchaseOrder.status == status)
    return q.order_by(PurchaseOrder.created_at.desc()).offset(skip).limit(limit).all()


def reorder_suggestions(db: Session, school_id: str) -> list[dict]:
    """Suggested restock lines for low-stock items, grouped by supplier.

    A low-stock item is one with min_quantity > 0 and quantity <= min_quantity.
    Items that already sit on an OPEN purchase order (draft/submitted/approved/
    partial) are skipped to avoid double-ordering. Cost and supplier come from
    the item's most recent PO line (falling back to the item's unit price);
    suggested quantity tops the stock back up to twice the minimum (at least
    one minimum's worth).
    """
    items = db.query(InventoryItem).filter(
        InventoryItem.school_id == school_id,
        InventoryItem.deleted_at.is_(None),
    ).all()
    low = [i for i in items
           if _d(i.min_quantity or 0) > 0 and _d(i.quantity) <= _d(i.min_quantity)]
    if not low:
        return []

    open_item_ids = {
        row[0] for row in (
            db.query(PurchaseOrderItem.item_id)
            .join(PurchaseOrder, PurchaseOrderItem.purchase_order_id == PurchaseOrder.id)
            .filter(PurchaseOrder.school_id == school_id,
                    PurchaseOrder.status.in_(("draft", "submitted", "approved", "partial")),
                    PurchaseOrderItem.item_id.isnot(None))
            .all()
        )
    }

    # Most recent PO line per item -> last negotiated cost + supplier.
    history = (db.query(PurchaseOrderItem, PurchaseOrder)
               .join(PurchaseOrder, PurchaseOrderItem.purchase_order_id == PurchaseOrder.id)
               .filter(PurchaseOrder.school_id == school_id,
                       PurchaseOrderItem.item_id.isnot(None))
               .order_by(PurchaseOrder.created_at.desc())
               .all())
    last_by_item: dict[str, tuple] = {}
    for line, po in history:
        if line.item_id not in last_by_item:
            last_by_item[line.item_id] = (_d(line.unit_cost), po.supplier_id, po.supplier)

    groups: dict[str, dict] = {}
    for it in sorted(low, key=lambda x: (x.name or "").lower()):
        if it.id in open_item_ids:
            continue
        cost, sup_id, sup_name = last_by_item.get(it.id, (_d(it.unit_price or 0), None, None))
        suggested = max(_d(it.min_quantity) * 2 - _d(it.quantity), _d(it.min_quantity))
        key = sup_id or (f"name:{sup_name}" if sup_name else "unassigned")
        g = groups.setdefault(key, {
            "supplier_id": sup_id, "supplier_name": sup_name,
            "items": [], "estimated_total": 0.0,
        })
        g["items"].append({
            "item_id": it.id, "name": it.name,
            "quantity_on_hand": float(_d(it.quantity)),
            "min_quantity": float(_d(it.min_quantity)),
            "suggested_quantity": float(suggested),
            "unit_cost": float(cost),
        })
        g["estimated_total"] += float(suggested * cost)

    return sorted(groups.values(), key=lambda g: (g["supplier_name"] is None, g["supplier_name"] or ""))


def po_lines(db: Session, po_ids: list[str]) -> dict[str, list[PurchaseOrderItem]]:
    """Line items grouped by PO id (for list enrichment)."""
    if not po_ids:
        return {}
    rows = (db.query(PurchaseOrderItem)
            .filter(PurchaseOrderItem.purchase_order_id.in_(po_ids),
                    PurchaseOrderItem.deleted_at.is_(None))
            .all())
    grouped: dict[str, list[PurchaseOrderItem]] = {}
    for r in rows:
        grouped.setdefault(r.purchase_order_id, []).append(r)
    return grouped


def _next_payment_number(db: Session, school_id: str) -> str:
    return _next_sequence_number(db, "SP", school_id)


def _paid_by_po(db: Session, po_ids: list[str] | None = None,
                school_id: str | None = None) -> dict[str, Decimal]:
    """Settled amount per PO, summed across payment allocations.

    Single-PO payments and bulk payments look identical here: both carry
    allocation rows. Soft-deleted payments stop counting.
    """
    q = (db.query(SupplierPaymentAllocation.purchase_order_id,
                  func.coalesce(func.sum(SupplierPaymentAllocation.amount), 0))
         .join(SupplierPayment,
               SupplierPaymentAllocation.supplier_payment_id == SupplierPayment.id)
         .filter(SupplierPayment.deleted_at.is_(None))
         .group_by(SupplierPaymentAllocation.purchase_order_id))
    if po_ids is not None:
        q = q.filter(SupplierPaymentAllocation.purchase_order_id.in_(po_ids))
    if school_id is not None:
        q = q.filter(SupplierPayment.school_id == school_id)
    return {po_id: _d(total) for po_id, total in q.all()}


def pay_purchase_order(db: Session, po_id: str, school_id: str, data, user_id: str) -> SupplierPayment:
    """Record a supplier payment against one purchase order.

    Settles part of the open payable: the PO must be received (or partially
    received) and belong to the caller's school; the amount may not exceed
    the outstanding balance (received value minus prior payments). Posts a
    balanced journal entry — Dr Accounts Payable / Cr Cash on Hand — and
    writes an audit record.
    """
    po = _load_po(db, po_id, school_id)
    if po.status not in ("received", "partial"):
        raise BadRequestException(
            f"PO {po.po_number} is {po.status}; payments settle received goods")
    amount = _d(data.amount)
    if amount <= 0:
        raise BadRequestException("Payment amount must be positive")
    received_value = sum(
        _d(l.unit_cost) * _d(l.quantity_received or 0)
        for l in po_lines(db, [po.id]).get(po.id, []))
    if received_value <= 0:
        raise BadRequestException(f"PO {po.po_number} has no received value to settle")
    paid_before = _paid_by_po(db, po_ids=[po.id]).get(po.id, _d(0))
    outstanding = received_value - paid_before
    if amount > outstanding:
        raise BadRequestException(
            f"Payment would exceed the outstanding balance ({outstanding} of {received_value})")
    payment = SupplierPayment(
        payment_number=_next_payment_number(db, school_id),
        purchase_order_id=po.id, school_id=school_id,
        amount=amount, payment_method=data.payment_method,
        payment_date=data.payment_date, reference=data.reference,
        created_by=user_id,
    )
    db.add(payment)
    db.flush()
    db.add(SupplierPaymentAllocation(
        supplier_payment_id=payment.id, purchase_order_id=po.id,
        school_id=school_id, amount=amount))
    payable_acct = _find_or_create_account(
        db, school_id, number="2000", name="Accounts Payable",
        account_type="liability", normal_side="credit")
    cash_acct = _find_or_create_account(
        db, school_id, number="1001", name="Cash on Hand",
        account_type="asset", normal_side="debit")
    from app.utils.sequence import next_sequence_number as _seq
    entry = JournalEntry(
        entry_number=_seq(db, "JE", school_id),
        entry_date=data.payment_date,
        description=f"Supplier payment {payment.payment_number} for PO {po.po_number}: settled {po.supplier}",
        school_id=school_id, created_by=user_id,
    )
    db.add(entry)
    db.flush()
    db.add(JournalLine(journal_entry_id=entry.id, school_id=school_id,
                       account_id=payable_acct.id, debit=amount, credit=0,
                       description=f"{payment.payment_number} AP settled for {po.po_number}"))
    db.add(JournalLine(journal_entry_id=entry.id, school_id=school_id,
                       account_id=cash_acct.id, debit=0, credit=amount,
                       description=f"{payment.payment_number} paid to {po.supplier}"))
    payment.journal_entry_id = entry.id
    log_audit(db, user_id, "SUPPLIER_PAYMENT_RECORDED", "supplier_payment", payment.id,
              f"{payment.payment_number}: {amount} to {po.supplier} for {po.po_number}",
              school_id=school_id)
    db.commit()
    db.refresh(payment)
    return payment


def payments_for(db: Session, po_ids: list[str]) -> dict[str, list[dict]]:
    """Supplier payments grouped by PO id (for list/detail enrichment).

    Goes through allocations, so a PO's list includes both its direct
    payments and the per-PO slices of bulk payments.
    """
    if not po_ids:
        return {}
    rows = (db.query(SupplierPaymentAllocation, SupplierPayment)
            .join(SupplierPayment,
                  SupplierPaymentAllocation.supplier_payment_id == SupplierPayment.id)
            .filter(SupplierPaymentAllocation.purchase_order_id.in_(po_ids),
                    SupplierPayment.deleted_at.is_(None))
            .order_by(SupplierPayment.payment_date.desc(), SupplierPayment.created_at.desc())
            .all())
    grouped: dict[str, list[dict]] = {}
    for alloc, p in rows:
        grouped.setdefault(alloc.purchase_order_id, []).append({
            "id": p.id,
            "payment_number": p.payment_number,
            "amount": alloc.amount,
            "payment_method": p.payment_method,
            "payment_date": p.payment_date,
            "reference": p.reference,
            "journal_entry_id": p.journal_entry_id,
            "created_by": p.created_by,
            "created_at": p.created_at,
        })
    return grouped


def void_supplier_payment(db: Session, payment_id: str, school_id: str, data, user_id: str) -> tuple[SupplierPayment, JournalEntry]:
    """Void a supplier payment and unwind its settlement effect.

    Soft-deletes the payment (every read path filters on ``deleted_at``, so
    its allocations instantly stop counting: per-PO lists, aging netting,
    statement totals — the POs' outstanding balances are restored), posts the
    reversing journal entry — Dr Cash on Hand / Cr Accounts Payable — and
    flags the original entry ``is_reversed`` like ``reverse_journal_entry``
    does. The payment row, its allocation rows and both journal entries are
    kept for the audit trail; the void itself is audited.
    """
    from datetime import UTC, datetime

    # include_deleted: the auto-filter would hide already-voided payments,
    # and we need to see them to return "already voided" instead of 404.
    payment = (db.query(SupplierPayment)
               .filter(SupplierPayment.id == payment_id,
                       SupplierPayment.school_id == school_id)
               .execution_options(include_deleted=True)
               .first())
    if not payment:
        raise NotFoundException("Supplier payment not found")
    if payment.deleted_at is not None:
        raise BadRequestException("Supplier payment is already voided")
    original_je = (db.query(JournalEntry)
                   .filter(JournalEntry.id == payment.journal_entry_id)
                   .first()) if payment.journal_entry_id else None
    if original_je is not None and original_je.is_reversed:
        raise BadRequestException("Payment's journal entry is already reversed")

    allocations = (db.query(SupplierPaymentAllocation)
                   .filter(SupplierPaymentAllocation.supplier_payment_id == payment.id)
                   .all())
    po_ids = [a.purchase_order_id for a in allocations]
    po_rows = (db.query(PurchaseOrder)
               .filter(PurchaseOrder.id.in_(po_ids)).all()) if po_ids else []
    po_numbers = {po.po_number for po in po_rows}
    supplier_name = po_rows[0].supplier if po_rows else "supplier"

    now = datetime.now(UTC)
    payment.deleted_at = now

    payable_acct = _find_or_create_account(
        db, school_id, number="2000", name="Accounts Payable",
        account_type="liability", normal_side="credit")
    cash_acct = _find_or_create_account(
        db, school_id, number="1001", name="Cash on Hand",
        account_type="asset", normal_side="debit")
    from app.utils.sequence import next_sequence_number as _seq
    entry = JournalEntry(
        entry_number=_seq(db, "JE", school_id),
        entry_date=now.date(),
        description=(f"Supplier payment {payment.payment_number} to {supplier_name} reversed: "
                     f"settled {', '.join(sorted(po_numbers))}" if po_numbers
                     else f"Supplier payment {payment.payment_number} to {supplier_name} reversed"),
        school_id=school_id, created_by=user_id,
    )
    db.add(entry)
    db.flush()
    db.add(JournalLine(journal_entry_id=entry.id, school_id=school_id,
                       account_id=cash_acct.id, debit=payment.amount, credit=0,
                       description=f"{payment.payment_number} void: cash re-instated"))
    db.add(JournalLine(journal_entry_id=entry.id, school_id=school_id,
                       account_id=payable_acct.id, debit=0, credit=payment.amount,
                       description=f"{payment.payment_number} void: AP restored"))
    if original_je is not None:
        original_je.is_reversed = True
        original_je.reversed_entry_id = entry.id
    db.flush()
    log_audit(db, user_id, "SUPPLIER_PAYMENT_REVERSED", "supplier_payment", payment.id,
              f"{payment.payment_number} voided ({data.reason}): reversal JE {entry.entry_number}, "
              f"{len(allocations)} allocation(s) unwound",
              school_id=school_id)
    db.commit()
    db.refresh(payment)
    return payment, entry


def pay_supplier(db: Session, supplier_id: str, school_id: str, data, user_id: str) -> tuple[SupplierPayment, dict[str, Decimal]]:
    """Record one supplier payment settled across several purchase orders.

    Each allocation names a PO of this supplier and the amount of it being
    settled; no allocation may exceed that PO's outstanding balance (received
    value minus prior settlements via allocations). Posts a single balanced
    journal entry — Dr Accounts Payable (total) / Cr Cash on Hand — and one
    audit record. Returns the payment plus its {po_id: amount} allocations.
    """
    from app.models.inventory import Supplier

    supplier = db.query(Supplier).filter(
        Supplier.id == supplier_id, Supplier.school_id == school_id).first()
    if not supplier:
        raise NotFoundException("Supplier not found")

    amounts: dict[str, Decimal] = {}
    total = _d(0)
    for alloc in data.allocations:
        if alloc.purchase_order_id in amounts:
            raise BadRequestException("Duplicate purchase order in allocations")
        po = _load_po(db, alloc.purchase_order_id, school_id)
        if po.supplier_id != supplier_id:
            raise BadRequestException(
                f"PO {po.po_number} does not belong to supplier {supplier.name}")
        if po.status not in ("received", "partial"):
            raise BadRequestException(
                f"PO {po.po_number} is {po.status}; payments settle received goods")
        received_value = sum(
            _d(l.unit_cost) * _d(l.quantity_received or 0)
            for l in po_lines(db, [po.id]).get(po.id, []))
        if received_value <= 0:
            raise BadRequestException(f"PO {po.po_number} has no received value to settle")
        paid_before = _paid_by_po(db, po_ids=[po.id]).get(po.id, _d(0))
        outstanding = received_value - paid_before
        amount = _d(alloc.amount)
        if amount > outstanding:
            raise BadRequestException(
                f"Allocation for PO {po.po_number} would exceed the outstanding balance "
                f"({outstanding} of {received_value})")
        amounts[po.id] = amount
        total += amount

    payment = SupplierPayment(
        payment_number=_next_payment_number(db, school_id),
        purchase_order_id=None, school_id=school_id,
        amount=total, payment_method=data.payment_method,
        payment_date=data.payment_date, reference=data.reference,
        created_by=user_id,
    )
    db.add(payment)
    db.flush()
    for po_id, amount in amounts.items():
        db.add(SupplierPaymentAllocation(
            supplier_payment_id=payment.id, purchase_order_id=po_id,
            school_id=school_id, amount=amount))

    payable_acct = _find_or_create_account(
        db, school_id, number="2000", name="Accounts Payable",
        account_type="liability", normal_side="credit")
    cash_acct = _find_or_create_account(
        db, school_id, number="1001", name="Cash on Hand",
        account_type="asset", normal_side="debit")
    from app.utils.sequence import next_sequence_number as _seq
    po_numbers = {
        pn for (pn,) in (db.query(PurchaseOrder.po_number)
                         .filter(PurchaseOrder.id.in_(list(amounts))).all())
    }
    entry = JournalEntry(
        entry_number=_seq(db, "JE", school_id),
        entry_date=data.payment_date,
        description=(f"Supplier payment {payment.payment_number} to {supplier.name}: "
                     f"settled {', '.join(sorted(po_numbers))}"),
        school_id=school_id, created_by=user_id,
    )
    db.add(entry)
    db.flush()
    db.add(JournalLine(journal_entry_id=entry.id, school_id=school_id,
                       account_id=payable_acct.id, debit=total, credit=0,
                       description=f"{payment.payment_number} AP settled for {len(amounts)} PO(s)"))
    db.add(JournalLine(journal_entry_id=entry.id, school_id=school_id,
                       account_id=cash_acct.id, debit=0, credit=total,
                       description=f"{payment.payment_number} paid to {supplier.name}"))
    payment.journal_entry_id = entry.id
    log_audit(db, user_id, "SUPPLIER_PAYMENT_RECORDED", "supplier_payment", payment.id,
              f"{payment.payment_number}: {total} to {supplier.name} across {len(amounts)} PO(s)",
              school_id=school_id)
    db.commit()
    db.refresh(payment)
    return payment, amounts


def ap_aging(db: Session, school_id: str) -> dict:
    """Accounts-payable aging for finance.

    Every received (or partially received) purchase order is an open payable
    until finance settles it against the supplier — there is no PO-level
    payment entity yet, so "age" is measured from the goods-receipt date
    (``received_at``) and the full received value counts as outstanding.
    Buckets: current (0-30d), 31-60, 61-90, 90+ days. Cancelled/never-received
    POs contribute nothing. Rows sort by total outstanding, descending.
    """
    from datetime import UTC, datetime

    pos = (db.query(PurchaseOrder)
           .filter(PurchaseOrder.school_id == school_id,
                   PurchaseOrder.status.in_(["received", "partial"]),
                   PurchaseOrder.deleted_at.is_(None))
           .all())
    buckets = {"current": 0.0, "d31_60": 0.0, "d61_90": 0.0, "d90_plus": 0.0}
    today = datetime.now(UTC).date()
    lines = po_lines(db, [p.id for p in pos])
    # Settlements made against each PO reduce the outstanding balance
    # (via allocation rows: single-PO and bulk payments alike).
    paid_by_po: dict[str, Decimal] = _paid_by_po(db, school_id=school_id)
    by_supplier: dict[str, dict] = {}
    for po in pos:
        # Received POs owe their full total; partial POs owe only the value
        # of what has actually been received (per-line received qty × cost).
        if po.status == "received":
            received = _d(po.total_amount or 0)
        else:
            received = sum(_d(l.unit_cost) * _d(l.quantity_received or 0)
                           for l in lines.get(po.id, []))
        received -= paid_by_po.get(po.id, _d(0))
        if received <= 0:
            # Fully settled (or over-settled) POs drop off the report.
            continue
        days = (today - po.received_at.date()).days if po.received_at else 0
        bucket = "current" if days <= 30 else "d31_60" if days <= 60 else "d61_90" if days <= 90 else "d90_plus"
        buckets[bucket] += float(received)
        key = po.supplier_id or f"unlinked:{po.supplier}"
        row = by_supplier.setdefault(key, {
            "supplier_id": po.supplier_id, "supplier": po.supplier,
            "current": 0.0, "d31_60": 0.0, "d61_90": 0.0, "d90_plus": 0.0,
            "total": 0.0, "po_count": 0,
        })
        row[bucket] += float(received)
        row["total"] += float(received)
        row["po_count"] += 1
    rows = sorted(by_supplier.values(), key=lambda r: (-r["total"], r["supplier"]))
    return {"rows": rows, "totals": buckets, "grand_total": sum(buckets.values()),
            "as_of": today.isoformat()}


def procurement_dashboard(db: Session, school_id: str) -> dict:
    """Procurement overview for the inventory dashboard.

    Counts open (draft/submitted/approved/partial) and received POs, values
    the pipeline in three ways — on order (undelivered line value), received
    (delivered value), outstanding (received value not yet settled through
    payment allocations) — and lists the unpaid POs, most valuable first,
    with days-outstanding measured from the goods-receipt date.
    """
    from datetime import UTC, datetime

    today = datetime.now(UTC).date()
    pos = (db.query(PurchaseOrder)
           .filter(PurchaseOrder.school_id == school_id,
                   PurchaseOrder.deleted_at.is_(None))
           .all())
    lines = po_lines(db, [p.id for p in pos]) if pos else {}
    open_pos = [p for p in pos if p.status in ("draft", "submitted", "approved", "partial")]
    received_pos = [p for p in pos if p.status in ("received", "partial")]

    on_order_value = sum(
        _d(l.unit_cost) * (_d(l.quantity) - _d(l.quantity_received or 0))
        for pid in open_pos for l in lines.get(pid, []))
    received_value = sum(
        (_d(p.total_amount or 0) if p.status == "received"
         else sum(_d(l.unit_cost) * _d(l.quantity_received or 0)
                  for l in lines.get(p.id, [])))
        for p in received_pos)

    paid_by_po = _paid_by_po(db, school_id=school_id)
    unpaid: list[dict] = []
    for po in received_pos:
        received = (_d(po.total_amount or 0) if po.status == "received"
                    else sum(_d(l.unit_cost) * _d(l.quantity_received or 0)
                             for l in lines.get(po.id, [])))
        open_amt = received - paid_by_po.get(po.id, _d(0))
        if open_amt <= 0:
            continue
        unpaid.append({
            "po_id": po.id, "po_number": po.po_number,
            "supplier": po.supplier, "supplier_id": po.supplier_id,
            "outstanding": float(round(open_amt, 2)),
            "days_outstanding": (today - po.received_at.date()).days if po.received_at else 0,
        })
    unpaid.sort(key=lambda r: (-r["outstanding"], r["po_number"]))

    return {
        "open_pos": len(open_pos),
        "received_pos": len(received_pos),
        "on_order_value": float(round(on_order_value, 2)),
        "received_value": float(round(received_value, 2)),
        "total_outstanding": float(round(sum(r["outstanding"] for r in unpaid), 2)),
        "unpaid_pos": unpaid,
        "as_of": today.isoformat(),
    }


def update_po_status(db: Session, po_id: str, status: str, school_id: str, user_id: str) -> PurchaseOrder:
    po = _load_po(db, po_id, school_id)
    allowed = {"draft", "submitted", "approved", "cancelled"}
    if status not in allowed:
        raise BadRequestException(f"Status must be one of: {', '.join(sorted(allowed))}")
    if po.status == "received":
        raise BadRequestException("Received orders cannot change status")
    po.status = status
    log_audit(db, user_id, "PURCHASE_ORDER_STATUS", "purchase_order", po.id,
              f"PO {po.po_number} -> {status}", school_id=school_id)
    db.commit()
    db.refresh(po)
    return po


def receipts_for(db: Session, po_ids: list[str]) -> dict[str, list[dict]]:
    """Goods receipts (header + lines) grouped by PO id, newest first."""
    if not po_ids:
        return {}
    receipts = (db.query(GoodsReceipt)
                .filter(GoodsReceipt.purchase_order_id.in_(po_ids),
                        GoodsReceipt.deleted_at.is_(None))
                .order_by(GoodsReceipt.created_at.desc())
                .all())
    if not receipts:
        return {}
    lines = (db.query(GoodsReceiptLine)
             .filter(GoodsReceiptLine.goods_receipt_id.in_([r.id for r in receipts]),
                     GoodsReceiptLine.deleted_at.is_(None))
             .all())
    lines_by_gr: dict[str, list[GoodsReceiptLine]] = {}
    for l in lines:
        lines_by_gr.setdefault(l.goods_receipt_id, []).append(l)
    # Journal entries reference their GRN in the description ("... {gr_number} ...").
    gr_numbers = [r.gr_number for r in receipts]
    jes = (db.query(JournalEntry)
           .filter(JournalEntry.school_id == receipts[0].school_id,
                   JournalEntry.deleted_at.is_(None))
           .all()) if receipts else []
    je_by_gr: dict[str, str] = {}
    je_approved_by_gr: dict[str, bool] = {}
    for je in jes:
        for num in gr_numbers:
            if num and num in (je.description or ""):
                je_by_gr[num] = je.entry_number
                je_approved_by_gr[num] = bool(je.approved_by)
    receiver_ids = {r.received_by for r in receipts if r.received_by}
    receivers = (db.query(User.id, User.full_name)
                 .filter(User.id.in_(receiver_ids)).all()) if receiver_ids else []
    receiver_names = {uid: name for uid, name in receivers}
    grouped: dict[str, list[dict]] = {}
    for r in receipts:
        grouped.setdefault(r.purchase_order_id, []).append({
            "id": r.id,
            "gr_number": r.gr_number,
            "received_by": r.received_by,
            "notes": r.notes,
            "status": r.status,
            "created_at": r.created_at,
            "journal_entry_number": je_by_gr.get(r.gr_number),
            "journal_entry_approved": je_approved_by_gr.get(r.gr_number),
            "received_by_name": receiver_names.get(r.received_by),
            "lines": [{
                "id": l.id,
                "item_id": l.item_id,
                "description": l.description,
                "quantity": l.quantity,
                "unit_cost": l.unit_cost,
            } for l in lines_by_gr.get(r.id, [])],
        })
    return grouped


def _find_or_create_account(db: Session, school_id: str, *, number: str, name: str,
                            account_type: str, normal_side: str):
    acct = db.query(Account).filter(
        Account.school_id == school_id, Account.name == name, Account.is_active == True
    ).first()
    if not acct:
        acct = Account(account_number=number, name=name, account_type=account_type,
                       normal_side=normal_side, school_id=school_id, is_active=True)
        db.add(acct)
        db.flush()
    return acct


def _create_receipt_journal_entry(db: Session, gr, po, user_id: str):
    """Draft-balanced JE for a goods receipt: Dr Inventory / Cr Accounts Payable.

    Accounts are auto-provisioned per school (same pattern as payment JEs) so
    the flow works on a fresh chart; the entry stays unapproved for finance to
    review. No-ops only if the journal tables are unavailable.
    """
    inventory_acct = _find_or_create_account(
        db, gr.school_id, number="1300", name="Inventory",
        account_type="asset", normal_side="debit")
    payable_acct = _find_or_create_account(
        db, gr.school_id, number="2000", name="Accounts Payable",
        account_type="liability", normal_side="credit")
    amount = sum((_d(l.quantity) * _d(l.unit_cost) for l in gr.lines_ref), Decimal("0.00"))
    if amount <= 0:
        return None
    from app.utils.sequence import next_sequence_number as _seq
    entry = JournalEntry(
        entry_number=_seq(db, "JE", gr.school_id),
        entry_date=po.received_at.date() if po.received_at else __import__("datetime").date.today(),
        description=f"Goods receipt {gr.gr_number} for PO {po.po_number}: inventory received on credit",
        school_id=gr.school_id, created_by=user_id,
    )
    db.add(entry)
    db.flush()
    db.add(JournalLine(journal_entry_id=entry.id, school_id=gr.school_id,
                       account_id=inventory_acct.id, debit=amount, credit=0,
                       description=f"{gr.gr_number} inventory received"))
    db.add(JournalLine(journal_entry_id=entry.id, school_id=gr.school_id,
                       account_id=payable_acct.id, debit=0, credit=amount,
                       description=f"{gr.gr_number} payable to {po.supplier}"))
    log_audit(db, user_id, "RECEIPT_JOURNAL_POSTED", "goods_receipt", gr.id,
              f"JE {entry.entry_number} for {gr.gr_number}: Dr Inventory {amount} / Cr AP {amount}",
              school_id=gr.school_id)
    return entry


def receive_po(db: Session, po_id: str, school_id: str, user_id: str,
               lines: list[dict] | None = None, notes: str | None = None) -> PurchaseOrder:
    """Receive stock for a PO.

    ``lines`` is an optional list of ``{"line_id": ..., "quantity": ...}``;
    omitted lines default to their full remaining quantity. Lines with
    ``item_id`` set write StockMovements and update stock + weighted-average
    unit cost; non-stock lines (``item_id`` NULL) only update received counts.
    Every receive event writes a goods receipt note (GRN header + lines).
    """
    po = _load_po(db, po_id, school_id)
    if po.status in ("draft", "cancelled"):
        raise BadRequestException(
            f"PO {po.po_number} is {po.status}; submit and approve it before receiving")
    if po.status == "received":
        raise BadRequestException(f"PO {po.po_number} was already fully received")

    db_lines = {str(l.id): l for l in db.query(PurchaseOrderItem).filter(
        PurchaseOrderItem.purchase_order_id == po.id,
        PurchaseOrderItem.deleted_at.is_(None),
    ).all()}
    if not db_lines:
        raise BadRequestException("Purchase order has no line items")

    to_receive: dict[str, Decimal] = {}
    if lines:
        for entry in lines:
            lid = str(entry.get("line_id", ""))
            if lid not in db_lines:
                raise NotFoundException(f"Line {lid} not found on this PO")
            to_receive[lid] = _d(entry.get("quantity"))
    else:
        for lid, l in db_lines.items():
            remaining = _d(l.quantity) - _d(l.quantity_received or 0)
            if remaining > 0:
                to_receive[lid] = remaining

    received_any = False
    for lid, qty in to_receive.items():
        line = db_lines[lid]
        remaining = _d(line.quantity) - _d(line.quantity_received or 0)
        if qty <= 0:
            raise BadRequestException(f"Receive quantity must be positive (line '{line.description}')")
        if qty > remaining:
            raise BadRequestException(
                f"Cannot receive {qty} of '{line.description}'; only {remaining} outstanding")
        if line.item_id:
            item = db.query(InventoryItem).filter(
                InventoryItem.id == line.item_id,
                InventoryItem.school_id == school_id,
            ).first()
            if not item:
                raise NotFoundException(f"Inventory item for line '{line.description}' not found")
            old_qty = _d(item.quantity)
            old_cost = _d(item.unit_price or 0)
            new_qty = old_qty + qty
            # Weighted-average cost: preserve existing on-hand value.
            total_value = old_cost * old_qty + _d(line.unit_cost) * qty
            item.unit_price = (total_value / new_qty).quantize(Decimal("0.01")) if new_qty else old_cost
            item.quantity = new_qty
            db.add(StockMovement(
                item_id=item.id, movement_type="in", quantity=qty,
                reference=po.po_number,
                notes=f"Received {qty} @ {line.unit_cost} from {po.supplier}",
                school_id=school_id, created_by=user_id,
            ))
        line.quantity_received = (_d(line.quantity_received or 0) + qty)
        received_any = True

    if not received_any:
        raise BadRequestException("Nothing left to receive on this PO")

    fully = all(_d(l.quantity) - _d(l.quantity_received or 0) <= 0 for l in db_lines.values())
    po.status = "received" if fully else "partial"
    if fully:
        po.received_at = __import__("datetime").datetime.now(__import__("datetime").UTC)

    # Goods receipt note: one per receive event, lines mirror what arrived.
    gr = GoodsReceipt(
        gr_number=_next_sequence_number(db, "GRN", school_id),
        purchase_order_id=po.id,
        school_id=school_id,
        received_by=user_id,
        notes=notes,
        status="completed",
    )
    db.add(gr)
    db.flush()
    gr_lines = []
    for lid, qty in to_receive.items():
        line = db_lines[lid]
        gl = GoodsReceiptLine(
            goods_receipt_id=gr.id,
            purchase_order_item_id=line.id,
            item_id=line.item_id,
            description=line.description,
            quantity=qty,
            unit_cost=_d(line.unit_cost),
            school_id=school_id,
        )
        db.add(gl)
        gr_lines.append(gl)
    db.flush()
    gr.lines_ref = gr_lines  # transient: value snapshot for the JE builder

    # Finance trail: Dr Inventory / Cr Accounts Payable for the receipt value.
    # Journaling must never block stock receipt: on any failure the session is
    # re-synced so the GR/stock writes already staged above still commit, just
    # without the JE (finance can post it manually).
    try:
        je = _create_receipt_journal_entry(db, gr, po, user_id)
    except Exception:  # noqa: BLE001
        import logging
        logging.getLogger(__name__).warning(
            "Receipt journaling failed for %s; receipt commits without JE",
            gr.gr_number, exc_info=True)
        db.rollback()
        po.status = "received" if fully else "partial"
        if fully:
            po.received_at = __import__("datetime").datetime.now(__import__("datetime").UTC)
        gr2 = GoodsReceipt(
            id=gr.id, gr_number=gr.gr_number, purchase_order_id=po.id,
            school_id=school_id, received_by=user_id, notes=notes, status="completed",
        )
        db.add(gr2)
        db.flush()
        for lid, qty in to_receive.items():
            line = db_lines[lid]
            db.add(GoodsReceiptLine(
                goods_receipt_id=gr.id, purchase_order_item_id=line.id,
                item_id=line.item_id, description=line.description,
                quantity=qty, unit_cost=_d(line.unit_cost), school_id=school_id,
            ))
        je = None

    log_audit(db, user_id, "PURCHASE_ORDER_RECEIVED", "purchase_order", po.id,
              f"PO {po.po_number} received ({po.status}) via {gr.gr_number}"
              + (f" JE {je.entry_number}" if je else ""), school_id=school_id)
    db.commit()
    db.refresh(po)
    return po


def supplier_statement(db: Session, school_id: str, supplier_id: str) -> dict:
    """Per-supplier statement: every received (or partial) PO, every payment,
    and the running outstanding balance.

    Entries are ordered oldest-first (goods received increase what the school
    owes, supplier payments reduce it); the statement closes with the same
    bucket breakdown as the aging report, computed for this supplier only.
    Raises NotFound for foreign/unknown supplier ids.
    """
    from app.models.inventory import Supplier

    supplier = db.query(Supplier).filter(
        Supplier.id == supplier_id, Supplier.school_id == school_id).first()
    if not supplier:
        raise NotFoundException("Supplier not found")

    pos = (db.query(PurchaseOrder)
           .filter(PurchaseOrder.school_id == school_id,
                   PurchaseOrder.supplier_id == supplier_id,
                   PurchaseOrder.status.in_(["received", "partial"]),
                   PurchaseOrder.deleted_at.is_(None))
           .order_by(PurchaseOrder.received_at.asc().nullslast(), PurchaseOrder.created_at.asc())
           .all())
    lines = po_lines(db, [p.id for p in pos])
    paid_by_po: dict[str, Decimal] = _paid_by_po(db, po_ids=[p.id for p in pos],
                                                 school_id=school_id)
    # Payments touching this supplier's POs — via allocations, deduped, so a
    # bulk payment appears once no matter how many of its allocations land
    # on this supplier's orders.
    payment_ids = (db.query(SupplierPaymentAllocation.supplier_payment_id)
                   .join(SupplierPayment,
                         SupplierPaymentAllocation.supplier_payment_id == SupplierPayment.id)
                   .filter(SupplierPaymentAllocation.purchase_order_id.in_([p.id for p in pos]),
                           SupplierPayment.deleted_at.is_(None))
                   .all()) if pos else []
    payments = (db.query(SupplierPayment)
                .filter(SupplierPayment.id.in_([r[0] for r in payment_ids]),
                        SupplierPayment.deleted_at.is_(None))
                .order_by(SupplierPayment.payment_date.asc(), SupplierPayment.created_at.asc())
                .all()) if payment_ids else []

    events: list[dict] = []
    for po in pos:
        received = (_d(po.total_amount or 0) if po.status == "received"
                    else sum(_d(l.unit_cost) * _d(l.quantity_received or 0)
                             for l in lines.get(po.id, [])))
        if received <= 0:
            continue
        events.append({
            "type": "po", "date": (po.received_at.date() if po.received_at
                                   else po.created_at.date() if po.created_at else None),
            "po_number": po.po_number, "label": f"Goods received — {po.po_number}",
            "amount": float(received), "po_id": po.id,
        })
    for p in payments:
        events.append({
            "type": "payment", "date": p.payment_date,
            "label": f"Payment {p.payment_number}",
            "amount": -float(p.amount), "reference": p.reference,
            "payment_id": p.id, "journal_entry_id": p.journal_entry_id,
        })
    events.sort(key=lambda e: (e["date"] or date.today(), 0 if e["type"] == "po" else 1))
    for e in events:  # serialize dates for JSON
        e["date"] = e["date"].isoformat() if e["date"] else None

    total_received = sum(e["amount"] for e in events if e["type"] == "po")
    total_paid = -sum(e["amount"] for e in events if e["type"] == "payment")
    outstanding = round(total_received - total_paid, 2)

    # Aging buckets for this supplier (same convention as ap_aging).
    from datetime import UTC, datetime
    today = datetime.now(UTC).date()
    buckets = {"current": 0.0, "d31_60": 0.0, "d61_90": 0.0, "d90_plus": 0.0}
    remaining = outstanding
    if remaining > 0:
        _d(0)
        for po in pos:
            received = (_d(po.total_amount or 0) if po.status == "received"
                        else sum(_d(l.unit_cost) * _d(l.quantity_received or 0)
                                 for l in lines.get(po.id, [])))
            settled = paid_by_po.get(po.id, _d(0))
            open_amt = received - settled
            if open_amt <= 0:
                continue
            days = (today - po.received_at.date()).days if po.received_at else 0
            bucket = ("current" if days <= 30 else "d31_60" if days <= 60
                      else "d61_90" if days <= 90 else "d90_plus")
            take = min(_d(str(remaining)), open_amt)
            buckets[bucket] += float(take)
            remaining = float(_d(str(remaining)) - take)
            if remaining <= 0:
                break

    # Per-PO open balances (what a bulk payment can still settle today).
    open_pos: list[dict] = []
    for po in pos:
        received = (_d(po.total_amount or 0) if po.status == "received"
                    else sum(_d(l.unit_cost) * _d(l.quantity_received or 0)
                             for l in lines.get(po.id, [])))
        settled = paid_by_po.get(po.id, _d(0))
        open_amt = received - settled
        if open_amt <= 0:
            continue
        open_pos.append({
            "po_id": po.id, "po_number": po.po_number,
            "received_value": float(received), "paid": float(settled),
            "outstanding": float(open_amt),
            "received_at": (po.received_at.date().isoformat() if po.received_at else None),
        })
    open_pos.sort(key=lambda r: r["po_number"])

    return {
        "supplier": {"id": supplier.id, "name": supplier.name,
                     "contact_person": supplier.contact_person, "phone": supplier.phone,
                     "email": supplier.email},
        "events": events,
        "total_received": round(total_received, 2),
        "total_paid": round(total_paid, 2),
        "outstanding": outstanding,
        "aging": buckets,
        "open_pos": open_pos,
        "as_of": today.isoformat(),
    }
