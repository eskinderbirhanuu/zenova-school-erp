from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_db
from app.core.exceptions import BadRequestException
from app.core.pagination import build_paginated_response, paginate
from app.core.permissions import Permission, require_permission
from fastapi import Response
from app.core.feature_flags import require_feature

from app.models.cafeteria import CafeteriaOrder, CafeteriaOrderItem, CafeteriaProduct
from app.schemas.cafeteria import (
    OrderCreate,
    OrderResponse,
    OrderStatusUpdate,
    ProductCreate,
    ProductResponse,
    ProductUpdate,
)
from app.services import cafeteria_service

router = APIRouter(dependencies=[Depends(require_feature('cafeteria'))],)
CAFETERIA = [require_permission(Permission.CAFETERIA_POS)]
VIEW_CAFE = [require_permission(Permission.CAFETERIA_POS)]


@router.post("/cafeteria/products", response_model=ProductResponse, dependencies=CAFETERIA)
def create_product(data: ProductCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return cafeteria_service.create_product(db, current_user.school_id, data, current_user.id)


@router.get("/cafeteria/products", dependencies=VIEW_CAFE)
def list_products(
    response: Response,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user=Depends(get_current_user),
):
    q = db.query(CafeteriaProduct).filter(CafeteriaProduct.school_id == current_user.school_id).order_by(CafeteriaProduct.created_at.desc())
    total = q.count()
    paginated_q, _total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    items = paginated_q.all()
    response.headers["X-Total-Count"] = str(total)
    return build_paginated_response(
        items=[ProductResponse.model_validate(p) for p in items],
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.post("/cafeteria/orders", response_model=OrderResponse, dependencies=CAFETERIA)
def create_order(data: OrderCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return cafeteria_service.create_order(db, current_user.school_id, data, current_user.id)


@router.get("/cafeteria/orders", dependencies=VIEW_CAFE)
def list_orders(
    response: Response,
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db), current_user=Depends(get_current_user),
):
    """Paginated orders, enriched with resolved item names/quantities.

    Adds X-Total-Count so dashboards can show real totals without a second
    request, and a `recent` window (last 5 orders, newest first) for feeds.
    """
    q = db.query(CafeteriaOrder).filter(CafeteriaOrder.school_id == current_user.school_id).order_by(CafeteriaOrder.created_at.desc())
    total = q.count()
    paginated_q, _total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    items = paginated_q.all()
    order_ids = [o.id for o in items]
    item_rows = []
    if order_ids:
        item_rows = (
            db.query(CafeteriaOrderItem, CafeteriaProduct.name)
            .join(CafeteriaProduct, CafeteriaProduct.id == CafeteriaOrderItem.product_id)
            .filter(CafeteriaOrderItem.order_id.in_(order_ids))
            .all()
        )
    items_by_order: dict[str, list[dict]] = {}
    for it, product_name in item_rows:
        items_by_order.setdefault(it.order_id, []).append(
            {"product_id": it.product_id, "name": product_name, "quantity": it.quantity, "unit_price": it.unit_price}
        )

    def _serialize(o: CafeteriaOrder) -> dict:
        payload = OrderResponse.model_validate(o).model_dump(mode="json")
        payload["items"] = items_by_order.get(o.id, [])
        return payload

    serialized = [_serialize(o) for o in items]
    response.headers["X-Total-Count"] = str(total)
    envelope = build_paginated_response(
        items=serialized,
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )
    result = envelope.model_dump(mode="json") if hasattr(envelope, "model_dump") else dict(envelope)
    result["recent"] = serialized[:5]
    return result


@router.patch("/cafeteria/products/{product_id}", response_model=ProductResponse, dependencies=CAFETERIA)
def update_product(product_id: str, data: ProductUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return cafeteria_service.update_product(db, product_id, current_user.school_id, data, current_user.id, include_deleted=True)


@router.delete("/cafeteria/products/{product_id}", dependencies=CAFETERIA)
def delete_product(product_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return cafeteria_service.delete_product(db, product_id, current_user.school_id, current_user.id, include_deleted=True)


@router.patch("/cafeteria/orders/{order_id}/status", response_model=OrderResponse, dependencies=CAFETERIA)
def update_order_status(order_id: str, data: OrderStatusUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    if data.status == "cancelled":
        raise BadRequestException(
            "Cancelling is not supported. Set the order to 'delivered' when fulfilled "
            "or contact an administrator for refunds."
        )
    return cafeteria_service.update_order_status(db, order_id, current_user.school_id, data.status, current_user.id)
