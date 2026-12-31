"""Backfill NULL created_at rows and add DB-level defaults.

Root cause (Bug B1, 2026-11-02): raw-SQL seeding scripts insert demo rows
without an explicit created_at. The ORM populates the column via a Python
side default, so ORM-created rows are fine, but seeded rows stayed NULL.
Response schemas require created_at, so list endpoints (students, invoices,
parents, ...) failed with 500 pydantic ValidationError on any deployment
that used the seed scripts.

Fix: backfill NULLs with the current timestamp, then give every created_at
column a server default of now() and NOT NULL so raw SQL (seed scripts,
support tooling) can never produce NULL rows again. Matches ORM semantics,
which always set the value.

Downgrade: removes the NOT NULL/server default (backfilled values are kept;
they were derived timestamps, not user data).
"""
from alembic import op
from sqlalchemy import inspect

revision = "b3c4d5e6f7a8"
down_revision = "g7h8i9j0k1l2"
branch_labels = None
depends_on = None

# Every model table carrying a created_at column. Regression test
# tests/test_null_created_at_backfill.py asserts this stays in sync with
# Base.metadata.
TARGET_TABLES = frozenset({
    "academic_years", "accounting_periods", "accounts", "announcements",
    "assignments", "attendance", "attendance_batches", "audit_logs",
    "behavior_records", "book_borrowings", "book_categories", "books", "branches",
    "budgets", "cafeteria_orders", "cafeteria_products", "card_designs",
    "chat_messages", "chat_participants", "chat_threads",
    "card_print_requests", "classes", "classrooms", "conflict_logs",
    "corporate_departments", "corporate_employees", "currencies", "device_change_requests",
    "device_fingerprints", "employee_cards", "employee_contracts", "events",
    "exam_results", "exam_types", "exams", "fee_assignments",
    "fee_structures", "fee_types", "goods_receipt_lines", "goods_receipts",
    "inventory_assets", "inventory_categories", "inventory_items", "invoices",
    "job_postings", "journal_entries", "leave_requests", "leave_types",
    "library_fines", "library_members", "licenses", "messages",
    "monthly_platform_invoices", "nfc_cards", "nfc_scan_logs", "notification_preferences",
    "notifications", "number_sequences", "parent_cards", "parent_student_links",
    "parents", "password_audit", "password_history", "password_reset_requests",
    "payment_gateway_configs", "payment_sessions", "payments", "payroll_runs",
    "performance_reviews", "platform_fees", "promotion_records", "purchase_order_items",
    "purchase_orders", "purchase_requests", "push_devices", "qr_codes",
    "receipt_lines", "receipts", "recovery_codes", "refunds",
    "reports", "role_permissions", "roles", "scholarships",
    "school_announcements", "school_settings", "school_telegram_bots", "school_transactions",
    "schools", "sections", "semesters", "staff_cards",
    "staff_profiles", "stock_movements", "student_cards", "student_documents",
    "students", "subjects", "supplier_payment_allocations", "supplier_payments",
    "suppliers", "support_tickets", "sync_inbound", "sync_queue",
    "teacher_profiles", "teacher_section_assignments", "teacher_subjects", "timetable_entries",
    "user_roles", "users", "wallet_transactions", "wallets",
    "webauthn_credentials",
})


def upgrade() -> None:
    inspector = inspect(op.get_bind())
    existing = set(inspector.get_table_names())
    for table in sorted(TARGET_TABLES & existing):
        columns = {c["name"]: c for c in inspector.get_columns(table)}
        column = columns.get("created_at")
        if column is None:
            continue
        op.execute(f"UPDATE {table} SET created_at = now() WHERE created_at IS NULL")
        if column.get("nullable", True):
            op.execute(
                f"ALTER TABLE {table} ALTER COLUMN created_at SET DEFAULT now()"
            )
            op.execute(
                f"ALTER TABLE {table} ALTER COLUMN created_at SET NOT NULL"
            )


def downgrade() -> None:
    inspector = inspect(op.get_bind())
    existing = set(inspector.get_table_names())
    for table in sorted(TARGET_TABLES & existing):
        columns = {c["name"]: c for c in inspector.get_columns(table)}
        if "created_at" not in columns:
            continue
        op.execute(
            f"ALTER TABLE {table} ALTER COLUMN created_at DROP NOT NULL"
        )
        op.execute(
            f"ALTER TABLE {table} ALTER COLUMN created_at DROP DEFAULT"
        )
