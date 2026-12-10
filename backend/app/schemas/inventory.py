from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class InventoryCategoryCreate(BaseModel):
    name: str = Field(max_length=255)
    description: str | None = None


class InventoryCategoryUpdate(BaseModel):
    name: str | None = None
    description: str | None = None


class InventoryCategoryResponse(BaseModel):
    id: str
    name: str
    description: str | None = None
    school_id: str
    created_at: datetime | None = None


class InventoryItemCreate(BaseModel):
    sku: str = Field(max_length=100)
    name: str = Field(max_length=255)
    description: str | None = None
    category_id: str | None = None
    unit: str | None = None
    quantity: Decimal = Decimal("0.00")
    min_quantity: Decimal = Decimal("0.00")
    unit_price: Decimal = Decimal("0.00")


class InventoryItemUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    category_id: str | None = None
    unit: str | None = None
    min_quantity: Decimal | None = None
    unit_price: Decimal | None = None


class InventoryItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    sku: str
    name: str
    description: str | None = None
    category_id: str | None = None
    unit: str | None = None
    quantity: Decimal
    min_quantity: Decimal
    unit_price: Decimal
    school_id: str
    created_at: datetime | None = None


class StockMovementCreate(BaseModel):
    item_id: str
    movement_type: str = Field(max_length=20)
    quantity: Decimal
    reference: str | None = None
    notes: str | None = None


class StockMovementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    item_id: str
    movement_type: str
    quantity: Decimal
    reference: str | None = None
    notes: str | None = None
    school_id: str
    created_by: str
    created_at: datetime | None = None


class SupplierCreate(BaseModel):
    name: str = Field(max_length=255)
    contact_person: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None


class SupplierUpdate(BaseModel):
    name: str | None = None
    contact_person: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None


class SupplierResponse(BaseModel):
    id: str
    name: str
    contact_person: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    school_id: str
    created_at: datetime | None = None
