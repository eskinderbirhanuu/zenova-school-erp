# NOT_MERGED — other tools' lines that were left out (and why)

These branches are **not Capy's** and were **not** merged into `main`. Each one conflicts
with the consolidated line. Nothing was overwritten; each owner should rebase onto the new
`main` and merge their own work.

### 1. `arena/3cbc5e22-zenova-school-erp` (Arena Agent, 1 commit ahead of main)
* Theme: "periods 1-7" student/teacher/parent day spine.
* Dry-run conflicts (23 files): backend `behavior`, `chat`, `parent_portal`, `student_portal`,
  `timetable`, `router.py`, `models/__init__.py`, services (`behavior_service`, `chat_service`,
  `rank_service`, `timetable_service`, `viewer_scope`); frontend parent/student/teacher
  dashboards, `today-periods-card.tsx`, `hooks/queries.ts`; mobile `i18n/index.tsx`,
  `ParentPortal.tsx`, `StudentPortal.tsx`, `TeacherPortal.tsx`.
* Owner to resolve: Arena.ai. Recommendation: rebase on new `main`; the areas overlap with
  Capy's role dashboards, so a careful manual merge is needed.

### 2. `arena/1c540f59-zenova-school-erp` (Arena Agent, 1 commit ahead of main)
* Theme: fresh-Ubuntu installer end-to-end + install guide.
* Conflicts (5 files): `backend/app/api/v1/endpoints/installer.py`, `deploy/.env.vps.example`,
  `deploy/docker-compose.vps.yml`, `deploy/install.sh`, `docs/INSTALL_FROM_ZERO.md`.
* Owner: Arena.ai.

### 3. `arena/27e7c7b8-zenova-school-erp` (Arena Review, 10 commits unique)
* Theme: review findings for `integration/2026-12-26`.
* Conflicts (3 files): `frontend/src/lib/runtime-config.ts`,
  `frontend/src/app/(library)/library/returns/page.tsx`, `mobile-app/src/theme/tokens.ts`.
* Owner: Arena.ai.

### 4. `review/particle1-2026-12-27` (particle1 review, 4 commits unique)
* Theme: independent review fixes (`NEXT_PUBLIC_API_URL` in CC frontend image, runtime-config tests).
* Conflicts (3 files): `control-center/frontend/Dockerfile`,
  `frontend/src/test/runtime-config-ws.test.ts`, `mobile-app/src/theme/tokens.ts`.
* Owner: particle1.

### 5. `feature/round3-real-school` (Freebuff/owner, 2 commits unique)
* Conflicts only in Freebuff's own notes: `docs/ai-notes/freebuff/CHANGELOG.md`, `DECISIONS.md`,
  `STATE.md`.
* Owner: Freebuff. Easy to re-apply on top of new `main`.

### 6. `feature/ui-integration-2026-12-26` (owner, 1 commit unique)
* Conflicts only in `docs/ai-notes/freebuff/STATE.md`.
* Owner: owner / Freebuff. Easy to re-apply.

### 7. Branch used by other tools — merged cleanly, branch kept
* `cc-teams/freebuff-2027-01-01` (Freebuff) was merged (clean). The branch was **not** deleted.

### 8. Local-only work (not on GitHub before this run)
Rescued to `capy/rescue-*` branches, **not merged** (see `INVENTORY.md` §2):
* `capy/rescue-zenova-main-2027-01-01` — 70 modified files from the owner's main worktree
  (`~/Pictures/ZENOVA`, branch `zenova-final`), incl. new Alembic migration
  `c4e8f2a6b9d1_registrar_identity_and_school_branding.py`, uploads endpoint, tests.
  **This one matters**: it is real unreleased feature work (school branding + registrar
  identity). Recommend reviewing and merging it soon.
* `capy/rescue-zenova-ui-2027-01-01` — uncommitted UI work on `feature/ui-integration-2026-12-26`.
* `capy/rescue-zenova-opencode-2027-01-01`, `capy/rescue-zenova-opencode-app-2027-01-01`,
  `capy/rescue-zenova-hi-2027-01-01`, `capy/rescue-cc-teams-2027-01-01`,
  `capy/rescue-zenova-audit-2027-01-01`, `capy/rescue-zenova-round2-live-2027-01-01`.
* Local-only branches pushed as `capy/rescue-local-main-2027-01-01` (26 commits),
  `capy/rescue-fix-license-activation-hmac-2027-01-01`,
  `capy/rescue-merge-arena-uiux-2027-01-01`,
  `capy/rescue-opencode-cc-license-hardening-2027-01-01`,
  `capy/rescue-opencode-mobile-app-check-2027-01-01`,
  `capy/rescue-wip-freebuff-2026-12-26-2027-01-01`,
  `capy/rescue-feature-round2-live-verify-2027-01-01`.

### 9. Remaining rescue branches — dry-run result (2027-01-01, second pass)

Dry-run merge of each remaining `capy/rescue-*` branch into the new `main`:

| branch | dry-run |
|---|---|
| `capy/rescue-cc-teams-2027-01-01` | clean (only `next-env.d.ts` + `tsconfig.json` — build artefacts, nothing worth merging) |
| `capy/rescue-local-main-2027-01-01` | clean, but **diff is empty** — the 26 commits are already in `main` by content |
| `capy/rescue-fix-license-activation-hmac-2027-01-01` | clean, but it rewrites licence HMAC verification (`license_crypto`, `license_validator`, `license-server`) — **not merged on purpose**: licence verification must not change without a reviewed decision |
| `capy/rescue-zenova-ui-2027-01-01` | conflicts in 15 files |
| `capy/rescue-wip-freebuff-2026-12-26-2027-01-01` | conflicts in 8 files |
| `capy/rescue-opencode-cc-license-hardening-2027-01-01`, `capy/rescue-zenova-opencode-2027-01-01` | conflicts in 1 / 6 files (opencode's CC licence hardening) |
| `capy/rescue-opencode-mobile-app-check-2027-01-01`, `capy/rescue-zenova-opencode-app-2027-01-01` | conflicts in 5 / 5 files |
| `capy/rescue-feature-round2-live-verify-2027-01-01`, `capy/rescue-zenova-round2-live-2027-01-01` | conflicts in 4 / 6 files |
| `capy/rescue-zenova-audit-2027-01-01`, `capy/rescue-zenova-hi-2027-01-01`, `capy/rescue-merge-arena-uiux-2027-01-01` | conflicts in 3 / 2 / 1 files |

The clean ones are not worth merging (see the notes); the rest belong to other tools' lines and
their owners should rebase them onto `main`.
