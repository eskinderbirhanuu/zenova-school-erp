# False Positives, Overstatements and Superseded Claims

Every item below was asserted somewhere in the previous audit corpus and does **not** hold against the
current tree, or holds in a materially weaker form than stated.

## 1. Findings that are not findings

| Claim | Source | Verdict | Why |
|---|---|---|---|
| ZEN-039: four hooks call non-existent endpoints (`/payroll` vs `/payroll-runs`, `/wallet/transactions` vs `/wallet/{id}/transactions`, procurement, device reviews) | `AUDIT_2026-10-29_16` | **FALSE POSITIVE — withdrawn** | `queries.ts:976` delegates to `financeService.payroll.list`; `api.ts:280,282` calls `/payroll-runs`, declared at `finance.py:390`. `queries.ts:984` → `api.ts:296` `/wallet/my/transactions`, declared at `finance.py:273` (static route precedes the parameterized sibling at `:315`). Procurement uses real `/purchase-requests` / `/purchase-orders`. Device reviews call `/licenses/device-changes`, declared at `licenses.py:81`. |
| ZEN-002 "still open" (route shadowed) | `27_BUG_REGISTER_ADDENDUM` §3 | **STALE** | Current file declares the static route first; the whole 293-static-route scan reports zero shadowing. |
| ZEN-001 / ZEN-003 "still open" | same | **STALE** | Correct order in `students.py` and `teachers.py`; scan confirms. |
| ZEN-034 "staff token valid indefinitely" | `26_WORKING_TREE_DELTA_AUDIT` §4 | **OVERSTATED** (already downgraded) | Token is a JWT that expires server-side. Real residual: it is not deleted on a rejected verify. |
| "The system has no server-state caching / React Query" | Stage B discovery | **FALSE** | TanStack Query is installed and used with `staleTime: 30_000` in `use-api.ts:52`. |
| "Next.js 15" | Stage B discovery | **STALE** | `frontend/package.json` declares `next: 16.2.9`. |
| "Alembic has 3 heads" | earlier same-day run | **FALSE — regex artifact** | 50 revisions, 1 root, 1 head `g7h8i9j0k1l2`; merge migrations express parents as `down_revisions` tuples. |
| "38 canonical findings" | Stage B index | **ARITHMETIC ERROR** | 27 + 6 + 3 = 36. |
| "All 18 Stage-B reports were complete when the index was written" | Stage B index | **UNTRUE at the time** | `16A` documented reports 14–17 missing on first check. They now exist. |
| "ZEN-033 heartbeat is unauthenticated in production" | Stage A framing | **SUPERSEDED** | Production now 503s on empty or placeholder secret; startup validation refuses placeholders. |
| "ZEN-007 view-only control is never wired" | Stage A, repeated in `27` | **SUPERSEDED** | The check moved into the authenticated path (`auth_deps.py`, `permissions.py:232`), which is why a per-route grep still finds no consumer. |
| "ZEN-018 corporate models are an unfixed isolation defect" | Stage A | **DISPUTED — closed by decision** | Platform-scoped by product design; role gate is the isolation boundary and is pinned by 14 tests. Calling it a defect misstates the requirement. |
| "ZEN-012/015/016/017/011/019/014/010 are open" | various | **FIXED** | See `02_VERIFIED_FINDINGS.md` for the exact evidence lines. |

## 2. Claims that are directionally right but must be restated

| Claim | Correction |
|---|---|
| "Two pagination envelopes" (API-1) | True, but it is a *contract inconsistency*, not a runtime break: 27 call sites normalise it. New endpoints can still silently break lists — keep as P2 contract risk. |
| "Tenant isolation has no RLS" (SEC-1) | True. It does **not** follow that cross-tenant leakage is demonstrated; no such read was reproduced. Risk framing must stay "one unscoped query away", not "isolation is broken". |
| "No accessibility tests" (A11Y-1) | True of axe. A **static source scan** (`formLabelAssociation.test.ts`) does enforce label association on 12 screens; say "no rendered-DOM accessibility test", not "no accessibility testing". |
| "No dependency scanning" (SEC-2) | True of CI. Dependencies are version-pinned in `requirements.txt`; the gap is automated advisory/secret scanning, not unpinned supply chain. |
| "Heartbeat accepted without HMAC" (SEC-3) | Only outside production, and only when `SYNC_SECRET` is empty — production refuses. Severity LOW/operational, not an auth bypass. |
| "ZEN-020 is resolved" | Partially mitigated: 60/min limit added, but responses still disclose registration and school name. |
| "Backend tests are 715 / 834 / 836" | All three were true at different times. Current measured total: **836 passed, exit 0**. |

## 3. Audit-artifact defects (not product defects)

- The 2026-10-26 baseline index references **7 reports that were never delivered** (ZEN-035); conclusions
  in that index have no backing evidence and must not be cited.
- Finding IDs `ZEN-025`…`ZEN-027` were reused by three documents with different meanings; the addendum's
  collision table is authoritative.
- The Stage-B index claimed coverage it did not have. `16A` is the correction of record.

## 4. What survives as genuine open risk

ZEN-006 (open registration), ZEN-013 (non-atomic limiter), ZEN-020 (card enumeration/disclosure),
ZEN-021 (feature-flag coverage), ZEN-031/032 (LS lifecycle + deprecated test API), ZEN-036/037/038
(Control Center credential mode and heartbeat verification), plus SEC-1/SEC-2, API-1, FORM-1/FORM-4,
A11Y-1..4 and the INF/REL operational items. None is P0.
