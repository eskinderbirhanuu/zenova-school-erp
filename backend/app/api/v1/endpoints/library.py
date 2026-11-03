from fastapi import APIRouter, Depends, Query
from app.core.feature_flags import require_feature
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user, get_db, get_include_deleted
from app.core.pagination import build_paginated_response, paginate
from app.core.permissions import Permission, require_permission
from app.models.library import Book, BookBorrowing
from app.models.library_fine import LibraryFine
from app.models.library_member import LibraryMember
from app.schemas.library import (
    BookCategoryCreate,
    BookCategoryResponse,
    BookCreate,
    BookResponse,
    BookUpdate,
    BorrowingCreate,
    BorrowingResponse,
)
from app.services import library_service

router = APIRouter(dependencies=[Depends(require_feature('library'))],)
LIBRARY = [require_permission(Permission.LIBRARY_MANAGE)]
VIEW_LIBRARY = [require_permission(Permission.LIBRARY_MANAGE)]


@router.post("/library/categories", response_model=BookCategoryResponse, dependencies=LIBRARY)
def create_category(data: BookCategoryCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return library_service.create_category(db, current_user.school_id, data, current_user.id)


@router.get("/library/categories", response_model=list[BookCategoryResponse], dependencies=VIEW_LIBRARY)
def list_categories(db: Session = Depends(get_db), current_user=Depends(get_current_user), include_deleted: bool = Depends(get_include_deleted)):
    return library_service.get_categories(db, current_user.school_id, include_deleted=include_deleted)


@router.post("/library/books", response_model=BookResponse, dependencies=LIBRARY)
def create_book(data: BookCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return library_service.create_book(db, current_user.school_id, data, current_user.id)


@router.patch("/library/books/{book_id}", response_model=BookResponse, dependencies=LIBRARY)
def update_book(book_id: str, data: BookUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return library_service.update_book(db, book_id, data, current_user.id, current_user.school_id)


@router.get("/library/books", dependencies=VIEW_LIBRARY)
def list_books(
    category_id: str = Query(None), search: str = Query(None),
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    # §10.33: the frontend pages request ?limit=N; accept it as a page_size alias
    # so lists are not silently capped at the default 50 rows.
    limit: int = Query(None, ge=1, le=1000),
    db: Session = Depends(get_db), current_user=Depends(get_current_user),
):
    if limit:
        page_size = limit
    q = db.query(Book).filter(Book.school_id == current_user.school_id)
    if category_id:
        q = q.filter(Book.category_id == category_id)
    if search:
        q = q.filter(Book.title.ilike(f"%{search}%") | Book.author.ilike(f"%{search}%"))
    q = q.order_by(Book.title)
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    items = paginated_q.all()
    return build_paginated_response(
        items=[BookResponse.model_validate(b) for b in items],
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.post("/library/borrowings", response_model=BorrowingResponse, dependencies=LIBRARY)
def borrow_book(data: BorrowingCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return library_service.borrow_book(db, current_user.school_id, data, current_user.id)


@router.post("/library/borrowings/{borrowing_id}/return", dependencies=LIBRARY)
def return_book(borrowing_id: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    library_service.return_book(db, borrowing_id, current_user.id, current_user.school_id)
    return {"message": "Book returned"}


@router.get("/library/borrowings", dependencies=VIEW_LIBRARY)
def list_borrowings(
    status: str = Query(None),
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    limit: int = Query(None, ge=1, le=1000),  # §10.33: frontend alias for page_size
    db: Session = Depends(get_db), current_user=Depends(get_current_user),
):
    if limit:
        page_size = limit
    q = db.query(BookBorrowing).filter(BookBorrowing.school_id == current_user.school_id)
    if status:
        q = q.filter(BookBorrowing.status == status)
    q = q.order_by(BookBorrowing.created_at.desc())
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    # §10.33: enrich rows with book + borrower display names so the UI can show
    # real labels instead of raw UUIDs (same pattern as §10.31 exam results).
    items = [BorrowingResponse.model_validate(b).model_copy(update=_enrich_borrowing(db, b)) for b in paginated_q.all()]
    return build_paginated_response(
        items=items,
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


def _enrich_borrowing(db: Session, b: BookBorrowing) -> dict:
    """Resolve book title + borrower display name for one borrowing row."""
    book = db.query(Book).filter(Book.id == b.book_id).first()
    return {
        "book_title": book.title if book else None,
        "borrower_name": _borrower_display_name(db, b.borrower_type, b.borrower_id),
    }


def _borrower_display_name(db: Session, borrower_type: str, borrower_id: str) -> str | None:
    from app.models.student import Student
    from app.models.teacher_profile import TeacherProfile
    from app.models.staff_profile import StaffProfile
    from app.models.user import User
    if borrower_type == "student":
        s = db.query(Student).filter(Student.id == borrower_id).first()
        if s:
            return " ".join(filter(None, [s.first_name, s.middle_name, s.last_name])) or None
    if borrower_type in ("teacher", "staff", "employee"):
        profile_model = TeacherProfile if borrower_type == "teacher" else StaffProfile
        p = db.query(profile_model).filter(profile_model.id == borrower_id).first()
        if p:
            u = db.query(User).filter(User.id == p.user_id).first()
            return u.full_name if u else None
    return None


@router.get("/library/members", dependencies=VIEW_LIBRARY)
def list_members(
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    limit: int = Query(None, ge=1, le=1000),  # §10.33: frontend alias for page_size
    db: Session = Depends(get_db), current_user=Depends(get_current_user), include_deleted: bool = Depends(get_include_deleted),
):
    if limit:
        page_size = limit
    q = db.query(LibraryMember).filter(LibraryMember.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    q = q.order_by(LibraryMember.created_at.desc())
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    # §10.33: build dicts explicitly — LibraryMember has no phone column, and
    # model_validate over ORM rows surfaced that as a 500 once rows existed.
    items = [
        {
            "id": str(m.id),
            "name": m.name,
            "email": m.email,
            "member_since": m.member_since.isoformat() if m.member_since else None,
            "books_borrowed": m.books_borrowed or 0,
            "status": m.status,
            "created_at": m.created_at.isoformat() if m.created_at else None,
        }
        for m in paginated_q.all()
    ]
    return build_paginated_response(
        items=items,
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )


@router.get("/library/fines", dependencies=VIEW_LIBRARY)
def list_fines(
    page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=200),
    limit: int = Query(None, ge=1, le=1000),  # §10.33: frontend alias for page_size
    db: Session = Depends(get_db), current_user=Depends(get_current_user), include_deleted: bool = Depends(get_include_deleted),
):
    if limit:
        page_size = limit
    q = db.query(LibraryFine).filter(LibraryFine.school_id == current_user.school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    q = q.order_by(LibraryFine.created_at.desc())
    paginated_q, total, cur_page, cur_size, total_pages = paginate(q, page, page_size)
    items = paginated_q.all()
    return build_paginated_response(
        items=[{
            "id": str(f.id),
            "member_name": f.member_name,
            "book_title": f.book_title,
            "days_overdue": f.days_overdue,
            "amount": str(f.amount),
            "status": f.status,
            "created_at": f.created_at.isoformat() if f.created_at else None,
        } for f in items],
        total=total, page=cur_page, page_size=cur_size, total_pages=total_pages,
    )
