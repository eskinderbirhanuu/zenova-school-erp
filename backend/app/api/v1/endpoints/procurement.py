from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_auth_context, get_db, get_include_deleted
from app.core.auth_deps import AuthContext
from app.core.exceptions import NotFoundException
from app.core.pagination import build_paginated_response, paginate
from app.core.permissions import Permission
from app.models.inventory import InventoryItem
from app.models.procurement import (
    PurchaseOrder,
    SupplierPayment,
    SupplierPaymentAllocation,
)
from app.schemas.procurement import (
    PurchaseOrderCreate,
    PurchaseOrderItemResponse,
    PurchaseOrderReceiveRequest,
    PurchaseOrderResponse,
    PurchaseOrderStatusUpdate,
    SupplierBulkPaymentCreate,
    SupplierPaymentCreate,
    SupplierPaymentVoid,
)
from app.services import procurement_service
from app.utils.excel import excel_response

router = APIRouter()

_INVENTORY = [Permission.INVENTORY_MANAGE, Permission.FINANCE_ENTRY]
# Procurement visibility mirrors inventory: inventory role manages, finance may view.
_VIEW = [Permission.INVENTORY_MANAGE, Permission.FINANCE_ENTRY, Permission.FINANCE_REPORTS]


def _line_payload(l) -> dict:
    return PurchaseOrderItemResponse(
        id=l.id, purchase_order_id=l.purchase_order_id, item_id=l.item_id,
        description=l.description, quantity=l.quantity, unit_cost=l.unit_cost,
        quantity_received=l.quantity_received or 0,
        line_total=(l.quantity * l.unit_cost),
    ).model_dump(mode="json")


def _payments_payload(payments: list[dict]) -> list[dict]:
    return [{
        "id": p["id"], "payment_number": p["payment_number"],
        "amount": str(p["amount"]), "payment_method": p["payment_method"],
        "payment_date": p["payment_date"].isoformat() if p["payment_date"] else None,
        "reference": p["reference"], "journal_entry_id": p["journal_entry_id"],
        "created_at": p["created_at"],
    } for p in payments]


def _serialize(db: Session, po: PurchaseOrder) -> dict:
    payload = PurchaseOrderResponse.model_validate(po).model_dump(mode="json")
    payload["items"] = [_line_payload(l) for l in procurement_service.po_lines(db, [po.id]).get(po.id, [])]
    receipts = procurement_service.receipts_for(db, [po.id]).get(po.id, [])
    payload["receipts"] = [{
        "id": r["id"], "gr_number": r["gr_number"], "received_by": r["received_by"],
        "notes": r["notes"], "status": r["status"], "created_at": r["created_at"],
        "journal_entry_number": r.get("journal_entry_number"),
        "journal_entry_approved": r.get("journal_entry_approved"),
        "received_by_name": r.get("received_by_name"),
        "lines": [{k: (str(v) if k in ("quantity", "unit_cost") else v) for k, v in l.items()} for l in r["lines"]],
    } for r in receipts]
    payload["payments"] = _payments_payload(
        procurement_service.payments_for(db, [po.id]).get(po.id, []))
    return payload


@router.post("/purchase-orders")
def create_po(data: PurchaseOrderCreate, db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context)):
    ctx.require_permission(*_INVENTORY)
    po = procurement_service.create_po(db, ctx.school_id, data, ctx.id)
    return _serialize(db, po)


@router.get("/purchase-orders")
def list_pos(
    status: str = Query(None),
    supplier_id: str = Query(None),
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
    include_deleted: bool = Depends(get_include_deleted),
):
    ctx.require_permission(*_VIEW)
    q = db.query(PurchaseOrder).filter(PurchaseOrder.school_id == ctx.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    if status:
        q = q.filter(PurchaseOrder.status == status)
    if supplier_id:
        q = q.filter(PurchaseOrder.supplier_id == supplier_id)
    q = q.order_by(PurchaseOrder.created_at.desc())
    total = q.count()
    paginated_q, _total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    pos = paginated_q.all()
    lines = procurement_service.po_lines(db, [p.id for p in pos])
    receipts = procurement_service.receipts_for(db, [p.id for p in pos])
    payments = procurement_service.payments_for(db, [p.id for p in pos])
    items = []
    for po in pos:
        payload = PurchaseOrderResponse.model_validate(po).model_dump(mode="json")
        payload["items"] = [_line_payload(l) for l in lines.get(po.id, [])]
        payload["receipts"] = [{
            "id": r["id"], "gr_number": r["gr_number"], "received_by": r["received_by"],
            "notes": r["notes"], "status": r["status"], "created_at": r["created_at"],
            "journal_entry_number": r.get("journal_entry_number"),
        "journal_entry_approved": r.get("journal_entry_approved"),
        "received_by_name": r.get("received_by_name"),
            "lines": [{k: (str(v) if k in ("quantity", "unit_cost") else v) for k, v in l.items()} for l in r["lines"]],
        } for r in receipts.get(po.id, [])]
        payload["payments"] = _payments_payload(payments.get(po.id, []))
        items.append(payload)
    return build_paginated_response(items=items, total=total, page=cur_page, page_size=cur_size, total_pages=total_pages)


@router.get("/purchase-orders/stats")
def purchase_order_stats(
    supplier_id: str = Query(None),
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Per-supplier procurement rollups (PO counts, outstanding, on-time rate).

    On-time = received POs whose received date did not slip past the expected
    date; POs without an expected date are excluded from the rate.
    """
    ctx.require_permission(*_VIEW)
    q = db.query(PurchaseOrder).filter(PurchaseOrder.school_id == ctx.school_id)
    if supplier_id:
        q = q.filter(PurchaseOrder.supplier_id == supplier_id)
    pos = q.all()
    by_supplier: dict[str, dict] = {}
    for po in pos:
        key = po.supplier_id or f"unlinked:{po.supplier}"
        s = by_supplier.setdefault(key, {
            "supplier_id": po.supplier_id, "supplier": po.supplier,
            "total_pos": 0, "open_pos": 0, "received_pos": 0, "cancelled_pos": 0,
            "outstanding_units": 0.0, "received_value": 0.0,
            "on_time_received": 0, "on_time_eligible": 0, "on_time_rate": None,
        })
        s["total_pos"] += 1
        if po.status in ("draft", "submitted", "approved", "partial"):
            s["open_pos"] += 1
        elif po.status == "received":
            s["received_pos"] += 1
        elif po.status == "cancelled":
            s["cancelled_pos"] += 1
        if po.status in ("received", "partial") and po.total_amount:
            s["received_value"] += float(po.total_amount)
        if po.status == "received":
            if po.expected_date and po.received_at:
                s["on_time_eligible"] += 1
                if po.received_at.date() <= po.expected_date:
                    s["on_time_received"] += 1
    # outstanding units come from the line table (one aggregate query)
    lines = procurement_service.po_lines(db, [p.id for p in pos])
    for po in pos:
        if po.status in ("draft", "submitted", "approved", "partial"):
            key = po.supplier_id or f"unlinked:{po.supplier}"
            by_supplier[key]["outstanding_units"] += sum(
                float(l.quantity) - float(l.quantity_received or 0)
                for l in lines.get(po.id, [])
            )
    for s in by_supplier.values():
        if s["on_time_eligible"]:
            s["on_time_rate"] = round(s["on_time_received"] / s["on_time_eligible"], 2)
    if supplier_id:
        return list(by_supplier.values())
    return list(by_supplier.values())


@router.get("/purchase-orders/reorder-suggestions")
def reorder_suggestions(
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Low-stock restock suggestions grouped by supplier (skips items already on an open PO)."""
    ctx.require_permission(*_VIEW)
    return procurement_service.reorder_suggestions(db, ctx.school_id)


@router.get("/purchase-orders/dashboard")
def purchase_order_dashboard(
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Procurement overview: open/received PO counts, on-order and received
    value, total outstanding, and the unpaid POs (most valuable first).
    """
    ctx.require_permission(*_VIEW)
    return procurement_service.procurement_dashboard(db, ctx.school_id)


@router.get("/purchase-orders/ap-aging")
def purchase_order_ap_aging(
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Accounts-payable aging: received value by supplier in 0-30/31-60/61-90/90+ buckets.

    Buckets age from the goods-receipt date; partial POs contribute only the
    value of the lines actually received. Finance-visible (mirrors _VIEW).
    """
    ctx.require_permission(*_VIEW)
    return procurement_service.ap_aging(db, ctx.school_id)


@router.get("/purchase-orders/{po_id}/payments")
def list_supplier_payments(
    po_id: str,
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Supplier payments recorded against one purchase order."""
    ctx.require_permission(*_VIEW)
    po = procurement_service.get_po(db, po_id, ctx.school_id)  # 404 on foreign/missing
    return procurement_service.payments_for(db, [po.id]).get(po.id, [])


@router.post("/suppliers/{supplier_id}/payments", status_code=201)
def pay_supplier(
    supplier_id: str, data: SupplierBulkPaymentCreate,
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Record one supplier payment settled across several of their POs.

    Each allocation names a PO of this supplier and the amount it settles; no
    allocation may exceed that PO's outstanding balance. Posts a single
    balanced Dr AP / Cr Cash journal entry for the payment total.
    """
    ctx.require_permission(*_INVENTORY)
    payment, amounts = procurement_service.pay_supplier(
        db, supplier_id, ctx.school_id, data, ctx.id)
    po_by_id = {
        po.id: po.po_number for po in (db.query(PurchaseOrder)
                                       .filter(PurchaseOrder.id.in_(list(amounts))).all())
    }
    return {
        "id": payment.id, "payment_number": payment.payment_number,
        "supplier_id": supplier_id, "amount": str(payment.amount),
        "payment_method": payment.payment_method,
        "payment_date": payment.payment_date.isoformat(),
        "reference": payment.reference,
        "journal_entry_id": payment.journal_entry_id,
        "allocations": [{
            "purchase_order_id": po_id, "po_number": po_by_id.get(po_id),
            "amount": str(amount),
        } for po_id, amount in amounts.items()],
        "created_at": payment.created_at,
    }


@router.post("/suppliers/{supplier_id}/payments/{payment_id}/void", status_code=200)
def void_supplier_payment(
    supplier_id: str, payment_id: str, data: SupplierPaymentVoid,
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Void a supplier payment: allocations stop counting, a balanced
    reversing entry (Dr Cash / Cr AP) is posted, and the void is audited.
    """
    ctx.require_permission(*_INVENTORY)
    payment = (db.query(SupplierPayment)
               .filter(SupplierPayment.id == payment_id,
                       SupplierPayment.school_id == ctx.school_id)
               .execution_options(include_deleted=True)
               .first())
    if not payment:
        raise NotFoundException("Supplier payment not found")
    allocations = (db.query(SupplierPaymentAllocation)
                   .filter(SupplierPaymentAllocation.supplier_payment_id == payment.id)
                   .all())
    po_rows = (db.query(PurchaseOrder)
               .filter(PurchaseOrder.id.in_(
                   [a.purchase_order_id for a in allocations])).all())
    # The payment must belong to the supplier in the path (unlinked POs,
    # which carry no supplier_id, are allowed for backward compatibility).
    if any(po.supplier_id and po.supplier_id != supplier_id for po in po_rows):
        raise NotFoundException("Supplier payment not found")
    po_by_id = {po.id: po.po_number for po in po_rows}
    payment, rev = procurement_service.void_supplier_payment(
        db, payment_id, ctx.school_id, data, ctx.id)
    return {
        "id": payment.id, "payment_number": payment.payment_number,
        "supplier_id": supplier_id, "amount": str(payment.amount),
        "voided_at": payment.deleted_at.isoformat() if payment.deleted_at else None,
        "reversal_journal_entry": {"id": rev.id, "entry_number": rev.entry_number},
        "unwound_allocations": [{
            "purchase_order_id": a.purchase_order_id,
            "po_number": po_by_id.get(a.purchase_order_id),
            "amount": str(a.amount),
        } for a in allocations],
    }


@router.get("/suppliers/{supplier_id}/statement")
def supplier_statement(
    supplier_id: str,
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Per-supplier statement: received POs, payments, running balance + aging.

    Supplier must belong to the caller's school (foreign id -> 404).
    """
    ctx.require_permission(*_VIEW)
    return procurement_service.supplier_statement(db, ctx.school_id, supplier_id)


@router.get("/suppliers/{supplier_id}/statement/export-excel")
def supplier_statement_excel(
    supplier_id: str,
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Excel export of a supplier statement (same data, workbook form).

    Sheet 1: ledger events. Sheet 2: summary + aging buckets.
    """
    from app.utils.excel import generate_excel

    ctx.require_permission(*_VIEW)
    stmt = procurement_service.supplier_statement(db, ctx.school_id, supplier_id)
    headers = ["Date", "Type", "Description", "Reference", "Amount"]
    rows = [[
        e["date"] or "",
        "Goods received" if e["type"] == "po" else "Payment",
        e["label"],
        e.get("reference") or "",
        f"{e['amount']:.2f}",
    ] for e in stmt["events"]]
    a = stmt["aging"]
    rows.append([])
    rows.append(["SUMMARY", "", "", "", ""])
    rows.append(["Total received", "", "", "", f"{stmt['total_received']:.2f}"])
    rows.append(["Total paid", "", "", "", f"{stmt['total_paid']:.2f}"])
    rows.append(["Outstanding", "", "", "", f"{stmt['outstanding']:.2f}"])
    rows.append(["Aging current (0-30d)", "", "", "", f"{a['current']:.2f}"])
    rows.append(["Aging 31-60d", "", "", "", f"{a['d31_60']:.2f}"])
    rows.append(["Aging 61-90d", "", "", "", f"{a['d61_90']:.2f}"])
    rows.append(["Aging 90+ days", "", "", "", f"{a['d90_plus']:.2f}"])
    safe_name = stmt["supplier"]["name"].replace(" ", "_")[:40] or "supplier"
    return excel_response(
        headers, rows, f"statement_{safe_name}_{stmt['as_of']}.xlsx")


@router.post("/purchase-orders/{po_id}/payments", status_code=201)
def pay_purchase_order(
    po_id: str, data: SupplierPaymentCreate,
    db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context),
):
    """Record a supplier payment settling part of this PO's payable.

    Posts a balanced Dr AP / Cr Cash journal entry; refuses to overpay the
    outstanding (received value minus prior payments).
    """
    ctx.require_permission(*_INVENTORY)
    payment = procurement_service.pay_purchase_order(db, po_id, ctx.school_id, data, ctx.id)
    return {
        "id": payment.id, "payment_number": payment.payment_number,
        "purchase_order_id": payment.purchase_order_id, "amount": str(payment.amount),
        "payment_method": payment.payment_method, "payment_date": payment.payment_date.isoformat(),
        "reference": payment.reference, "journal_entry_id": payment.journal_entry_id,
        "created_at": payment.created_at,
    }


@router.get("/purchase-orders/{po_id}")
def get_po(po_id: str, db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context)):
    ctx.require_permission(*_VIEW)
    po = procurement_service.get_po(db, po_id, ctx.school_id)
    return _serialize(db, po)


@router.patch("/purchase-orders/{po_id}/status")
def update_po_status(po_id: str, data: PurchaseOrderStatusUpdate, db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context)):
    ctx.require_permission(*_INVENTORY)
    po = procurement_service.update_po_status(db, po_id, data.status, ctx.school_id, ctx.id)
    return _serialize(db, po)


@router.post("/purchase-orders/{po_id}/receive")
def receive_po(po_id: str, data: PurchaseOrderReceiveRequest | None = None, db: Session = Depends(get_db), ctx: AuthContext = Depends(get_auth_context)):
    ctx.require_permission(*_INVENTORY)
    lines = [l.model_dump() for l in data.lines] if data and data.lines else None
    notes = data.notes if data else None
    po = procurement_service.receive_po(db, po_id, ctx.school_id, ctx.id, lines, notes=notes)
    return _serialize(db, po)
