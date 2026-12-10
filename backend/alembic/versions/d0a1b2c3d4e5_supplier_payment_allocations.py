"""Supplier payment allocations: per-PO settlement rows.

One row per (payment, PO) pair. Backfills one allocation for every existing
payment (they were single-PO by construction) and relaxes
supplier_payments.purchase_order_id so a bulk payment — one payment settling
several POs — can carry no direct PO reference.
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = "d0a1b2c3d4e5"
down_revision = "c9d0e1f2a3b4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "supplier_payment_allocations",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("supplier_payment_id", sa.String(length=36),
                  sa.ForeignKey("supplier_payments.id"), nullable=False, index=True),
        sa.Column("purchase_order_id", sa.String(length=36),
                  sa.ForeignKey("purchase_orders.id"), nullable=False, index=True),
        sa.Column("school_id", sa.String(length=36),
                  sa.ForeignKey("schools.id"), nullable=False, index=True),
        sa.Column("amount", sa.DECIMAL(15, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
    )
    # Every pre-existing payment settled exactly one PO: mirror it as an
    # allocation so all read paths can go through allocations uniformly.
    op.execute(
        "INSERT INTO supplier_payment_allocations "
        "(id, supplier_payment_id, purchase_order_id, school_id, amount, created_at) "
        "SELECT gen_random_uuid()::text, id, purchase_order_id, school_id, amount, "
        "COALESCE(created_at, NOW()) FROM supplier_payments "
        "WHERE purchase_order_id IS NOT NULL"
    )
    op.alter_column(
        "supplier_payments", "purchase_order_id",
        existing_type=sa.String(length=36), nullable=True,
    )


def downgrade() -> None:
    op.execute("DELETE FROM supplier_payment_allocations WHERE supplier_payment_id IN "
               "(SELECT id FROM supplier_payments WHERE purchase_order_id IS NULL)")
    op.execute(
        "UPDATE supplier_payments sp SET purchase_order_id = a.purchase_order_id "
        "FROM supplier_payment_allocations a "
        "WHERE a.supplier_payment_id = sp.id AND sp.purchase_order_id IS NULL"
    )
    op.alter_column(
        "supplier_payments", "purchase_order_id",
        existing_type=sa.String(length=36), nullable=False,
    )
    op.drop_table("supplier_payment_allocations")
