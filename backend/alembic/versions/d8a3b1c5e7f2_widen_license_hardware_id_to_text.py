"""Widen licenses.hardware_id from String(255) to TEXT.

Root cause (2026-12-25 audit): ``bind_license_to_hardware`` stores the full
base64-encoded JSON of the 8 hardware fingerprint components in
``licenses.hardware_id``. That payload is environment dependent — on a Windows
host (MAC + CPU serial + machine id + disk serial + OS + DMI uuid + boot id it
is ~340 characters) — and the column was ``VARCHAR(255)``. Every
``POST /api/v1/installer/initialize-main`` on such a host raised
``StringDataRightTruncation`` and returned HTTP 500, so a fresh school could
never be activated.

TEXT removes the arbitrary cap; the value is bounded by the component set.

Revision ID: d8a3b1c5e7f2
Revises: c7f2a9e4b1d6
Create Date: 2026-12-25
"""
import sqlalchemy as sa
from alembic import op

revision = "d8a3b1c5e7f2"
down_revision = "c7f2a9e4b1d6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        # SQLite does not enforce VARCHAR length; nothing to do.
        return
    op.alter_column(
        "licenses",
        "hardware_id",
        existing_type=sa.String(length=255),
        type_=sa.Text(),
        existing_nullable=True,
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.alter_column(
        "licenses",
        "hardware_id",
        existing_type=sa.Text(),
        type_=sa.String(length=255),
        existing_nullable=True,
    )
