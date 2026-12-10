"""Goods receipt notes: lines table + notes on the receipt header.

A GRN is written per receive event on a purchase order. Lines capture what
physically arrived (quantity, unit cost, inventory item) per PO line.
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = "b8c9d0e1f2a3"
down_revision = "a7b8c9d0e1f2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("goods_receipts", sa.Column("notes", sa.Text(), nullable=True))
    op.create_table(
        "goods_receipt_lines",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("goods_receipt_id", sa.String(length=36),
                  sa.ForeignKey("goods_receipts.id"), nullable=False, index=True),
        sa.Column("purchase_order_item_id", sa.String(length=36),
                  sa.ForeignKey("purchase_order_items.id"), nullable=True),
        sa.Column("item_id", sa.String(length=36),
                  sa.ForeignKey("inventory_items.id"), nullable=True, index=True,
                  comment="Inventory item; NULL for non-stock lines"),
        sa.Column("description", sa.String(length=255), nullable=False),
        sa.Column("quantity", sa.DECIMAL(15, 2), nullable=False),
        sa.Column("unit_cost", sa.DECIMAL(15, 2), nullable=False),
        sa.Column("school_id", sa.String(length=36),
                  sa.ForeignKey("schools.id"), nullable=False, index=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("goods_receipt_lines")
    op.drop_column("goods_receipts", "notes")
