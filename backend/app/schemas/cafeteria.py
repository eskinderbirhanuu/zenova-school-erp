from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ProductCreate(BaseModel):
    name: str = Field(max_length=255)
    price: Decimal; category: str | None = None; stock: int = 0


class ProductResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str; name: str; price: Decimal; category: str | None = None
    stock: int; school_id: str; created_at: datetime | None = None


class OrderItemCreate(BaseModel):
    product_id: str; quantity: int


class ProductUpdate(BaseModel):
    name: str | None = None
    price: Decimal | None = None
    category: str | None = None
    stock: int | None = None


class OrderStatusUpdate(BaseModel):
    status: str


class OrderCreate(BaseModel):
    customer_type: str = Field(max_length=20)
    customer_id: str | None = None
    items: list[OrderItemCreate]
    payment_method: str | None = None
    # Optional initial status (e.g. "pending" for kitchen flow); defaults to "completed"
    # for instant walk-in sales so legacy callers keep the old behaviour.
    status: str | None = Field(default=None, pattern="^(pending|completed)$")


class OrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str; customer_type: str; customer_id: str | None = None
    total: Decimal; status: str; payment_method: str | None = None
    school_id: str; created_by: str; created_at: datetime | None = None
