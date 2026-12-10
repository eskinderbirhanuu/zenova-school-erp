"""purchase order line items + supplier link + receive tracking

Revision ID: a7b8c9d0e1f2
Revises: ffb62ad6668e
Create Date: 2026-09-28 12:00:00.000000

"""
import sqlalchemy as sa
from alembic import op

revision = "a7b8c9d0e1f2"
down_revision = "ffb62ad6668e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "purchase_order_items",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("purchase_order_id", sa.String(length=36), nullable=False),
        sa.Column("item_id", sa.String(length=36), nullable=True),
        sa.Column("description", sa.String(length=255), nullable=False),
        sa.Column("quantity", sa.DECIMAL(precision=15, scale=2), nullable=False),
        sa.Column("unit_cost", sa.DECIMAL(precision=15, scale=2), nullable=False),
        sa.Column("quantity_received", sa.DECIMAL(precision=15, scale=2), nullable=True),
        sa.Column("school_id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["purchase_order_id"], ["purchase_orders.id"]),
        sa.ForeignKeyConstraint(["item_id"], ["inventory_items.id"]),
        sa.ForeignKeyConstraint(["school_id"], ["schools.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_purchase_order_items_purchase_order_id", "purchase_order_items", ["purchase_order_id"])
    op.create_index("ix_purchase_order_items_item_id", "purchase_order_items", ["item_id"])

    op.add_column("purchase_orders", sa.Column("supplier_id", sa.String(length=36), nullable=True))
    op.create_foreign_key("purchase_orders_supplier_id_fkey", "purchase_orders", "suppliers", ["supplier_id"], ["id"])
    op.add_column("purchase_orders", sa.Column("expected_date", sa.Date(), nullable=True))
    op.add_column("purchase_orders", sa.Column("received_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("purchase_orders", "received_at")
    op.drop_column("purchase_orders", "expected_date")
    op.drop_constraint("purchase_orders_supplier_id_fkey", "purchase_orders", type_="foreignkey")
    op.drop_column("purchase_orders", "supplier_id")
    op.drop_index("ix_purchase_order_items_item_id", table_name="purchase_order_items")
    op.drop_index("ix_purchase_order_items_purchase_order_id", table_name="purchase_order_items")
    op.drop_table("purchase_order_items")
