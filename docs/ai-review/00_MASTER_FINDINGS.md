# ZENOVA Master Findings

**Review date:** 2026-08-22  
**Basis:** Source inspection plus commands run in this workspace.  
**Scope:** `backend/`, `frontend/`, `control-center/`, `license-server/`, `mobile-app/`, `deploy/`, migrations, tests, and existing documentation.

## Evidence Status
- **CONFIRMED:** directly supported by inspected source or a command result.
- **LIKELY:** supported by code shape but needing a realistic integration/runtime case.
- **RECOMMENDED:** design improvement, not a defect claim.
- **UNVERIFIED — requires runtime verification:** could not be established safely from static inspection.

## Findings

| ID | Severity | Category | File | Problem | Impact | Recommendation |
|---|---|---|---|---|---|---|
| SEC-001 | P1 | Rate limiting | `backend/app/core/rate_limit.py` | Redis failures are swallowed and requests continue without rate limiting; counter creation/increment is not atomic. | Brute-force and API abuse controls can be bypassed during Redis outage or concurrent requests. | Fail closed for authentication-sensitive limits, or use a bounded local fallback; use an atomic Redis Lua/`INCR` + expiry operation and monitor failures. |
| SEC-002 | P1 | Tenant isolation | `backend/app/api/v1/endpoints/sync.py` | `sync/queue`, retry, purge, and stats query `SyncQueue` without a school filter. | A school-scoped administrator with the permission can view or mutate another school's queue. | Scope all queue operations to the authenticated tenant; reserve cross-tenant operations for explicitly authorized platform identities. |
| SYNC-001 | P1 | Synchronization | `backend/app/services/sync_service.py` | `apply_sync_payload()` records `SyncInbound` and conflicts but does not apply create/update/delete operations to domain tables. | Receiving sync can report success while data is not replicated. | Implement an explicit per-table apply registry with validation, transactions, idempotency, and conflict policy, or return an honest not-applied status. |
| SYNC-002 | P1 | Synchronization security | `backend/app/api/v1/endpoints/sync.py` | Receiver authenticates a shared HMAC secret but does not authorize `X-Zenova-Server-Id` against a registered sender or bind the payload school to that sender. | A compromised sender secret can submit data for arbitrary schools/records. | Register server identities, bind server-to-school relationships, authorize table allowlists, and reject mismatched sender/payload tenants. |
| SEC-003 | P1 | Transport security | `backend/app/services/sync_service.py` | VPS URL validation blocks private address resolution but does not require HTTPS. | Sync secrets and data may travel in cleartext when configured with `http://`. | Require HTTPS outside explicitly documented trusted-LAN mode; pin or validate the intended peer identity. |
| API-001 | P2 | Upload validation | `backend/app/core/upload_limit_middleware.py`, `backend/app/api/v1/endpoints/students.py` | Middleware covers only three import prefixes; document uploads use their own checks, trust client MIME metadata, and read the whole file into memory. | Other uploads can bypass centralized size checks; spoofed content types and memory pressure remain possible. | Centralize streamed size limits, extension/content sniffing, storage policy, and antivirus/quarantine handling. |
| FE-001 | P1 | API integration | `frontend/src/services/api.ts` | Finance client calls `/payroll` and `/wallet/transactions`, while the reviewed codebase documents payroll as `/payroll-runs` and wallet transactions as student/wallet-specific paths. | Those UI workflows can fail or return the wrong resource. | Generate/validate a typed API contract and add request-level tests for every service method. |
| DB-001 | P2 | Database integrity | `backend/app/models/user.py`, `backend/alembic/versions/` | The model/migration history has evolved through many incremental tenant, soft-delete, type, and child-table changes; nullable/legacy compatibility requires schema drift checks. | Fresh and upgraded installations can diverge unless migrations are checked against live schema. | Run automated model-vs-database and upgrade-from-supported-version checks in CI. |
| FIN-001 | P2 | Finance integrity | `backend/app/services/finance_service.py` | Payment idempotency is application-level; no inspected evidence proves a unique database constraint for `(school_id, idempotency_key)`. | Concurrent duplicate requests could still create duplicates if both transactions miss the row. | Add a partial/nullable-safe unique constraint and handle `IntegrityError` as replay. |
| FIN-002 | P2 | Finance integrity | `backend/app/services/finance_service.py` | `assign_fee()` validates the fee structure tenant but does not visibly validate the supplied student, academic year, or amount against the same tenant before insert. | Bad or cross-tenant foreign references may be accepted if DB constraints do not prevent them. | Validate every referenced entity and enforce composite tenant constraints where appropriate. |
| ORG-001 | P1 | Organization model | `backend/app/models/school.py`, `backend/app/models/branch.py`, role models | School and branch are modeled, while dynamic department/role/permission support is partial and role defaults remain code-defined in `permissions.py`. | Large or multi-campus organizations may require source changes or inconsistent scopes. | Define organization scope and role/permission administration as first-class, tenant-scoped data. |
| DASH-001 | P2 | Dashboard architecture | `frontend/src/config/roles.ts`, `frontend/src/components/dashboard/` | Shared widgets and a registry exist, but route access and dashboards remain substantially role/path configured. | Adding roles/modules can require coordinated frontend configuration rather than pure permission composition. | Move widget eligibility and module visibility to a versioned capability contract, retaining safe defaults. |
| DOC-001 | P2 | Documentation | `docs/ai-review/` and existing audit documents | Existing historical AI-review files contain counts/findings that do not match this source snapshot. | Readers can confuse historical claims with current evidence. | Treat this set as the current evidence baseline and label older documents by date/status. |

## Severity
- **P0:** critical compromise or irreversible loss.
- **P1:** high security, integrity, or availability risk.
- **P2:** material defect, coverage gap, or maintainability/performance risk.
- **P3:** low-risk cleanup or usability improvement.

No P0 finding is asserted from this static review. This is not a claim of complete security.

## Resolved During Follow-up
- **TEST-001:** Heartbeat tests now pass explicit database dependencies and assert `HeartbeatResponse.status`; focused tests pass 6/6 and the full backend suite passes 546/546.
- **TEST-002:** Dashboard TypeScript errors were fixed and Vitest was configured with a single fork worker for Windows; frontend tests pass 21/21 and `npm run type-check` passes.
