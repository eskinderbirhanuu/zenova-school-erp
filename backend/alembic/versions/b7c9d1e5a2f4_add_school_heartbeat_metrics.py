"""Add school_heartbeat_metrics — per-heartbeat CPU / backup telemetry.

Reversible Alembic migration (single head chained on ab1c2d3e4f50).

School servers may include optional ``cpu_percent`` / ``backup_healthy`` in
their heartbeat payload. The Control Center stores those samples here so the
Fleet Health monitor shows real telemetry; servers that don't send metrics
simply produce no rows (the monitor shows "no telemetry", never a guess).

Revision ID: b7c9d1e5a2f4
Revises: ab1c2d3e4f50
Create Date: 2026-12-25
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "b7c9d1e5a2f4"
down_revision = "ab1c2d3e4f50"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "school_heartbeat_metrics",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("heartbeat_id", sa.String(length=36), nullable=False),
        sa.Column("school_code", sa.String(length=64), nullable=False),
        sa.Column("cpu_percent", sa.Float(), nullable=True),
        sa.Column("backup_healthy", sa.Boolean(), nullable=True),
        sa.Column("received_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["heartbeat_id"], ["school_heartbeats.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_school_heartbeat_metrics_heartbeat_id"),
        "school_heartbeat_metrics",
        ["heartbeat_id"],
    )
    op.create_index(
        op.f("ix_school_heartbeat_metrics_school_code"),
        "school_heartbeat_metrics",
        ["school_code"],
    )
    op.create_index(
        op.f("ix_school_heartbeat_metrics_received_at"),
        "school_heartbeat_metrics",
        ["received_at"],
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_school_heartbeat_metrics_received_at"), table_name="school_heartbeat_metrics")
    op.drop_index(op.f("ix_school_heartbeat_metrics_school_code"), table_name="school_heartbeat_metrics")
    op.drop_index(op.f("ix_school_heartbeat_metrics_heartbeat_id"), table_name="school_heartbeat_metrics")
    op.drop_table("school_heartbeat_metrics")
