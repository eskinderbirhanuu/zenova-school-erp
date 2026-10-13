"""Persist remote suspend directives beyond Redis TTL

Revision ID: g7h8i9j0k1l2
Revises: f1b0c3d4e5f6
Create Date: 2026-10-12 10:00:00.000000

H1 (Security Audit 2026-10-12): org suspend/force_verify directives were
stored only in Redis `license:status` with a 300s TTL — after TTL expiry the
cache refresh fell back to grace-valid. Persist the suspend state on
`server_identities` so verification fails closed until an explicit org-side
release.
"""
import sqlalchemy as sa

from alembic import op

revision = 'g7h8i9j0k1l2'
down_revision = 'f1b0c3d4e5f6'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        'server_identities',
        sa.Column('remote_suspend', sa.Boolean(), nullable=False, server_default=sa.text('false'), comment='Org-issued suspend directive (fail-closed)'),
    )
    op.add_column(
        'server_identities',
        sa.Column('remote_suspend_message', sa.String(length=500), nullable=True, comment='Human-readable reason for the suspend directive'),
    )
    op.add_column(
        'server_identities',
        sa.Column('remote_suspend_at', sa.DateTime(), nullable=True, comment='When the suspend directive was last received'),
    )
    op.add_column(
        'server_identities',
        sa.Column('last_heartbeat_error', sa.String(length=512), nullable=True, comment='Last heartbeat transport error (M13)'),
    )


def downgrade() -> None:
    op.drop_column('server_identities', 'last_heartbeat_error')
    op.drop_column('server_identities', 'remote_suspend_at')
    op.drop_column('server_identities', 'remote_suspend_message')
    op.drop_column('server_identities', 'remote_suspend')
