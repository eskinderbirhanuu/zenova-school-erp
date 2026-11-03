"""Regression test for Bug B1 (NULL created_at ⇒ list endpoints 500).

Raw-SQL seeding once inserted demo rows with NULL created_at; response
schemas require the column, so GET /students, /invoices, ... returned 500.
The Alembic migration b3c4d5e6f7a8 backfills NULLs and adds NOT NULL +
DEFAULT now() at the DB level.

This test pins the migration's table coverage against Base.metadata: every
model table that carries a created_at column must be covered by the
backfill, so future tables cannot re-introduce the bug class.
"""

import importlib.util
import re
from pathlib import Path

import pytest

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent
    / "alembic"
    / "versions"
    / "b3c4d5e6f7a8_backfill_created_at.py"
)


@pytest.fixture(scope="module")
def model_tables_with_created_at() -> set[str]:
    """Every SQLAlchemy model table that has a created_at column."""
    import app.models  # noqa: F401 — imports register every table
    from app.database import Base

    return {
        table.name
        for table in Base.metadata.tables.values()
        if "created_at" in table.columns
    }


def test_migration_exists() -> None:
    assert MIGRATION_FILE.exists(), "backfill migration file is missing"


def test_migration_tables_cover_all_models(
    model_tables_with_created_at: set[str],
) -> None:
    """TARGET_TABLES in the backfill migration must cover every model table
    with a created_at column."""
    import app.models  # noqa: F401 — imports register every table
    from app.database import Base

    spec = importlib.util.spec_from_file_location(
        "qa_backfill_created_at", MIGRATION_FILE
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)  # type: ignore[union-attr]
    covered = set(module.TARGET_TABLES)
    missing = model_tables_with_created_at - covered
    extra = covered - model_tables_with_created_at
    assert not missing, (
        "Backfill migration ignores created_at columns on: "
        + ", ".join(sorted(missing))
    )
    # Tables that no longer exist on models should be pruned too.
    stale = {t for t in extra if t not in set(Base.metadata)}
    assert not stale, (
        "Backfill migration references tables with no model: "
        + ", ".join(sorted(stale))
    )


def test_migration_revision_chain_is_current_head() -> None:
    """The backfill migration must be a direct child of the newest
    pre-existing revision so the upgrade chain stays linear."""
    source = MIGRATION_FILE.read_text(encoding="utf-8")
    assert 'revision = "b3c4d5e6f7a8"' in source
    assert 'down_revision = "g7h8i9j0k1l2"' in source
