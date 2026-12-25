# Phase 1 — Baseline & Preservation Record (2026-10-29)

**Principle:** the working tree at audit start is the user's property. Nothing was committed, stashed, discarded, staged, or reformatted.

## 1. Git baseline (measured this session)

| Item | Value |
|---|---|
| Branch | `feature/mobile-design-audit-cleanup` |
| HEAD | `ee44f8e` |
| Dirty entries at baseline lock | 223 (tracked modifications + untracked), 0 stashes |
| Files in scope (tracked) | 1,663 (per Stage A inventory; re-verified countable) |

Baseline metrics locked by pattern/count commands (evidence: shell counts, reproducible):

- **Backend:** 424 HTTP endpoint decorators + 2 WS endpoints across **57 router files**; **121 models**; **50 Alembic migrations**
- **Backend tests:** 61 test files, 263 collected test definitions
- **Frontend:** 244 page files; 16 vitest files (120 tests historically)
- **Mobile:** 30 screens
- **Control Center:** 38 endpoints; **License Server:** 23 endpoints

## 2. Migration-chain health (re-verified this session, supersedes an earlier regex artifact)

A quick regex pass first suggested "3 heads" — **that was a parsing artifact** (tuple `down_revisions` in merge migrations not handled). A corrected parse including tuples shows:

- 50 revisions, 1 root, **exactly 1 head**: `g7h8i9j0k1l2_remote_suspend_persistence`
- 1 legitimate merge migration (multi-parent) in the chain
- Conclusion: **Alembic history is healthy**; no split-head problem. (Report 09 uses this corrected fact.)

## 3. Pre-existing user changes (preserved, categorized, not modified)

Known clusters of working-tree changes observed during inspection (all left untouched; detailed delta analysis in `26_WORKING_TREE_DELTA_AUDIT.md` from the continuation stage):

- `license_authority.py` — heartbeat HMAC hardening (ZEN-033 mitigation work, uncommitted)
- `config.py` — CC production validation / `ZEN-005` mitigation work, `LOGIN_RATE_LIMIT`/`MFA_LOGIN_RATE_LIMIT` tunables
- `coreval.so/.exp`, `libcrypto-3-x64.dll` under `backend/app/licensing/` — binary artifacts from the licensing work (tracked; noted, not inspected as source)
- CI workflows (`.github/workflows/ci.yml`, `backend-ci.yml`), `ZENOVA_TWO_IP_SETUP_PLAN.md`, various endpoint/schema files — user's in-flight work

## 4. Environment inventory (read-only)

- Python available with backend deps importable (pytest runnable) — confirmed by execution in 14
- Node/npm available; `vitest` runnable in `frontend/`
- Playwright installed (E2E suite from 2026-10-08) — **not executed** this stage (requires a running stack + seeds; runtime stack bring-up was not authorized in this zero-change pass; recorded as not-executed with reason)
- No package installs, upgrades, or global config changes performed

## 5. Existing test results on record

- Stage A (2026-10-25): 715 backend / 138 frontend / 288 mobile / 27 LS / 97 CC — all passing then
- Work-state (2026-10-10): 624 backend + 117 frontend passing; later CI E2E 32/32 (2026-10-08)
- This session (2026-10-29): backend pytest + frontend vitest executed — results in report 14

## 6. Secret hygiene

`.env` family files were never opened (tooling refuses them; correct per mandate). Secret-bearing references in reports are limited to file paths and variable names (`SECRET_KEY`, `SYNC_SECRET`, `HEARTBEAT_SECRET`, `MASTER_SETUP_KEY`, FCM credentials) with no values.
