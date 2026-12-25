# Phase 4 — Product & Feature Audit (2026-10-29)

**Question:** which features actually work, which are gated/dormant, which are documented-but-absent. Evidence: source + executed tests; no runtime UI walkthrough this stage (Playwright not run — see 14).

## 1. Core modules (must never break)

| Module | Evidence | Verdict |
|---|---|---|
| Auth (login, MFA bootstrap, cookies, CSRF) | `auth.py`, `mfa-flow.tsx`, cookie session; login+MFA rate limits; CSRF token endpoint `/auth/csrf-token` | IMPLEMENTED; test-covered |
| RBAC / permissions | `permissions.py` matrix (314 lines), route deps, middleware `ROLE_PREFIXES` mirroring client access (fixed 2026-08-17) | IMPLEMENTED; verified patterns |
| Users / schools / licensing | installer flow, `licenses.py` (school_id + case-insensitive type fixed), `license_authority.py` (org-as-authority) | IMPLEMENTED |
| Audit logs | `audit_logs` flush regression tests; middleware | IMPLEMENTED |
| Notifications | `ws.py` registered + cookie-auth WS; FCM relay behind `FEATURE_PUSH` | IMPLEMENTED |

## 2. Feature modules (pluggable; flags verified in `config.py`)

| Feature | Flag | State |
|---|---|---|
| Chapa / Telebirr / Cash / Bank payments | `FEATURE_CHAPA` gates Chapa only | Implemented via `PaymentGatewayFactory`; Chapa dormant by default |
| NFC | FEATURE_NFC | Assign + attendance flows; license-gated endpoints had tz bug (fixed `e5f6a7b8c9d0` era) |
| QR | FEATURE_QR | Generate/history endpoints verified 200 with data on live stack historically |
| Library / Cafeteria / Inventory / HR / Corporate |各自的 flags | Routers + schemas present; response schemas got `from_attributes` sweep (32 fixed) — regression test `test_response_schema_from_attributes.py` guards the class |
| AI Assistant / SMS Gateway | FEATURE_* | Present as dormant modules per AGENTS.md convention ("Coming Soon" menu pattern in `use-features.ts`) |
| Push (FCM) | `FEATURE_PUSH` | Backend relay + device tokens + prefs; mobile register/unregister flows |

## 3. Role workflows (source + historical live verification)

- **Director/Admin:** dashboard, branches, users, settings — live walkthrough 2026-08-17 green (25+ endpoints 200).
- **Registrar:** student create/import/register wizard — wizard 422 fix (`useSections` enabled-gate) + import mode "View only" license gate resolved via org-authority verify.
- **Teacher:** Phase 2 APU path (subjects/roster/timetable/attendance bulk idempotent/marksheet) — 17/17 e2e historically.
- **Parent/Student:** portals 27/27 historically; ownership gate P1 implemented (`_resolve_accessible_student_ids`).
- **Finance:** invoices/payments/journal; platform commission (fixed missing `Optional` import crash).
- **Auditor:** read-only dashboards (403 enforcement verified as `PERM_001` design).

## 4. Offline/sync (the honest gap)

- Mobile: read-path caching (`useCachedResource`), attendance offline queue (`queue.ts` FIFO replay), freshness badges — implemented.
- Sync engine (mobile↔CC↔school durable sync): **NOT IMPLEMENTED** — `docs/APU_SYNC_ARCHITECTURE.md:70` declares reference-only; `sync_service.py` on CC is a receiver stub; sync-worker compose service exists but has no engine to run. **Any claim of "offline-first ERP" is currently marketing, not code.** Carry as top roadmap item (17, Stage 6).

## 5. Known broken/deferred (verified, not speculative)

1. **4 dead frontend hooks** (endpoints don't exist): `usePayroll`, `useWalletTransactions`, `useProcurementItems`, `useDeviceReviews` — still present in `queries.ts` (re-confirmed this session). If any UI mounts them, the calls 404. Finding ZEN-039 in 16.
2. **(legacy) route group** tree is gated by design (modern equivalents exist) — not a defect.
3. **APU sync cycles, real fingerprint hardware** — deferred with docs; hardware creds unavailable.

## 6. Feature completeness vs AGENTS.md matrix

Backend 624/624 and frontend 120/120 tests passed at 2026-10-10 audit round; this stage's fresh runs in 14 confirm or amend. Every feature module has: router(s) under `/api/v1/`, schema responses, tests, and a flag gate — the AGENTS.md architecture contract holds in code.
