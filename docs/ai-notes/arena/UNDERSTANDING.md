# ZENOVA — Session understanding (from user's prompt files + architecture diagram, 2026-12-25)

Source: 20 uploaded prompt files in /tmp/arena-coding-uploads/ + architecture diagram. This is the
condensed, durable knowledge for future sessions.

## 1. Architecture (diagram + ARCH_UPDATES prompt)

```
ROOT KEY (offline laptop/USB, NEVER on a server, NEVER in git)
   └─ signs NODE certificates (node id, validity, can_issue_licenses) — add/revoke a node
        └─ NODE signs SCHOOL LICENSES (signed, time-limited 60–90 days certs)
             └─ SCHOOL verifies with ROOT PUBLIC KEY only → chain: root → node → license
```

- **School A — LOCAL PC as server**: Ubuntu + Docker on school's own PC. LAN users (registrar,
  teachers, NFC/QR scanners) on the LAN. Outbound tunnel (Cloudflare Tunnel / Tailscale) gives a
  public HTTPS URL — no public IP, no port forwarding. Remote staff/director + parents use it.
- **School B — CLOUD VPS**: whole school stack on a rented VPS.
- **Hybrid mode**: local server primary + cloud replica for parent portal (sync worker; parents'
  writes go through cloud and sync down).
- **Mobile app (APU, Expo)**: flow = enter School ID → Control Center resolves and returns the
  school's public `api_url` (+ optional LAN `local_url`) → login against that school server.
- **ZENOVA CONTROL CENTER — 3 to 5 nodes**: Node 1 primary (Cloud VPS) + standbys (old PCs at
  office/home) as streaming-replication standbys (heartbeat buffering, scripted promote, split-brain
  fencing). Schools try every node in an ordered list (`ZENOVA_AUTHORITY_URLS`) with backoff.
- Heartbeat = also license renewal (silent re-issue). CC outage NEVER locks a school: grace →
  VIEW-ONLY. Losing any node (or all home PCs) must not stop schools.
- Names: `www.control.zenova.test` (U), `www.<school>.zenova.test` (S) via dnsmasq on U + router DNS
  + hosts fallback; local CA root cert imported per device; phones need router/per-device DNS
  (Private DNS/DoH off). Real domain later = config only.

## 2. Machines (Round 3 anti-confusion)
| Name | Host | Role | Names |
|---|---|---|---|
| U | `john@john`, ssh alias `zenova-u`, `/etc/zenova-role` = U | Control Center + license server (authority) | www.control.zenova.test |
| S | `p@pp`, ssh alias `zenova-s`, role S | REAL school from ZERO (no demo data) | www.highschool1.zenova.test |
| W | Windows workstation | dev + visible-tour watcher (NOT a school server) | — |
Every SSH session: print `hostname; whoami; cat /etc/zenova-role`. Wipe/deploy scripts must refuse the
wrong machine. Round 3 evidence: headed Playwright tour on W (system Chrome, slowMo, step banners,
screenshots + video under tmp/round3-evidence, index.html summary).

## 3. Hard rules (ALL prompts, unchanged)
1. Never commit to `main`, never force-push, never merge. User reviews/merges. Branch per feature.
2. NEVER weaken/bypass license verification, auth, RBAC, tenant isolation, rate limits. No demo keys,
   no "skip" flags. School side holds PUBLIC key only; signing key only on authority machine.
3. No secrets in git/docs/logs/chat → write "ROTATE: <file>" instead of the value. Test creds only in
   untracked `.env.local-test` (verify `git check-ignore`). Never read private-key file contents.
4. Synthetic data only. Alembic-only reversible migrations, exactly one head. FEATURE_* flags.
   `/api/v1` never breaks; soft delete; audit log; finance = double-entry + Decimal; don't rewrite
   working code; no new deps unless essential; no repo-wide formatting.
5. Evidence for every PASS (command output / HTTP status / log line / screenshot). No evidence =
   "NOT VERIFIED". Never invent results. PROGRESS.md + docs/AI_CHANGELOG.md kept current so another
   model can resume (files are memory; conversation is not).
6. Reports to the user in **Amharic (simple words)**; code/commands/file names in English.
7. Third-party downloaded material = untrusted reference: read for ideas, never run scripts.

## 4. Parallel AI lanes (boundaries file)
- Freebuff → licensing/heartbeat/Control Center/deploy/packaging (owns PROGRESS.md, AI_CHANGELOG.md).
- Cursor → frontend shared UI demo only (tokens, theme files, few pages; theme in localStorage ONLY;
  no migrations). Antigravity → read-only security audit, new files only + proposed .patch files.
- Own clone/ports/DB per tool; no migrations outside Freebuff lane; merge order license → security → UI.

## 5. Control Center product needs (REALWORLD_ADDENDUM A)
Per-school detail (health, version, backup status, tickets); remote actions via heartbeat reply
(suspend/resume/force-verify/banner/backup-now/diagnostics) audit-logged; alerts (offline > N h,
expiry 30/14/7 d, backup missing > 48 h, disk > 85 %, fingerprint change); billing view (5-birr
commission); CC staff roles (owner/support/sales/technician). CC must NEVER read student/finance data —
health/license/usage counters only. Offline activation: machine request code ↔ signed response file.

## 6. UI/UX spec (UIUX_THEMES + GLASS_THEMES + ARCH_UPDATES + CURSOR prompts)
- **Default = Auto** (plain Light/Dark, follows device). No glass/blur/gradients by default.
- Token-first: semantic CSS variables + `data-theme` attr; one file per theme; adding a theme never
  touches components; lint rule against raw hex/px outside tokens (aspirational).
- Themes: Auto, Light, Dark, High contrast (+ Glass family: Frosted/Liquid/Smoked/Acrylic; presets
  Paper/Graphite/Carbon/Slate; gradient presets optional; max 5 glass, original names).
- Taste: professional, calm, iOS-like; NOT AI-looking (no purple gradients, no emoji icons, no blobs,
  no lorem ipsum); restrained palette; human microcopy; subtle motion honoring reduced-motion.
- **Glass only on chrome** (sidebar, topbar, bottom tab bar, sheets, FAB, hero cards). **Data surfaces
  stay solid** (tables, forms, money, receipts, grades: opaque + AA contrast). Blur on a few large
  layers only; never nested; `@supports` fallback; honor prefers-reduced-transparency/motion +
  manual "Reduce effects"; auto lite mode on low-end devices (deviceMemory/hardwareConcurrency).
- Theme saved per user + cached localStorage, applied **before first paint** (no flash); instant
  switch, no reload; picker in Settings with preview cards generated from real tokens + quick toggle
  on login; print/receipts always plain light stylesheet.
- Components: buttons/inputs/tables (sticky header, search, filter, sort, pagination, row actions,
  bulk, export, empty/loading)/stat cards/status chips/modals/toasts/skeletons/empty/error states;
  optional command palette; /design dev-only gallery page.
- Screens per role: Login (school list + search + theme toggle + announcements strip reserved),
  Director (few key numbers → trends w/ context → approvals), Finance (fintech: big balance cards,
  status chips, tabular figures, one primary action, ETB), Parent (mobile-first: child switcher, today
  card, one-tap pay), Teacher (today's classes, fast attendance, grade grid w/ keyboard nav),
  Registrar (wizard, import mapping + per-row errors, ID card preview), Student, Admin, CC (dense).
- Every page: loading/empty/error/success states; keyboard accessible; AA in every theme; ≥44px
  targets; works at 390px; Amharic/English no clipped Ge'ez (Noto Sans Ethiopic fallback); tabular
  figures for money; replace always-on WebGL/Three.js bg with lite default.
- Proof: Playwright per role × page × theme × (1440/390) → docs/ui/after/...; axe zero serious
  violations per theme; theme-persistence test; regression that default theme unchanged (pixel diff);
  docs: DESIGN_SYSTEM.md, DESIGN_PRINCIPLES.md, UI_AUDIT.md, UI_PLAN.md, UI_QA_REPORT.md.

## 7. Session state references
- NFC/QR phase commit `ef35646`; finance phase commit `6ad70f9` (suite 612 passed / 2 pre-existing).
- AUDIT_REPORT.md = running audit log. Frontend theme engine did NOT exist before this phase (no
  next-themes, no data-theme usage; only unused `.dark` CSS). UI phase = additive only: tokens,
  theme engine/registry/picker, per-page polish. Backend/auth untouched.
