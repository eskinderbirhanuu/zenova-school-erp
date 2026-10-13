"""User preferences: per-user appearance settings (theme, surface).

Adds users.preferences (nullable JSON Text) so the signed-in user's theme and
surface choices follow the account across devices (UI audit F1-B). Nullable
with no default — absence means "nothing saved yet" and the frontend falls
back to its localStorage/OS default.
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = "f1b0c3d4e5f6"
down_revision = "d0a1b2c3d4e5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("preferences", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "preferences")
