# Technical Debt

## Confirmed Debt
- Historical review files contain stale/inconsistent counts and findings versus the current source snapshot.
- Frontend finance service has endpoint contract drift (`/payroll`, `/wallet/transactions`).
- Frontend dashboard pages currently fail TypeScript checks.
- Vitest is not reliable in the current Windows run.
- Role/path authorization concepts are duplicated between frontend and backend.
- Tenant scope is passed manually and was omitted from sync administration queries.
- Sync implementation has an incomplete inbound apply pipeline.
- Upload enforcement is fragmented across middleware and endpoints.
- Internal service functions often commit, limiting composition and rollback clarity.

## Likely Debt
- Legacy compatibility paths and broad exception handling increase hidden behavior. Exact dead code, unused imports, circular imports, and N+1 queries require automated static analysis and query profiling; they are **UNVERIFIED — requires runtime verification**.
- Many route groups/pages increase duplicated workflow risk even with shared components.

## Remediation Strategy
Stabilize tests/types first; fix API contract drift; centralize tenant-aware repositories; complete sync semantics; then separate worker lifecycle and consolidate capability/permission configuration. Run Ruff, mypy, ESLint, dependency scans, import-cycle checks, and representative SQL profiling in CI.
