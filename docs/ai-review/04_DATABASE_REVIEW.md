# Database Review

## Inventory
The backend contains 89 model Python files and 43 Alembic revisions in this snapshot. Major entities include schools/branches/users/roles, students/parents/teachers/staff, academic records, attendance, finance, HR, inventory, library, cafeteria, communications, cards/NFC/QR, licenses, sync, audit, backups, and corporate entities.

## Relationships and Tenancy
`User`, `School`, and `Branch` use foreign keys. Many domain tables carry `school_id`; migrations show later additions for remaining tables, NFC v2, cards, payment configuration, push devices, and child tables. Soft deletion is implemented through `deleted_at` plus a SQLAlchemy query listener, with explicit `include_deleted` options.

## Strengths
- Alembic is the stated migration path.
- Money columns have been moved toward `Decimal`/numeric handling.
- Several composite/index migrations exist.
- Invoice/wallet payment paths use row locking.
- Audit and sync tables preserve operational history.

## Confirmed or Material Risks
- **P2 DB-001:** incremental schema evolution and historical fixes make model/database drift a release risk; no live schema comparison was run here.
- **P1 SEC-002:** sync administrative queries are not tenant-filtered, which is also a data access issue.
- **P2 FIN-001:** application idempotency lookup was observed, but a database uniqueness guarantee for payment idempotency was not confirmed from the inspected service.
- `assign_fee()` visibly checks the fee structure tenant but not every referenced object before insert; composite tenant constraints should enforce this at the database boundary.
- The soft-delete listener is global behavior. Queries using joins, bulk operations, raw SQL, or `execution_options(include_deleted=True)` need explicit review.

## Performance
Indexes exist on many primary/foreign keys and migration names indicate composite indexes. Some service methods batch-load data; other list/report paths materialize rows in Python. Query plans, cardinality, lock contention, and N+1 behavior are **UNVERIFIED — requires runtime verification**.

## Recommendations
Automate `alembic upgrade` from each supported release, model-vs-schema checks, FK/index audits, tenant composite constraints, unique idempotency constraints, and representative `EXPLAIN ANALYZE` benchmarks. Test soft-delete behavior for every list/detail/report query.
