# 01 — Project Structure and Requirements (as built vs as documented)

## 1. Verified repository state

```
git rev-parse --show-toplevel   → C:/Users/john/Pictures/ZENOVA
git branch --show-current       → feature/mobile-design-audit-cleanup
git status --porcelain | wc -l  → 113 (pre-existing uncommitted work — PRESERVED)
git log --oneline -5            → ee44f8e fix(mobile): replace unicode arrows…
                                  fcb65e3 refactor(mobile): design-audit burn-down…
                                  170b172 fix(deploy): ship one shared sync secret…
                                  5be2fd8 fix(sync,license): reconnect the school…
                                  ca1e920 docs: audit series, deployment scripts…
```

The working tree already contained modified and untracked files before this audit began
(including `mobile-app/package.json`, `backend/app/…`, `deploy/…`, `graphify-out/…`).
Nothing was staged, reset, stashed or reverted.

## 2. Actual structure (first-party, tracked files)

| Path | Files | Reality on disk |
|---|---|---|
| `backend/` | 426 | FastAPI app: `app/api/v1/endpoints` (56 modules), `app/services` (59), `app/models` (90), `app/schemas` (33), `alembic/versions` (50) |
| `frontend/` | 476 | Next.js App Router: 244 `page.tsx`, 85 components, 5 hooks, `src/proxy.ts` (middleware) |
| `mobile-app/` | 97 | Expo/React Native (SDK 57, RN 0.86.2, React 19.2.3): screens, services, theme, `scripts/e2e`, `scripts/test` |
| `control-center/` | 78 | FastAPI backend (customers/licenses/updates/monitoring/partners) + Next.js frontend |
| `license-server/` | 29 | FastAPI license authority (admin + school auth, licenses, heartbeat) |
| `deploy/` | 26 | compose files (school/cc/org/three-system), nginx confs, `deploy.sh`, `install.sh`, `e2e-verify.sh` |
| `docs/` | 527 | Includes an older `docs/audit/` series and ~120 feature documents |
| `k8s/`, `nginx/`, `ci/` | 10 / 1 / 5 | Manifests and CI helpers |
| `school-erp/`, `release/`, `presentation/`, `zenova-docs/`, `graphify-out/` | — | Packaging, slides, docs mirror, knowledge graph (not application runtime) |

Notable repository hygiene: several build artefacts are committed at the root
(`zenova-backend-v5.tar`, `zenova-frontend-fe11.tar`, `zenova-images-fe11-v5.tar`, `docs.zip`,
`coreval.obj` deletion in the working tree). They inflate the repo and are not part of the
built product.

## 3. Stack (verified from manifests and imports)

| Layer | Verified version |
|---|---|
| Backend framework | FastAPI 0.115.6, SQLAlchemy 2.0, python-jose 3.3.0, passlib 1.7.4 + bcrypt 4.0.1, cryptography 44.0.0 |
| Database | PostgreSQL 16 (`psycopg2`), Alembic 1.14.1, 50 migrations, **single head `g7h8i9j0k1l2`** |
| Cache/queue | Redis 7 (`redis` client), Redis-backed rate limiting, token blacklist, license cache |
| Frontend | Next.js (App Router) + React 19, Tailwind v4, Radix/Shadcn, TanStack Query, Axios |
| Mobile | Expo SDK 57, React Native 0.86.2, expo-notifications/secure-store/font/device |
| Tests | pytest (backend/CC/LS), vitest (frontend), `node --test` (mobile), Playwright (frontend E2E, not run here) |

## 4. Intended architecture (from documentation)

`docs/ARCHITECTURE.md`, `docs/README.md`, `PROJECT_CONTEXT.md`, `AGENTS.md` describe:

1. **Three-part product**: Control Center (private, never shipped) → License Server (public
   API) → School ERP (customer, Docker images only).
2. **Two deploy-time identities** (`APP_MODE`): *school* (`/installer/school` → `/login`) and
   *org* (`/installer/super-admin` → `/super-admin/login`), enforced by `frontend/src/proxy.ts`
   and nginx `/runtime-config.js`.
3. **Core vs feature modules** with `FEATURE_<NAME>` flags (`FEATURE_CHAPA`, `FEATURE_PUSH`);
   core must never import a feature module.
4. **Multi-school tenancy** by `school_id` on every operational model; tenant enforced in
   application code (no DB RLS).
5. **Licence authority split**: License Server owns key lifecycle; Control Center mirrors
   customer/licence state; school backend enforces at runtime; offline authority is a
   signed `.lic` file plus an environment-aware grace window; remote control via heartbeat
   directives.
6. **Core rules** (docs/README §Core Rules): soft delete only; everything audited; everything
   traceable; recoverable; double-entry finance; parent/student portals cloud-only; **local
   staff become view-only outside the school network**; SUPER_ADMIN unrestricted.
7. **Password recovery is offline-first** (Super Admin → Recovery Key + 10 single-use codes),
   no dependency on email/SMS.

### Where documentation and code disagree (verified)

| # | Documentation claim | Code reality | Impact |
|---|---|---|---|
| C1 | `docs/ARCHITECTURE.md`: license validation calls the **Control Center** (`POST /api/v1/license/validate`) | Runtime validation calls the **License Server** (`license_authority_client.verify_license_remote`, `/license/school-verify`); Control Center is used only for fleet/update reporting (`control_center_service`) | Wrong mental model for operators; ZEN-019 |
| C2 | `docs/README.md` prints working demo credentials and demo licence keys | Those are seed-script artefacts; a fresh deploy has **no** admin until the installer runs with `MASTER_SETUP_KEY` + a valid SUPER_ADMIN licence (matches `docs/DRY_RUN_CHECKLIST.md` gap already noted in `AGENTS.md`) | Operators may believe a deploy is "ready" |
| C3 | `docs/MODULES.md`: "WebSocket notifications: not implemented (30 s polling)" | `backend/app/api/v1/endpoints/ws.py` exists, is registered in `router.py`, and `ws_manager.py` pushes by recipient | Stale doc |
| C4 | `docs/MODULES.md`: "Email/SMS toggle exists, no backend wiring" | Partly true: SMTP settings + `send_notification` exist; no SMTP send path is wired for user email | Still accurate enough — keep as requirement gap |
| C5 | `docs/ARCHITECTURE.md` describes `school-erp/setup-wizard` PHP flow | The live installer is the FastAPI `/installer/*` + `deploy/install.sh`; `school-erp/` is a packaging directory | Two competing install stories |
| C6 | README "Core rules" #7: local staff are view-only outside the school network | `require_inside_network()` is defined and re-exported but attached to **no route**; `TRUSTED_NETWORKS` therefore has no effect (ZEN-007) | Documented control absent |
| C7 | `docs/KNOWN_LIMITATIONS.md`: corporate models lack `school_id` | Confirmed still true (`corporate_department.py`, `corporate_employee.py`) | Known, gated by permission only |
| C8 | `PROJECT_CONTEXT.md`: "backend … 565+ tests" | Actual: **715** collected/passing tests | Docs lag the suite |
| C9 | `PROJECT_CONTEXT.md` "Known open items": tenant contextvar used by services | `TenantMiddleware` sets a contextvar; no service reads it (verified: `core/tenant.py` consumers are middleware only) | Dead layer / false sense of RLS |

## 5. Requirements extracted for acceptance criteria (used by later reports)

- **R-FIN**: every journal entry balanced (debit = credit); amounts `DECIMAL(15,2)`.
- **R-TEN**: no record of school A is readable or writable by an ordinary user of school B.
- **R-AUDIT**: every mutation writes an audit row with actor, time, IP, old/new values.
- **R-LIC**: unlicensed installs degrade to view-only for licensed features (NFC/QR/import),
  never to data loss; offline grace is environment-aware with a signed `.lic` fallback.
- **R-AUTH**: cookie-based sessions (HttpOnly), CSRF double-submit on all non-GET `/api/` calls,
  MFA for privileged roles, brute-force protection, constant-time secret comparison.
- **R-A11Y**: usable with keyboard/screen reader; WCAG 2.2 AA contrast; reduced-motion honoured.
- **R-OFFLINE**: the school ERP must keep operating without internet for the configured grace
  window; feature flags default off and never break core.

Each requirement is traced to findings in `09_BUG_REGISTER.md`.
