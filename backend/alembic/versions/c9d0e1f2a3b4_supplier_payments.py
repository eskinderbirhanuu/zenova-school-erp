"""Supplier payments: settlements against received purchase orders.

One row per payment made to a supplier for a specific PO. The payment posts
a balanced journal entry (Dr Accounts Payable / Cr Cash on Hand) and reduces
the AP aging balance for that supplier.
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = "c9d0e1f2a3b4"
down_revision = "b8c9d0e1f2a3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "supplier_payments",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("payment_number", sa.String(length=50), nullable=False),
        sa.Column("purchase_order_id", sa.String(length=36),
                  sa.ForeignKey("purchase_orders.id"), nullable=False, index=True),
        sa.Column("school_id", sa.String(length=36),
                  sa.ForeignKey("schools.id"), nullable=False, index=True),
        sa.Column("amount", sa.DECIMAL(15, 2), nullable=False),
        sa.Column("payment_method", sa.String(length=50), nullable=False),
        sa.Column("payment_date", sa.Date(), nullable=False),
        sa.Column("reference", sa.String(length=255), nullable=True),
        sa.Column("journal_entry_id", sa.String(length=36),
                  sa.ForeignKey("journal_entries.id"), nullable=True, index=True),
        sa.Column("created_by", sa.String(length=36),
                  sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint("school_id", "payment_number", name="uq_supplier_payments_school_number"),
    )


def downgrade() -> None:
    op.drop_table("supplier_payments")
