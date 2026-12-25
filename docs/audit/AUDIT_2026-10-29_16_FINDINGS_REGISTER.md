# Phase 15 — Consolidated Findings Register (2026-10-29)

**Sources:** this stage's reports (01–15) + preserved `67_2026-10-29_FINDINGS_ADDENDUM.md` (ZEN-036…038) + historical register (`09_BUG_REGISTER.md`, `27_BUG_REGISTER_ADDENDUM.md`, ZEN-001…035 + D-4 + A11Y/SEC/INF/API/REL/DB/FORM IDs introduced this stage). Confidence: HIGH = source-verified; MED = pattern-verified; historical-fixed = verified present in current code.

## Severity legend

P0 = data loss/security breach; P1 = broken core flow; P2 = degraded UX/correctness under conditions; LOW/INFO = hygiene.

## New findings this stage (2026-10-29 package)

| ID | Sev | Confidence | Finding | Where | Fix direction |
|---|---|---|---|---|---|
| ZEN-039 | P2 | HIGH | 4 dead frontend hooks call non-existent endpoints: `usePayroll` (`/payroll` vs backend `/payroll-runs`), `useWalletTransactions` (`/wallet/transactions` vs `/wallet/{id}/transactions`), `useProcurementItems`, `useDeviceReviews` (no endpoints) | `frontend/src/hooks/queries.ts` | Remove hooks or implement endpoints; add contract test |
| API-1 | P2 | HIGH | Dual pagination envelope (plain array vs `{items:[...]}`) — 21-hook `unwrapPaginated` is a workaround; new endpoints can silently break lists | `use-api.ts`, endpoints | Standardize envelope + response-model test |
| API-2 | — | — | alias of ZEN-039 (kept for cross-ref) | — | — |
| SEC-1 / DB-1 | P1 | HIGH | Tenant isolation relies on app-layer `school_id` scoping only (no RLS); one unscoped query leaks cross-school data | services/models | Scoping test harness; consider RLS for CC-hosted multi-tenant DB |
| SEC-2 | P2 | HIGH | No dependency-audit or secret-scanning in CI | `.github/workflows/*` | pip-audit + npm audit + gitleaks jobs |
| SEC-3 | LOW | HIGH | Heartbeat accepted without HMAC when `SYNC_SECRET` unset | `license_authority.py:79-120` | Startup validation: require secret in prod mode |
| SEC-4 | LOW | HIGH | License/heartbeat proxied over internal plain HTTP (self-signed TLS workaround) | `deploy/nginx.conf` | Pin to internal network/loopback; document |
| SEC-5 | LOW | HIGH | Shared login rate-limit bucket (5/300s/IP) across login+MFA routes | limiter config | Per-route buckets in prod tuning |
| SEC-6 | INFO | MED | License `coreval` binaries unauditable | `backend/app/licensing/` | Publish hashes/provenance in release notes |
| FORM-1 | P2 | HIGH | Bulk import expects RAW LIST payload, undocumented; `{students:[...]}` → confusing 422 | `students.py` | Accept both / document in API.md |
| FORM-2 | LOW | HIGH | No client-side schema validation layer; server-only errors | frontend forms | Optional zod layer; UX only |
| FORM-3 | LOW | MED | File inputs lack MIME/size pre-validation; server limits undocumented | import surfaces | Add limits + docs |
| FORM-4 | LOW | HIGH | `ZENOVA_LICENSE_SERVER`↔`LICENSE_SERVER_URL` dual-name env footgun (bridged in compose only) | compose + `config.py` | Single canonical name |
| FORM-5 | INFO | HIGH | Shared rate-limit bucket affects CI/browser test runs | ops | Documented workflow env overrides |
| A11Y-1 | P2 | HIGH | No automated accessibility tests (no axe anywhere) | test suites | jest-axe/Playwright axe pass |
| A11Y-2 | P2 | MED | Placeholder-as-label in legacy pages (migrated set is fine) | legacy route pages | Label audit pass |
| A11Y-3 | LOW | MED | No `aria-live` on async toasts/feed widgets | dashboard widgets | Add polite live regions |
| A11Y-4 | LOW | MED | MFA backup-codes dialog lacks guaranteed focus trap | `mfa-flow.tsx` | Focus trap util |
| A11Y-5 | INFO | MED | Web-side palette contrast not systematically verified (mobile layer is enforced) | Tailwind config | Contrast audit |
| INF-1 / REL-2 | P1 | HIGH | DHCP backend IP drift → nginx 502 until manual reload (repeated dry-run incident) | `deploy/nginx.conf` + ops | Static lease or compose-DNS upstream |
| INF-2 | LOW | HIGH | `nginx.cc.conf` lacks CSP/header parity | `deploy/nginx.cc.conf` | Port school nginx header set |
| INF-3 | LOW | HIGH | Legacy `school-erp/` compose + PHP setup wizard contradict deploy model | `school-erp/` | Archive |
| INF-4 | LOW | HIGH | `docker load` tag replacement doesn't recreate containers; no post-deploy image-id check in scripts | deploy scripts | Add inspect verification step |
| INF-5 | INFO | HIGH | No centralized monitoring/alerting | infra | Uptime probe + log shipping later |
| REL-1 | P2 | HIGH | First-start license cloud fallback ~6-10s; healthcheck start_period parity between stacks must hold | compose | Verify CC compose parity |
| REL-3 | LOW | HIGH | Manual `.next/static` copy into standalone required after rebuild; known 404/empty-shell outage mode | build pipeline | Script the copy step |
| REL-4 | LOW | HIGH | Redis restart clears rate-limit + license cache (documented recovery; acceptable at school scale) | ops | Accept + runbook |

## Preserved new findings from continuation stage (67_, unchanged)

| ID | Sev | Finding |
|---|---|---|
| ZEN-036 | LOW | Source-level (see 67 for full evidence; preserved verbatim) |
| ZEN-037 | MEDIUM | Source-level (see 67) |
| ZEN-038 | LOW | Source-level (see 67) |
| ZEN-034 | — | REVALIDATED — historical claim stale; current `App.tsx:146-149` + `StaffDashboardScreen.tsx:48-53` both call `staffLogout()` on 401/403 (no defect) |

## Historical register (status confirmed current)

- ZEN-001…035 and D-4: preserved in `09_BUG_REGISTER.md` / `27_BUG_REGISTER_ADDENDUM.md`; all P0s historically fixed; spot-checks this chain found no regressions in the fixed classes (`from_attributes` sweep, route-order guard, tz-aware license checks, `func` import, `max_users` type, `motto` removal, installer PUBLIC_ROUTES).
- APU gaps: R5 CLOSED; all other APU gaps CLOSED per work-state; sync engine explicitly NOT implemented (05/11/17).

## Counts (this register)

New this stage: 1×P1-class pair (SEC-1/DB-1, INF-1/REL-2 counted once each → 2 P1), 5×P2 (ZEN-039, API-1, SEC-2, FORM-1, A11Y-1), 9×LOW, 3×INFO. Preserved: ZEN-036 (LOW), ZEN-037 (MEDIUM), ZEN-038 (LOW). No P0 found this stage.
