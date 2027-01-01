"""merge registrar-identity and behaviour-chat heads

Revision ID: c0ae2a4dd0c5
Revises: c4e8f2a6b9d1, c8d0e2f6b3a5
Create Date: 2027-01-01 13:52:32.379546

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c0ae2a4dd0c5'
down_revision = ('c4e8f2a6b9d1', 'c8d0e2f6b3a5')
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
