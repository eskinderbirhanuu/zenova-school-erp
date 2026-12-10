# Backend Review

## Structure
FastAPI routes are registered centrally in `backend/app/api/v1/router.py`; endpoint modules delegate much business logic to `app/services`. Pydantic schemas define request/response contracts, SQLAlchemy models persist data, and common dependencies provide authentication, permissions, licensing, rate limits, and database sessions.

## Strengths
- Broad module coverage with clear endpoint/service/model layers.
- Central exception handlers return request IDs and sanitize production errors.
- Audit calls, sync enqueue calls, feature gates, and tenant filters are visible in core mutation paths.
- Finance uses Decimal conversion and row locks in key payment/wallet flows.
- Regression tests cover authentication, permissions, tenant signatures, finance, NFC, licensing, sync, and response schema configuration.

## Findings
- **P1 SEC-002:** sync administration lacks tenant scoping.
- **P1 SYNC-001:** inbound sync is recorded but not applied to domain entities.
- **P1 FE-001:** frontend finance paths do not align with the reviewed backend naming/shape.
- **P2 API-001:** upload validation is fragmented and memory-based for student documents.
- Service functions frequently commit internally, making multi-step workflows and rollback composition harder.
- Some compatibility behavior uses broad exception handling, which can conceal infrastructure failures; exact locations should be cleaned incrementally.

## Error Handling
Global handlers are useful, but development re-raises unhandled exceptions. Webhook/payment code often records failure and continues for commission side effects, which is appropriate only where accounting reconciliation exists. Error response consistency across all endpoints is **UNVERIFIED — requires runtime verification**.

## Recommendations
Adopt transaction ownership at use-case boundaries, typed service inputs, a tenant-required repository layer, generated API schemas, structured error codes, and explicit retry/dead-letter policies. Add endpoint contract tests covering auth, tenant, validation, and response serialization.
