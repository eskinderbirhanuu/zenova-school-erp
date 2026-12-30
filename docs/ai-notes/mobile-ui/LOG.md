# LOG (append only)

## 2026-12-29
- Read the three attached documents (full prompt with skills, partner-strip prompt, reference HTML).
- Created own worktree + branch `mobile-ui/freebuff-2026-12-29` from `origin/capy/portals-i18n-2026-12-27` (`ba462ec`).
- PHASE S: cloned expo/skills, vercel-labs/agent-skills, callstackincubator/agent-skills, anthropics/skills, obra/superpowers (pinned SHAs in skills/SOURCES.md). Read priority-A skills; 7 requested skills not present (recorded NOT FOUND).
- Wrote skills/SOURCES.md, skills/DIGESTS.md, skills/UI_RULES.md, skills/EXAM.md; committed the reference HTML.
- Baseline in worktree: `tsc --noEmit` exit 0; `npm test` 438 pass / 0 fail; `audit-design.mjs` 0 findings. (node_modules copied from the main checkout after `npm ci` exceeded 5 min on this network.)
- Started Expo web on port 24123 at base commit for BEFORE screenshots.
- Built tokens (`control`, `motion.fade`), UI kit (11 components), `PartnerStrip` (rewritten PartnerTicker), `SchoolQrScanner` + `parseSchoolQrPayload`, extended `services/partners.ts` (validation, hide-for-today, visibility rules, cached fallback), `i18n` `om` + new keys, redesigned `SchoolSelectScreen`, `LoginScreen`, `HomeScreen`.
- Extended RN test stub (`Animated`, `Image`, `AppState`, `Keyboard`, `Modal`, `useWindowDimensions`, `Linking`); fixed stub bug: AppState listener now receives the state string.
- New tests: ui-kit (7), PartnerTicker (10), partnerRules (8), qrPayload (+3), SchoolSelectScreen (10), LoginScreen (5). Full suite 482/482; tsc clean; audit-design --strict 0 findings.
- Existing `partners.test.ts` expected the bundled fallback to be cached too — restored in `fromCacheOrFallback()`.
- BEFORE screenshots (6) from detached base worktree at `f1e70d8` on port 24125. First AFTER run on port 24123 served a stale base bundle; restarted a fresh server (24127) and re-captured AFTER (18 files, 0 warnings). Compacted the strip after the first visual review and re-captured.
- Oromo: added 50 more keys (all redesigned screens covered; 0 English fallback on those screens). 205 base keys still fall back to English.
- Control Center: public `/public/partners` filtering + `show_to_students`, admin CRUD `/partners` (owner/admin + sales), audit, atomic write, `partners.json` document shape, `PERM_PARTNERS_MANAGE` + `can_manage_partners`; `tests/test_partners_admin.py` (12). CC full suite 212 passed.
- Wrote FINAL_REPORT.md, TODO_NEXT.md, MUST_DO_BY_OWNER.md, STATE.md (rewritten), docs/ui/mobile-2026-12-29/REVIEW.md.

- Second pass (2026-12-29): redesigned MFA, UpdateRequired, StaffLogin, StaffDashboard, PortalScreen, Announcements, Notifications, Security, QrScan, BackupCodesGrid; `om` 80 to 167 keys; Control Center `/partners` page + Sidebar; full mobile suite 482/482, tsc 0, audit 0; CC frontend tsc 0.

## 2026-12-30
- Read the newest capy line on git (`capy/final-2026-12-30`, `integration/capy-licence-2026-12-30`, `capy/i18n-ti-mobile`): 184 commits after `ba462ec` — Tigrinya for frontend/CC/mobile, full base `om`, docs/audit/simulation.
- Merged `origin/capy/final-2026-12-30` into `mobile-ui/freebuff-2026-12-29`; 6 conflicts resolved (i18n dictionary, LoginScreen, SecurityScreen, ethiopicFont, REVIEW_AM.csv, REVIEW_OM.csv). `LanguageSwitch` now has 4 options (አማ | EN | OM | ትግ); 22 redesign keys added to `en/am/om/ti`; 22 `ti` rows appended to `docs/i18n/REVIEW_TI.csv` (NEEDS_REVIEW).
- Added ZENOVA's own announcement bar (D13): CC `/public/config` announcement block + `remote_config.json` default, mobile `AnnouncementBar` above the partner strip on school-select/login/home, config helpers, tests (`AnnouncementBar.test.tsx`, `config.test.ts` +3), CC test `test_public_config_serves_a_sanitized_zenova_announcement`.
- Checks: mobile `tsc` (app + tests) 0; `audit-design --strict` 0 findings; mobile suite **490 pass / 0 fail**; CC backend suite **213 passed**; CC frontend `tsc` 0; school frontend `tsc` 0.
