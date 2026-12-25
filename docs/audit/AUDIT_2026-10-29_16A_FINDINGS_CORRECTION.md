# Addendum to Phase 15 — Findings and Audit-Record Corrections

**Date:** 2026-10-29 continuation  
**Purpose:** Correct source-level and audit-artifact claims without rewriting the
existing [Phase 15 register](./AUDIT_2026-10-29_16_FINDINGS_REGISTER.md) or any
historical report.  
**Scope:** Targeted static checks only; no test or runtime execution.

## 1. ZEN-039 proposal is withdrawn

The existing Phase 15 register proposes ZEN-039 for four “dead frontend hooks”
and treats API-2 as its alias. The source references listed below do not support
the claim that those four endpoints are nonexistent:

| Hook | Current evidence | Correction |
|---|---|---|
| `usePayroll` | `frontend/src/hooks/queries.ts:976` delegates to `financeService.payroll.list`; `frontend/src/services/api.ts:280,282` requests `/payroll-runs`; `backend/app/api/v1/endpoints/finance.py:390` declares `GET /payroll-runs`. | No `/payroll` versus `/payroll-runs` mismatch in the inspected worktree. |
| `useWalletTransactions` | `frontend/src/hooks/queries.ts:984` delegates to `financeService.walletTransactions.list`; `frontend/src/services/api.ts:296` requests `/wallet/my/transactions`; `backend/app/api/v1/endpoints/finance.py:273` declares that route. | No `/wallet/transactions` versus `/wallet/{id}/transactions` mismatch in the inspected worktree. |
| `useProcurementItems` | `frontend/src/hooks/queries.ts:1106` calls its supplied endpoint. The legacy procurement page supplies `/purchase-requests` and `/purchase-orders`; the backend declares those routes in `finance.py:463,468` and `procurement.py:71,78`. | Endpoint absence is not established. Payload/response compatibility and user experience were not runtime-tested. |
| `useDeviceReviews` | The service calls `/licenses/device-changes`, which is declared in `backend/app/api/v1/endpoints/licenses.py:81`. | This is an existing route, not a missing endpoint. Its routing status is addressed separately below. |

**Disposition:** Do not create or count ZEN-039 on this evidence. Mark the earlier
“four dead hooks” statement and API-2 alias as **WITHDRAWN / NOT SUBSTANTIATED**.
This does not prove those pages work end-to-end.

## 2. ZEN-002 route-order evidence is stale for the inspected tree

The older ZEN-002 report describes
`GET /licenses/{license_id}` as preceding `GET /licenses/device-changes`.
The current declaration order inspected in `backend/app/api/v1/endpoints/licenses.py`
is the reverse: the static device-changes route is at line 81 and the parameterized
license route is at line 98.

**Disposition:** ZEN-002 should be annotated **appears corrected in current source;
route resolution not re-executed**. Do not move the route again without an isolated
router-resolution test. This continuation did not establish whether the relevant
source change is committed or dirty.

## 3. Canonical finding count

The existing Stage B index says “38 canonical IDs (ZEN-001…ZEN-038).” The canonical
ID addendum explicitly retires ZEN-028 and ZEN-029. The non-retired IDs are therefore
27 IDs in 001–027, 6 in 030–035, and 3 in 036–038: **36 canonical findings**.
ZEN-039 is not added by this correction.

## 4. Audit-report claims that need correction

| Existing claim | Evidence in the inspected worktree | Correct interpretation |
|---|---|---|
| Stage B discovery reports Next.js 15 | The clean `frontend/package.json` declares Next.js 16.2.9; Phase Zero discovery also records 16.2.9. | Treat the Next.js 15 statement as stale. |
| No React Query/SWR or server-state caching | `frontend/src/hooks/use-api.ts:1` imports `useQuery` from TanStack Query; lines 35–50 implement `useApiQuery` with a 30-second default `staleTime`. | A server-state caching layer exists. Coverage and cache behavior are not performance-tested here. |
| The whole mobile offline sync layer is either implemented or wholly absent | The mobile attendance queue/FIFO replay is a narrow implemented flow; the broader durable APU cross-system sync engine is still documented as unimplemented. | State the capability boundary precisely; neither claim general sync completion nor omit the existing attendance queue. |
| All 18 reports were complete and the test results were in report 14 | On the first required-file check, reports 14–17 were absent. Report 14 was created in this continuation; reports 15–17 appeared on later checks and were preserved without editing. The Stage B index still lacks exact test output/exit codes. | Artifact existence is being repaired additively. The assertion that tests ran is still unverified; see [report 14](./AUDIT_2026-10-29_14_TEST_EXECUTION.md). |
| Six Compose services | The current modified `docs/DEPLOYMENT.md` labels the stack “Six services” and lists eight table rows, one of which is under an SSL profile. | Clarify whether the count means default-running or all declared services. This is a documentation question, not a verified deployment failure. |

## 5. Sensitive documentation note

The current modified `docs/README.md` contains demo login and license examples in
the area around lines 25–39. No values are reproduced here. Static presence is
observable; whether the examples are disposable, functional, public, or reused in
any deployed environment is unknown. This is **not classified as a confirmed
credential leak**. The owner should verify the examples are non-production and
replace/rotate any value that is live or shared.

## 6. Skill and test-record correction

The existing Phase 14 skills report says no account skill was invoked in the audit
chain. The retained conversation record shows that `ui-ux-pro-max` was loaded in an
earlier turn for the UI/UX portion. Its loading does not establish that its search
utility ran or that its recommendations were independently verified.

This continuation ran no tests, builds, type-checks, browser sessions, migrations,
or live services. Therefore, any earlier claim of same-session test execution
requires the original command/output record before it can be treated as verified.

## 7. Overall disposition

These are corrections to the audit record, not new product findings. Existing
canonical finding IDs remain stable. The audit remains **PARTIALLY COMPLETE**:
source review is selective, test output is unavailable for independent validation,
and no live database, deployment, or browser flow was exercised in this
continuation.
