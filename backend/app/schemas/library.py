from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class BookCategoryCreate(BaseModel):
    name: str = Field(max_length=255)


class BookCategoryResponse(BaseModel):
    id: str; name: str; school_id: str; created_at: datetime | None = None


class BookCreate(BaseModel):
    isbn: str | None = None
    title: str = Field(max_length=500)
    author: str | None = None
    publisher: str | None = None
    year: int | None = None
    category_id: str | None = None
    total_quantity: int = 1
    shelf_location: str | None = None


class BookUpdate(BaseModel):
    title: str | None = None; author: str | None = None
    total_quantity: int | None = None; shelf_location: str | None = None


class BookResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str; isbn: str | None = None; title: str; author: str | None = None
    publisher: str | None = None; year: int | None = None; category_id: str | None = None
    total_quantity: int; available_quantity: int; shelf_location: str | None = None
    school_id: str; created_at: datetime | None = None


class BorrowingCreate(BaseModel):
    book_id: str; borrower_type: str = Field(max_length=20)
    borrower_id: str; due_date: date


class BorrowingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str; book_id: str; borrower_type: str; borrower_id: str
    borrow_date: date; due_date: date; return_date: date | None = None
    status: str; fine_amount: Decimal; school_id: str; created_by: str; created_at: datetime | None = None
    # §10.33 enrichment (optional so plain ORM rows still validate)
    book_title: str | None = None
    borrower_name: str | None = None
