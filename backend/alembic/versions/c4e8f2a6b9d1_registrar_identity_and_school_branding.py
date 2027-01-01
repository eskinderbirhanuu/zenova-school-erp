"""Registrar identity fields (national ID + photo references) and school branding.

Adds:
- students.national_id, students.national_id_photo_url
- parents.national_id_photo_url
- users.national_id, users.national_id_photo_url
- schools.description + social links
- branches.logo_url

Revision ID: c4e8f2a6b9d1
Revises: b7c9d1e5a2f4
Create Date: 2026-12-31
"""
from alembic import op
import sqlalchemy as sa


revision = "c4e8f2a6b9d1"
down_revision = "b7c9d1e5a2f4"
branch_labels = None
depends_on = None

_COLUMNS = {
    "students": [
        ("national_id", sa.String(length=50)),
        ("national_id_photo_url", sa.String(length=500)),
    ],
    "parents": [
        ("national_id_photo_url", sa.String(length=500)),
    ],
    "users": [
        ("national_id", sa.String(length=50)),
        ("national_id_photo_url", sa.String(length=500)),
    ],
    "schools": [
        ("description", sa.Text()),
        ("telegram_url", sa.String(length=500)),
        ("instagram_url", sa.String(length=500)),
        ("facebook_url", sa.String(length=500)),
        ("tiktok_url", sa.String(length=500)),
        ("youtube_url", sa.String(length=500)),
    ],
    "branches": [
        ("logo_url", sa.String(length=500)),
    ],
}


def upgrade() -> None:
    for table, columns in _COLUMNS.items():
        with op.batch_alter_table(table) as batch:
            existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}
            for name, coltype in columns:
                if name not in existing:
                    batch.add_column(sa.Column(name, coltype, nullable=True))


def downgrade() -> None:
    for table, columns in _COLUMNS.items():
        with op.batch_alter_table(table) as batch:
            existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}
            for name, _ in columns:
                if name in existing:
                    batch.drop_column(name)
