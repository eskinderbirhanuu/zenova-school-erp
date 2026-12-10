"""Seed a local demo school + one user per role into a FRESH database.

Run with the backend venv:  python scripts/seed_local_demo.py

Idempotent-ish: skips parts that already exist. Never deletes anything.
Creates:
  - School "ZENOVA Demo Academy" (code ETA-DEMO, setup complete, licensed)
  - Role rows for all ZENOVA roles (shared/global)
  - 1 active user per role, all with password DryrunTest123!
  - 24 students, 8 teachers, fee types/structures for Finance pages
"""
import itertools
import sys
import uuid
from pathlib import Path
from datetime import UTC, date, datetime, time, timedelta

# Allow running directly:  python scripts/seed_local_demo.py  (from backend/)
# without setting PYTHONPATH=.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.security import get_password_hash
from app.database import SessionLocal
import random

from app.models.academic_year import AcademicYear, Semester
from app.models.license import License, LicenseStatus, LicenseType
from app.models.role import Role
from app.models.school import School
from app.models.student import Student
from app.models.user import User
from app.models.cafeteria import CafeteriaOrder, CafeteriaOrderItem, CafeteriaProduct
from app.models.wallet import Wallet
from app.models.inventory import InventoryCategory, InventoryItem, StockMovement, Supplier
from app.models.inventory_asset import InventoryAsset
from app.models.library import Book, BookBorrowing, BookCategory
from app.models.library_fine import LibraryFine

DEMO_PASSWORD = "DryrunTest123!"

# email local-part -> role name
ROLE_USERS = [
    ("roleadmin", "ADMIN"),
    ("roledirector", "DIRECTOR"),
    ("rolefinance", "FINANCE"),
    ("roleregistrar", "REGISTRAR"),
    ("roleteacher", "TEACHER"),
    ("roleparent", "PARENT"),
    ("rolestudent", "STUDENT"),
    ("rolelibrary", "LIBRARY"),
    ("rolehr", "HR"),
    ("rolecafeteria", "CAFETERIA"),
    ("roleinventory", "INVENTORY"),
    ("roleauditor", "AUDITOR"),
    # extra mission accounts (DEVELOPMENT DEMO only)
    ("financetest", "FINANCE"),
    ("iga", "ADMIN"),
]

FIRST_NAMES = ["Abebe", "Tigist", "Dawit", "Meron", "Biruk", "Sara", "Henok", "Betelhem",
               "Ephrem", "Hanna", "Yonatan", "Selam", "Nahom", "Ruth", "Elias", "Tsion",
               "Mikiyas", "Mekdes", "Samuel", "Birtukan", "Yared", "Frehiwot", "Natnael", "Mahlet"]
LAST_NAMES = ["Kebede", "Hailu", "Lemma", "Tesfaye", "Alemu", "Wondimu", "Mekonnen", "Assefa",
              "Girma", "Desta", "Tadesse", "Berhanu", "Solomon", "Tekle", "Moges", "Ayele",
              "Fikru", "Wubshet", "Eshete", "Getachew", "Mulugeta", "Belay", "Temesgen", "Zewdu"]
GENDERS = ["M", "F"]


def main():
    db = SessionLocal()
    try:
        # ── School ────────────────────────────────────────────────
        school = db.query(School).filter(School.code == "ETA-DEMO").first()
        if not school:
            school = School(
                id=str(uuid.uuid4()),
                name="ZENOVA Demo Academy",
                code="ETA-DEMO",
                is_active=True,
                is_setup_complete=True,
            )
            db.add(school)
            db.flush()
        school_id = school.id

        # ── License (MAIN, active, 1 year) ───────────────────────
        lic = db.query(License).filter(License.school_id == school_id, License.status == LicenseStatus.ACTIVE).first()
        if not lic:
            lic = License(
                id=str(uuid.uuid4()),
                key="ZNV-DEMO-ACAD-0001-0001",
                license_type=LicenseType.MAIN,
                status=LicenseStatus.ACTIVE,
                school_id=school_id,
                valid_from=datetime.now(UTC),
                valid_until=datetime.now(UTC) + timedelta(days=365),
            )
            db.add(lic)
            db.flush()
        school.main_license_key = lic.key

        # ── Roles ─────────────────────────────────────────────────
        roles = {}
        all_role_names = sorted({r for _, r in ROLE_USERS} | {
            "SUPER_ADMIN", "ADMIN", "DIRECTOR", "TEACHER", "STAFF", "PARENT", "STUDENT",
            "FINANCE", "HR", "INVENTORY", "LIBRARY", "CAFETERIA", "AUDITOR", "REGISTRAR"})
        for rn in all_role_names:
            role = db.query(Role).filter(Role.name == rn).first()
            if not role:
                role = Role(id=str(uuid.uuid4()), name=rn)
                db.add(role)
                db.flush()
            roles[rn] = role

        # ── Academic year + grade + section ──────────────────────
        ay = db.query(AcademicYear).filter(AcademicYear.school_id == school_id, AcademicYear.is_current == True).first()
        if not ay:
            ay = AcademicYear(
                id=str(uuid.uuid4()), name="2025/26",
                start_date=date(2025, 9, 1), end_date=date(2026, 7, 31),
                is_current=True, school_id=school_id,
            )
            db.add(ay)
            db.flush()

        from app.models.class_ import ClassGrade
        from app.models.section import Section
        grade = db.query(ClassGrade).filter(ClassGrade.school_id == school_id, ClassGrade.name == "Grade 5").first()
        if not grade:
            grade = ClassGrade(id=str(uuid.uuid4()), name="Grade 5", code="GRD05", school_id=school_id)
            db.add(grade)
            db.flush()
        section = db.query(Section).filter(Section.school_id == school_id, Section.name == "Grade 5 A").first()
        if not section:
            section = Section(id=str(uuid.uuid4()), name="Grade 5 A", class_id=grade.id,
                              capacity=40, school_id=school_id)
            db.add(section)
            db.flush()

        # ── Demo users (one per role) ─────────────────────────────
        pw_hash = get_password_hash(DEMO_PASSWORD)
        print(f"Password hash ({DEMO_PASSWORD}): {pw_hash[:20]}...")
        users = {}
        for local, rn in ROLE_USERS:
            email = f"{local}@zenova.app"
            user = db.query(User).filter(User.email == email).first()
            if user:
                user.hashed_password = pw_hash
                user.is_active = True
                user.role_id = roles[rn].id
                user.school_id = school_id
                user.mfa_enabled = False
                user.mfa_secret = None
                user.must_change_password = False
                db.flush()
                print(f"  reset existing: {email} -> {rn}")
            else:
                user = User(
                    id=str(uuid.uuid4()),
                    email=email,
                    employee_id=f"DEMO-{local.upper()[:12]}",
                    hashed_password=pw_hash,
                    full_name=f"Demo {rn.title()}",
                    phone="+251900000000",
                    role_id=roles[rn].id,
                    school_id=school_id,
                    is_active=True,
                    mfa_enabled=False,
                    must_change_password=False,
                )
                db.add(user)
                db.flush()
                print(f"  created: {email} -> {rn}")
            users[rn.lower()] = user

        # ── Students (linked profiles, no user accounts) ──────────
        # NOTE: genders cycled so zip() never truncates the roster
        # (GENDERS*3 had only 6 entries -> only 6 students were created).
        # student_id is GLOBALLY unique (ix_students_student_id), so the
        # idempotency check must look across ALL schools, not just ours.
        existing_ids = {s.student_id for s in db.query(Student).all()}
        created = 0
        for i, (fn, ln, g) in enumerate(zip(FIRST_NAMES, LAST_NAMES, itertools.cycle(GENDERS))):
            # "DSTU" prefix: STU#### ids are usually taken by other schools
            # (student_id is globally unique), so demo students can't collide.
            sid = f"DSTU{i + 1:04d}"
            if sid in existing_ids:
                continue
            db.add(Student(
                id=str(uuid.uuid4()), student_id=sid,
                first_name=fn, last_name=ln, gender=g,
                date_of_birth=date(2013, (i % 12) + 1, (i % 28) + 1),
                grade_id=grade.id, section_id=section.id,
                academic_year_id=ay.id, admission_date=date(2025, 9, 1),
                status="active", school_id=school_id,
            ))
            created += 1
        db.flush()
        total = db.query(Student).filter(Student.school_id == school_id).count()
        if created:
            print(f"  created {created} students in {section.name} (total {total})")
        else:
            print(f"  students exist ({total}), skipping")

        # ── Fee types/structures (Finance pages need them) ────────
        from app.models.fee import FeeType
        if db.query(FeeType).filter(FeeType.school_id == school_id).count() == 0:
            tuition = FeeType(id=str(uuid.uuid4()), name="Tuition Fee", frequency="annual", school_id=school_id)
            reg = FeeType(id=str(uuid.uuid4()), name="Registration Fee", frequency="one-time", school_id=school_id)
            db.add_all([tuition, reg])
            db.flush()
            from app.models.fee import FeeStructure
            db.add(FeeStructure(id=str(uuid.uuid4()), fee_type_id=tuition.id, class_id=grade.id,
                                amount=12000.00, school_id=school_id))
            db.add(FeeStructure(id=str(uuid.uuid4()), fee_type_id=reg.id, class_id=grade.id,
                                amount=500.00, school_id=school_id))
            db.flush()
            print("  created fee types + structures")

        # ── Linked parent profile (parent portal needs Parent.user_id) ──
        from app.models.parent import Parent
        from app.models.parent_student_link import ParentStudentLink
        parent_user = users.get("parent")
        if parent_user:
            # parent_id is GLOBALLY unique too
            parent = db.query(Parent).filter(Parent.parent_id == "DEMO-PAR-001").first()
            if parent:
                parent.user_id = parent_user.id
                db.flush()
            if not parent:
                parent = Parent(
                    id=str(uuid.uuid4()), parent_id="DEMO-PAR-001",
                    full_name="Demo Parent", relationship="Father",
                    phone_1="+251911000001", school_id=school_id,
                    user_id=parent_user.id,
                )
                db.add(parent)
                db.flush()
                print("  created linked parent profile")
            # link the parent to the first two demo students
            first_students = (db.query(Student)
                              .filter(Student.school_id == school_id)
                              .order_by(Student.student_id)
                              .limit(2).all())
            for s in first_students:
                link = db.query(ParentStudentLink).filter(
                    ParentStudentLink.parent_id == parent.id,
                    ParentStudentLink.student_id == s.id).first()
                if not link:
                    db.add(ParentStudentLink(
                        parent_id=parent.id, student_id=s.id,
                        school_id=school_id, relationship="Father",
                        is_primary=True))
                    print(f"  linked parent -> {s.student_id}")

        # ── Linked student profile (student portal needs Student.user_id) ──
        student_user = users.get("student")
        if student_user:
            linked = (db.query(Student)
                      .filter(Student.user_id == student_user.id)
                      .first())
            if not linked:
                s = (db.query(Student)
                     .filter(Student.school_id == school_id, Student.user_id.is_(None))
                     .order_by(Student.student_id)
                     .first())
                if s:
                    s.user_id = student_user.id
                    print(f"  linked student user -> {s.student_id}")

        # ── Invoices (one per student, varies paid status) ─────────
        from app.models.fee import FeeStructure
        from app.models.invoice import Invoice, InvoiceLine
        fee_structs = db.query(FeeStructure).filter(FeeStructure.school_id == school_id).all()
        from app.models.fee import FeeType as _FT
        fee_type_names = {ft.id: ft.name for ft in db.query(_FT).filter(_FT.school_id == school_id).all()}
        if fee_structs and db.query(Invoice).filter(Invoice.school_id == school_id).count() == 0:
            students_all = (db.query(Student)
                            .filter(Student.school_id == school_id)
                            .order_by(Student.student_id).all())
            finance_user = users.get("finance")
            for idx, s in enumerate(students_all):
                fs = fee_structs[idx % len(fee_structs)]
                amount = float(fs.amount)
                # mix of unpaid / partial / paid
                if idx % 3 == 0:
                    paid, st = 0.00, "sent"
                elif idx % 3 == 1:
                    paid, st = round(amount * 0.5, 2), "partial"
                else:
                    paid, st = amount, "paid"
                inv = Invoice(
                    id=str(uuid.uuid4()),
                    invoice_number=f"INV-2025-{idx + 1:05d}",
                    student_id=s.id, academic_year_id=ay.id,
                    issue_date=date(2025, 9, 5), due_date=date(2025, 10, 5),
                    total_amount=amount, paid_amount=paid, status=st,
                    currency_code="ETB", school_id=school_id,
                    created_by=finance_user.id if finance_user else None,
                )
                db.add(inv)
                db.flush()
                db.add(InvoiceLine(
                    id=str(uuid.uuid4()), invoice_id=inv.id,
                    school_id=school_id, description=fee_type_names.get(fs.fee_type_id, "Fee"),
                    amount=amount))
            db.flush()
            print(f"  created {len(students_all)} invoices")

        # ── Attendance for the last 10 school days ─────────────────
        from app.models.attendance import Attendance
        import random
        rng = random.Random(42)  # deterministic
        if db.query(Attendance).filter(Attendance.school_id == school_id).count() == 0:
            students_all = (db.query(Student)
                            .filter(Student.school_id == school_id)
                            .order_by(Student.student_id).all())
            teacher_user = users.get("teacher")
            today = date.today()
            added = 0
            d = 0
            days_done = 0
            while days_done < 10 and d < 20:  # skip weekends
                day = today - timedelta(days=d)
                if day.weekday() < 5:
                    for s in students_all:
                        roll = rng.random()
                        status = "present" if roll > 0.12 else ("late" if roll > 0.06 else "absent")
                        db.add(Attendance(
                            student_id=s.id, date=day, status=status,
                            check_in=time(8, rng.randint(0, 30)) if status != "absent" else None,
                            school_id=school_id,
                            marked_by=teacher_user.id if teacher_user else None,
                        ))
                        added += 1
                    days_done += 1
                d += 1
            db.flush()
            print(f"  created {added} attendance records (10 school days)")

        # ── Teacher profile link + weekly timetable (§10.32) ──────────
        # roleteacher@ needs a TeacherProfile row and timetable entries, or
        # the teacher portal's own-schedule widgets have no real data to show.
        from app.models.teacher_profile import TeacherProfile
        from app.models.timetable import TimetableEntry
        from app.models.subject import Subject
        teacher_user = users.get("teacher")
        section_demo = (
            db.query(Section).filter(Section.school_id == school_id).first()
        )
        subjects_demo = (
            db.query(Subject).filter(Subject.school_id == school_id).all()
        )
        if teacher_user and not (
            db.query(TeacherProfile)
            .filter(TeacherProfile.user_id == teacher_user.id).count()
        ):
            tp = TeacherProfile(
                school_id=school_id,
                user_id=teacher_user.id,
                teacher_id=f"TCH-{teacher_user.id[:8]}",
                department="Sciences",
                employment_date=date.today(),
            )
            db.add(tp)
            db.flush()
            print(f"  linked teacher profile {tp.teacher_id}")
            if section_demo and subjects_demo:
                plan = [
                    (1, time(8, 0), time(8, 45), 0),
                    (1, time(9, 0), time(9, 45), 1),
                    (3, time(8, 0), time(8, 45), 0),
                    (3, time(10, 0), time(10, 45), 1),
                    (5, time(9, 0), time(9, 45), 0),
                ]
                for day, start_t, end_t, sidx in plan:
                    db.add(TimetableEntry(
                        id=str(uuid.uuid4()), school_id=school_id,
                        day_of_week=day, start_time=start_t, end_time=end_t,
                        subject_id=subjects_demo[sidx % len(subjects_demo)].id,
                        teacher_id=tp.id, section_id=section_demo.id,
                    ))
                db.flush()
                print(f"  created {len(plan)} timetable entries for the demo teacher")
        # ---- Cafeteria demo data (products, student wallets, sample orders) ----
        if db.query(CafeteriaProduct).filter(CafeteriaProduct.school_id == school_id).count() == 0:
            from decimal import Decimal as _D
            import uuid as _uuid
            rng = random.Random(42)
            products_data = [
                ("Chicken Wrap", "25.00", "Food", 40),
                ("Veggie Burger", "18.00", "Food", 30),
                ("Fruit Salad", "15.00", "Food", 25),
                ("Smoothie", "12.50", "Drinks", 35),
                ("Pizza Slice", "10.00", "Food", 50),
                ("Bottled Water", "5.00", "Drinks", 100),
                ("Coffee", "8.00", "Drinks", 60),
                ("Chocolate Chip Cookie", "6.50", "Snacks", 45),
            ]
            products = {}
            for pname, price, cat, stock in products_data:
                p = CafeteriaProduct(
                    id=str(_uuid.uuid4()), name=pname, price=_D(price),
                    category=cat, stock=stock, school_id=school_id,
                )
                db.add(p)
                products[pname] = p
            db.flush()

            cafeteria_user = users.get("cafeteria")
            # Wallets for the first 8 students so POS wallet payments are demonstrable
            wallet_students = (db.query(Student)
                               .filter(Student.school_id == school_id)
                               .order_by(Student.student_id)
                               .limit(8).all())
            for s in wallet_students:
                if not db.query(Wallet).filter(Wallet.student_id == s.id).first():
                    db.add(Wallet(
                        school_id=school_id, student_id=s.id,
                        balance=_D(str(rng.choice([50, 75, 100, 120, 150]))),
                    ))
            db.flush()

            # A couple of sample cash orders so dashboards/feeds aren't empty
            if cafeteria_user:
                for picks, qtys in (
                    (("Chicken Wrap", "Bottled Water"), (1, 2)),
                    (("Coffee", "Chocolate Chip Cookie"), (2, 1)),
                ):
                    total = _D("0.00")
                    order = CafeteriaOrder(
                        customer_type="walk_in", total=_D("0.00"), status="completed",
                        payment_method="cash", school_id=school_id, created_by=cafeteria_user.id,
                    )
                    db.add(order)
                    db.flush()
                    for name, qty in zip(picks, qtys):
                        p = products[name]
                        line = _D(p.price) * qty
                        total += line
                        db.add(CafeteriaOrderItem(
                            order_id=order.id, school_id=school_id,
                            product_id=p.id, quantity=qty, unit_price=_D(p.price),
                        ))
                    order.total = total
                db.flush()
            print("  created cafeteria products, wallets and sample orders")

        # ---- Inventory demo data (categories, items, suppliers, movements, assets) ----
        if db.query(InventoryItem).filter(InventoryItem.school_id == school_id).count() == 0:
            from decimal import Decimal as _DI
            rng = random.Random(123)
            cats = {}
            for cname in ("Stationery", "Electronics", "Furniture", "Lab", "Sports"):
                c = InventoryCategory(name=cname, school_id=school_id)
                db.add(c)
                cats[cname] = c
            db.flush()
            for n, cp, ph, em in (
                ("Addis Office Supplies", "Abebe Tadesse", "+251911000111", "sales@addisoffice.et"),
                ("EthioTech Traders", "Marta Bekele", "+251911000222", "info@ethiotech.et"),
                ("Rift Valley Furniture", "Yonas Girma", "+251911000333", "contact@rvfurniture.et"),
            ):
                db.add(Supplier(name=n, contact_person=cp, phone=ph, email=em, school_id=school_id))
            db.flush()
            items_spec = [
                ("A4 Paper Ream", "Stationery", "ream", 120, 20, "45.00"),
                ("Whiteboard Marker", "Stationery", "piece", 8, 25, "12.00"),  # low stock
                ("Projector HDMI Cable", "Electronics", "piece", 15, 5, "180.00"),
                ("Science Lab Goggles", "Lab", "piece", 40, 10, "65.00"),
                ("Basketball", "Sports", "piece", 12, 6, "250.00"),
                ("Classroom Chair", "Furniture", "piece", 95, 0, "320.00"),
            ]
            inv_user = users.get("inventory")
            first_item = None
            for idx, (n, cat, unit, qty, minq, price) in enumerate(items_spec):
                it = InventoryItem(
                    sku=f"SKU-{1000 + idx}", name=n, category_id=cats[cat].id,
                    unit=unit, quantity=_DI(str(qty)), min_quantity=_DI(str(minq)),
                    unit_price=_DI(price), school_id=school_id,
                )
                db.add(it)
                db.flush()
                if first_item is None:
                    first_item = it
            if inv_user and first_item is not None:
                db.add(StockMovement(
                    item_id=first_item.id, movement_type="in", quantity=_DI("50"),
                    reference="Opening stock", school_id=school_id, created_by=inv_user.id,
                ))
            for n, cat, val, loc in (
                ("Projector - Grade 5", "Electronics", "8500.00", "Block A"),
                ("Microscope Set", "Lab", "12000.00", "Science Lab"),
                ("Generator", "Facilities", "45000.00", "Compound"),
            ):
                db.add(InventoryAsset(name=n, category=cat, value=_DI(val), location=loc, school_id=school_id))
            print("  created inventory categories, items, suppliers, movements, assets")

        # ---- Library demo data (categories, books, borrowings, fines) ----
        if db.query(Book).filter(Book.school_id == school_id).count() == 0:
            from decimal import Decimal as _DL
            rng = random.Random(77)
            from datetime import timedelta as _td
            lib_user = users.get("library") or users.get("admin")
            cat = BookCategory(name="General", school_id=school_id)
            db.add(cat)
            db.flush()
            books_spec = [
                ("978-0-13-468599-1", "Clean Architecture", "Robert C. Martin", 2017, 4),
                ("978-1-4919-5024-6", "Learning Python", "Mark Lutz", 2013, 6),
                ("978-0-262-03384-8", "Introduction to Algorithms", "Cormen et al.", 2009, 3),
                ("978-0-13-235088-4", "Clean Code", "Robert C. Martin", 2008, 5),
                ("978-1-59327-928-3", "Eloquent JavaScript", "Marijn Haverbeke", 2018, 4),
                ("978-0-13-604259-4", "The Pragmatic Programmer", "Hunt & Thomas", 1999, 2),
            ]
            first_borrowing = None
            for idx, (isbn, title, author, year, qty) in enumerate(books_spec):
                b = Book(
                    isbn=isbn, title=title, author=author, year=year,
                    category_id=cat.id, total_quantity=qty, available_quantity=qty,
                    shelf_location=f"A{idx + 1}", school_id=school_id,
                )
                db.add(b)
                db.flush()
                if idx < 3 and lib_user:
                    student = db.query(Student).filter(Student.school_id == school_id).order_by(Student.student_id).offset(idx).first()
                    if student:
                        borrowing = BookBorrowing(
                            book_id=b.id, borrower_type="student", borrower_id=student.id,
                            borrow_date=date.today() - _td(days=5 + idx * 3),
                            due_date=date.today() + _td(days=9 - idx * 3),
                            status="borrowed", school_id=school_id, created_by=lib_user.id,
                        )
                        db.add(borrowing)
                        b.available_quantity = qty - 1
                        db.flush()
                        if first_borrowing is None:
                            first_borrowing = borrowing
            # One overdue borrowing with an unpaid fine
            if lib_user and first_borrowing is not None:
                overdue_book = db.query(Book).filter(Book.school_id == school_id).order_by(Book.title).first()
                overdue_borrowing = BookBorrowing(
                    book_id=overdue_book.id, borrower_type="student",
                    borrower_id=db.query(Student).filter(Student.school_id == school_id).order_by(Student.student_id).first().id,
                    borrow_date=date.today() - _td(days=30),
                    due_date=date.today() - _td(days=6),
                    status="borrowed", school_id=school_id, created_by=lib_user.id,
                )
                db.add(overdue_borrowing)
                db.flush()
                db.add(LibraryFine(
                    school_id=school_id, borrowing_id=overdue_borrowing.id,
                    member_name="Demo Student", book_title=overdue_book.title,
                    days_overdue=6, amount=_DL("12.00"), status="unpaid",
                ))
                overdue_book.available_quantity = max(0, overdue_book.available_quantity - 1)
            print("  created library categories, books, borrowings and a fine")

        # ---- §10.33: library members (one per role user, idempotent) ----
        from app.models.library_member import LibraryMember as _LM
        if db.query(_LM).filter(_LM.school_id == school_id).count() == 0:
            from app.models.user import User as _U
            role_users = (
                db.query(_U)
                .filter(_U.school_id == school_id, _U.email.like("role%@zenova.app"))
                .all()
            )
            for u in role_users:
                fallback = (u.email or "member").split("@")[0].replace("role", "").strip() or "Member"
                db.add(_LM(
                    school_id=school_id, user_id=u.id,
                    name=u.full_name or fallback.capitalize(),
                    email=u.email, status="Active",
                ))
            db.flush()
            print(f"  created {len(role_users)} library members from role users")

        # ---- Corporate platform tenant (departments, employees, admin) ----
        # Platform-level data: no school_id, roles shared/global.
        from app.models.corporate_department import CorporateDepartment
        from app.models.corporate_employee import CorporateEmployee

        corp_role = db.query(Role).filter(Role.name == "ZENOVA_CORPORATE_ADMIN").first()
        if not corp_role:
            corp_role = Role(id=str(uuid.uuid4()), name="ZENOVA_CORPORATE_ADMIN")
            db.add(corp_role)
            db.flush()

        corp_user = db.query(User).filter(User.email == "rolecorporate@zenova.app").first()
        if not corp_user:
            corp_user = User(
                id=str(uuid.uuid4()),
                email="rolecorporate@zenova.app",
                employee_id="DEMO-CORPORATE",
                hashed_password=pw_hash,
                full_name="Demo Corporate Admin",
                phone="+251900000001",
                role_id=corp_role.id,
                school_id=None,  # platform-level, not school-bound
                is_active=True,
                mfa_enabled=False,
                must_change_password=False,
            )
            db.add(corp_user)
            db.flush()
            print("  created: rolecorporate@zenova.app -> ZENOVA_CORPORATE_ADMIN")
        else:
            corp_user.hashed_password = pw_hash
            corp_user.is_active = True
            corp_user.role_id = corp_role.id
            corp_user.mfa_enabled = False
            corp_user.must_change_password = False
            db.flush()

        if db.query(CorporateDepartment).count() == 0:
            depts = {}
            for name, code in (("Human Resources", "HR"), ("Finance", "FIN"),
                               ("Operations", "OPS"), ("IT & Systems", "ITS")):
                d = CorporateDepartment(id=str(uuid.uuid4()), name=name, code=code,
                                        description=f"Corporate {name} department")
                db.add(d)
                depts[code] = d
            db.flush()
            from datetime import date as _date
            for i, (fn, ln, dept_code, pos) in enumerate((
                ("Marta", "Bekele", "HR", "HR Manager"),
                ("Yonas", "Girma", "FIN", "Accountant"),
                ("Selam", "Tadesse", "OPS", "Operations Lead"),
                ("Dawit", "Mekonnen", "ITS", "Systems Engineer"),
                ("Hanna", "Alemu", "OPS", "Facilities Coordinator"),
            )):
                email_local = f"corp.emp{i + 1}"
                linked = User(
                    id=str(uuid.uuid4()),
                    email=f"{email_local}@zenova.app",
                    employee_id=f"CE-DEMO-{i + 1:04d}",
                    hashed_password=pw_hash,
                    full_name=f"{fn} {ln}",
                    role_id=db.query(Role).filter(Role.name == "CORPORATE_EMPLOYEE").first().id
                           if db.query(Role).filter(Role.name == "CORPORATE_EMPLOYEE").first()
                           else None,
                    school_id=None,
                    is_active=True,
                    must_change_password=False,
                )
                if linked.role_id is None:
                    r = Role(id=str(uuid.uuid4()), name="CORPORATE_EMPLOYEE")
                    db.add(r)
                    db.flush()
                    linked.role_id = r.id
                db.add(linked)
                db.flush()
                db.add(CorporateEmployee(
                    employee_id=f"ZNV-EMP-{i + 1:06d}",
                    user_id=linked.id,
                    full_name=f"{fn} {ln}",
                    email=f"{email_local}@zenova.app",
                    phone=f"+2519220000{i + 1:02d}",
                    department_id=depts[dept_code].id,
                    position=pos,
                    employment_date=_date(2025, 1, 15),
                    employment_type="full-time",
                    created_by=corp_user.id,
                ))
            db.flush()
            print("  created corporate tenant: 4 departments, 5 employees")

        # ---- Purchase orders (real line items, mixed statuses) ----
        from app.models.inventory import InventoryItem as _InvItem
        from app.models.procurement import PurchaseOrder, PurchaseOrderItem
        if db.query(PurchaseOrder).filter(PurchaseOrder.school_id == school_id).count() == 0:
            inv_user = users.get("inventory")
            suppliers_rows = db.query(Supplier).filter(Supplier.school_id == school_id).all()
            items_rows = db.query(_InvItem).filter(_InvItem.school_id == school_id).order_by(_InvItem.name).limit(6).all()
            if inv_user and suppliers_rows and items_rows:
                def _po(num, supplier_row, spec, status, expected=None, recv_map=None):
                    po = PurchaseOrder(
                        po_number=f"PO-2026-{num:05d}", supplier=supplier_row.name,
                        supplier_id=supplier_row.id, status=status,
                        expected_date=expected, school_id=school_id, created_by=inv_user.id,
                    )
                    db.add(po)
                    db.flush()
                    for item, qty, cost in spec:
                        db.add(PurchaseOrderItem(
                            purchase_order_id=po.id, item_id=item.id,
                            description=item.name, quantity=qty, unit_cost=cost,
                            quantity_received=(recv_map or {}).get(item.id, 0) if status in ("partial", "received") else 0,
                            school_id=school_id,
                        ))
                    db.flush()
                    from decimal import Decimal as _D2
                    lines = db.query(PurchaseOrderItem).filter(PurchaseOrderItem.purchase_order_id == po.id).all()
                    po.total_amount = sum(_D2(l.quantity) * _D2(l.unit_cost) for l in lines)
                    if status == "received":
                        from datetime import datetime as _dt, UTC as _UTC
                        po.received_at = _dt.now(_UTC)
                    db.flush()
                    return po

                from datetime import date as _date2, timedelta as _td2
                s0, s1 = suppliers_rows[0], suppliers_rows[1]
                # draft PO (nothing received)
                _po(1, s0, [(items_rows[0], 40, "42.50"), (items_rows[1], 100, "11.00")], "draft",
                    expected=_date2.today() + _td2(days=10))
                # submitted PO
                _po(2, s1, [(items_rows[2], 10, "175.00")], "submitted",
                    expected=_date2.today() + _td2(days=5))
                # approved PO
                _po(3, s0, [(items_rows[3], 25, "60.00"), (items_rows[4], 15, "240.00")], "approved",
                    expected=_date2.today() + _td2(days=3))
                # received PO (fully received lines)
                _po(4, s1, [(items_rows[5], 12, "310.00")], "received",
                    recv_map={items_rows[5].id: 12})
                # partial PO (one of two lines fully received)
                po5 = _po(5, s0, [(items_rows[0], 30, "43.00"), (items_rows[2], 8, "182.00")], "partial",
                          recv_map={items_rows[0].id: 30})
                db.flush()
                print(f"  created 5 purchase orders (draft/submitted/approved/received/partial)")

        # Commit everything seeded above (parent links, invoices, attendance, cafeteria)
        db.commit()
        print("  School: ZENOVA Demo Academy (ETA-DEMO)")
        print("=" * 50)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
