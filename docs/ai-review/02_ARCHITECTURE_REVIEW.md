# Architecture Review

## Current Architecture
The backend is a FastAPI router layer over dependency functions, service modules, SQLAlchemy models, and Alembic migrations. Core security is split between `app/core`, endpoint dependencies, and service-level checks. The frontend uses Next route groups/layouts, a shared dashboard/widget area, Axios services, TanStack Query hooks, and role configuration. Control Center and license-server are separate applications in the same repository.

## Strengths
- Clear product separation in the repository and explicit core/feature rules in `AGENTS.md`.
- Service layer reduces direct database logic in many endpoints.
- Common security middleware exists for CSRF, headers, rate limits, request IDs, uploads, and sanitized production errors.
- Tenant-aware service signatures are common, and finance operations use row locks for invoice/wallet updates.
- License, sync, payment, notification, and feature-flag boundaries are visible rather than hidden in page code.
- Shared dashboard widgets and a registry reduce UI duplication.

## Weaknesses and Coupling
- Tenant scope is passed manually through many service calls; this is easy to omit, as shown by unscoped sync administration queries.
- Role permissions exist in code defaults and optional database-backed mappings; frontend roles/path prefixes duplicate backend authorization concepts.
- `main.py` starts a sync thread and scheduler inside the web process, coupling background work to web lifecycle and making multi-worker behavior harder to reason about.
- The sync receive path, conflict path, and outbound queue are not one complete replication contract.
- Existing documentation and historical audits have conflicting inventories; source and executable checks must be the authority.

## Scalability
PostgreSQL, Redis, query limits, joined loading in some paths, and row locks provide a reasonable base. A single-process scheduler/sync thread, broad list endpoints, manual tenant filters, and frontend page count increase operational and maintenance cost. Large-school load behavior is **UNVERIFIED — requires runtime verification**.

## Recommended Target
Use explicit request-scoped `AuthContext`/tenant scope, repository methods requiring tenant scope, and database constraints/RLS where operationally compatible. Split background jobs into a dedicated worker with durable retry/lease semantics. Publish a typed API contract for frontend/mobile. Keep feature modules behind interfaces and make organization capabilities data-driven.

## Priority
First fix tenant-scoped administrative APIs and sync semantics. Then stabilize API contracts and frontend type/test health. Finally separate worker lifecycle and formalize organization/dashboard capability models.
