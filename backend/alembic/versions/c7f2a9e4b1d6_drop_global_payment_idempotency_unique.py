"""Drop global unique constraints on payments.idempotency_key.

Root cause (FIN-001 follow-up, 2026-12-10): two earlier migrations created a
GLOBAL unique constraint on ``payments.idempotency_key``:

  * 6c759f002a02 -> ``op.create_unique_constraint(None, "payments", ...)``
    (PostgreSQL auto-names it ``payments_idempotency_key_key``)
  * cf5da0e968b4 -> ``uq_payments_idempotency_key``

The tenant-scoped constraint ``uq_payments_school_idempotency_key``
(school_id, idempotency_key) from ffb62ad6668e is the correct one. With the
global index in place, two different schools can never use the same
idempotency key: the second school's payment insert raises IntegrityError and
the API answers 500 instead of returning its own payment. Client-generated
keys are not globally unique (a key such as ``invoice-1`` is natural in every
school), so the global constraint is a real multi-tenant defect.

Upgrade: drop every single-column unique constraint on payments.idempotency_key.
Downgrade: recreate the named constraint (a downgrade restores the old, unsafe
behaviour; it exists only so the migration is reversible as required).

Implementation note: the constraint list comes from pg_catalog, not from
reflection inside ``try/except``. On PostgreSQL a failed statement aborts the
whole transaction even when Python catches the exception, so "try to drop,
ignore the error" left every later statement failing with
``InFailedSqlTransaction`` — exactly what happened on the first deploy of this
revision.

Revision ID: c7f2a9e4b1d6
Revises: b3c4d5e6f7a8
Create Date: 2026-12-10
"""
import sqlalchemy as sa
from alembic import op

revision = "c7f2a9e4b1d6"
down_revision = "b3c4d5e6f7a8"
branch_labels = None
depends_on = None

TABLE = "payments"
COLUMN = "idempotency_key"
TENANT_CONSTRAINT = "uq_payments_school_idempotency_key"
# Names the historical migrations used (or that PostgreSQL auto-generated for
# the unnamed constraint in 6c759f002a02). Documents intent only: the upgrade
# drops whatever single-column unique constraint it finds by inspection.
KNOWN_GLOBAL_CONSTRAINTS = (
    "uq_payments_idempotency_key",
    "payments_idempotency_key_key",
)


def _unique_constraints(bind) -> dict[str, list[str]]:
    """Unique constraints on payments as {constraint_name: [columns]}."""
    rows = bind.execute(
        sa.text(
            """
            SELECT c.conname, a.attname
            FROM pg_constraint c
            JOIN pg_attribute a
              ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
            WHERE c.conrelid = 'payments'::regclass AND c.contype = 'u'
            ORDER BY c.conname, a.attnum
            """
        )
    ).all()
    found: dict[str, list[str]] = {}
    for name, column in rows:
        found.setdefault(name, []).append(column)
    return found


def _quote(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        # SQLite cannot drop a constraint in place; the model-level fix is what
        # matters for SQLite, and it has no global constraint here.
        return

    constraints = _unique_constraints(bind)
    for name, columns in constraints.items():
        if columns == [COLUMN]:
            op.execute(sa.text(f"ALTER TABLE {TABLE} DROP CONSTRAINT {_quote(name)}"))

    # Make sure the tenant-scoped constraint is present; a database created
    # before ffb62ad6668e would otherwise allow duplicate payments per school.
    if TENANT_CONSTRAINT not in constraints:
        op.execute(
            sa.text(
                f"ALTER TABLE {TABLE} ADD CONSTRAINT {TENANT_CONSTRAINT} "
                f"UNIQUE (school_id, {COLUMN})"
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    constraints = _unique_constraints(bind)
    if "uq_payments_idempotency_key" not in constraints:
        op.execute(
            sa.text(
                "ALTER TABLE payments ADD CONSTRAINT uq_payments_idempotency_key "
                "UNIQUE (idempotency_key)"
            )
        )
