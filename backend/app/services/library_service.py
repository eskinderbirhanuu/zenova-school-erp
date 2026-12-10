from datetime import date, UTC, datetime

from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.exceptions import BadRequestException, NotFoundException
from app.models.library import Book, BookBorrowing, BookCategory
from app.models.library_fine import LibraryFine

# Fine policy: Br 2.00 per day overdue (kept in one place for admin configurability).
FINE_PER_DAY = 2.00


def create_category(db: Session, school_id: str, data, user_id: str):
    c = BookCategory(name=data.name, school_id=school_id)
    db.add(c)
    db.flush()
    log_audit(db, user_id, "BOOK_CATEGORY_CREATED", "book_category", c.id, f"Category '{data.name}'", school_id=school_id)
    db.commit()
    db.refresh(c)
    return c


def get_categories(db: Session, school_id: str, include_deleted: bool = False):
    q = db.query(BookCategory).filter(BookCategory.school_id == school_id)
    if include_deleted:
        q = q.execution_options(include_deleted=True)
    return q.all()


def create_book(db: Session, school_id: str, data, user_id: str):
    b = Book(isbn=data.isbn, title=data.title, author=data.author, publisher=data.publisher,
             year=data.year, category_id=data.category_id, total_quantity=data.total_quantity,
             available_quantity=data.total_quantity, shelf_location=data.shelf_location, school_id=school_id)
    db.add(b)
    db.flush()
    log_audit(db, user_id, "BOOK_CREATED", "book", b.id, f"Book '{data.title}'", school_id=school_id)
    db.commit()
    db.refresh(b)
    return b


def update_book(db: Session, book_id: str, data, user_id: str, school_id: str = None):
    q = db.query(Book).filter(Book.id == book_id)
    if school_id:
        q = q.filter(Book.school_id == school_id)
    b = q.first()
    if not b: raise NotFoundException("Book not found")
    if data.title is not None: b.title = data.title
    if data.author is not None: b.author = data.author
    if data.total_quantity is not None: b.total_quantity = data.total_quantity
    if data.shelf_location is not None: b.shelf_location = data.shelf_location
    log_audit(db, user_id, "BOOK_UPDATED", "book", book_id, f"Book '{b.title}'", school_id=school_id)
    db.commit()
    db.refresh(b)
    return b


def get_books(db: Session, school_id: str, category_id: str = None, search: str = None):
    q = db.query(Book).filter(Book.school_id == school_id)
    if category_id: q = q.filter(Book.category_id == category_id)
    if search: q = q.filter(Book.title.ilike(f"%{search}%") | Book.author.ilike(f"%{search}%"))
    return q.order_by(Book.title).all()


def borrow_book(db: Session, school_id: str, data, user_id: str):
    book = db.query(Book).filter(Book.id == data.book_id, Book.school_id == school_id).first()
    if not book: raise NotFoundException("Book not found")
    if book.available_quantity < 1: raise BadRequestException("No copies available")
    # Duplicate-loan guard: the same borrower cannot hold two copies at once.
    duplicate = db.query(BookBorrowing).filter(
        BookBorrowing.book_id == data.book_id,
        BookBorrowing.borrower_type == data.borrower_type,
        BookBorrowing.borrower_id == data.borrower_id,
        BookBorrowing.status == "borrowed",
        BookBorrowing.school_id == school_id,
        BookBorrowing.deleted_at.is_(None),
    ).first()
    if duplicate:
        raise BadRequestException("This borrower already has an active loan for this book")
    br = BookBorrowing(book_id=data.book_id, borrower_type=data.borrower_type,
                       borrower_id=data.borrower_id, borrow_date=date.today(),
                       due_date=data.due_date, status="borrowed", school_id=school_id, created_by=user_id)
    book.available_quantity -= 1
    db.add(br)
    db.flush()
    log_audit(db, user_id, "BOOK_BORROWED", "book_borrowing", br.id, f"Book '{book.title}' borrowed", school_id=school_id)
    db.commit()
    db.refresh(br)
    return br


def return_book(db: Session, borrowing_id: str, user_id: str, school_id: str = None):
    q = db.query(BookBorrowing).filter(BookBorrowing.id == borrowing_id)
    if school_id:
        q = q.filter(BookBorrowing.school_id == school_id)
    br = q.first()
    if not br: raise NotFoundException("Borrowing record not found")
    if br.status == "returned": raise BadRequestException("Already returned")
    br.return_date = date.today()
    br.status = "returned"
    q_book = db.query(Book).filter(Book.id == br.book_id)
    if school_id:
        q_book = q_book.filter(Book.school_id == school_id)
    book = q_book.first()
    if book: book.available_quantity += 1
    # Overdue returns automatically accrue a fine (Br 2.00/day, from the policy constant).
    days_overdue = (br.return_date - br.due_date).days if br.due_date and br.return_date else 0
    fine = None
    if days_overdue > 0:
        fine = LibraryFine(
            school_id=school_id or br.school_id,
            borrowing_id=br.id,
            member_name=_member_display_name(db, br),
            book_title=book.title if book else None,
            days_overdue=days_overdue,
            amount=round(days_overdue * FINE_PER_DAY, 2),
            status="unpaid",
        )
        db.add(fine)
        db.flush()
    log_audit(db, user_id, "BOOK_RETURNED", "book_borrowing", borrowing_id,
              f"Book returned" + (f" — overdue {days_overdue}d, fine {fine.amount}" if fine else ""),
              school_id=school_id)
    db.commit()
    return br


def _member_display_name(db: Session, br: BookBorrowing) -> str | None:
    """Resolve a borrower's display name for the fine record."""
    from app.models.student import Student
    from app.models.teacher_profile import TeacherProfile
    from app.models.staff_profile import StaffProfile
    from app.models.user import User
    if br.borrower_type == "student":
        s = db.query(Student).filter(Student.id == br.borrower_id).first()
        if s:
            return " ".join(filter(None, [s.first_name, s.middle_name, s.last_name]))
    if br.borrower_type == "teacher":
        t = db.query(TeacherProfile).filter(TeacherProfile.id == br.borrower_id).first()
        if t:
            u = db.query(User).filter(User.id == t.user_id).first()
            return u.full_name if u else None
    if br.borrower_type in ("staff", "employee"):
        st = db.query(StaffProfile).filter(StaffProfile.id == br.borrower_id).first()
        if st:
            u = db.query(User).filter(User.id == st.user_id).first()
            return u.full_name if u else None
    return None


def get_borrowings(db: Session, school_id: str, status: str = None):
    q = db.query(BookBorrowing).filter(BookBorrowing.school_id == school_id)
    if status: q = q.filter(BookBorrowing.status == status)
    return q.order_by(BookBorrowing.created_at.desc()).all()
