# ZENOVA Mobile v2.0 — repository understanding (Phase 0)

Branch `mobile-v2/capy-2027-01-01`, cut from `capy/role-dashboards-2026-12-31`
(`f69fd97`), which is a descendant of `capy/mobile-pro-2026-12-31` (`472e968`)
and therefore carries the newest mobile code in the repository. The prompt's
first choice, `integration/capy-mobile-*`, does not exist
(`git branch -r | grep -E "integration|mobile"` lists only
`integration/2026-12-26`, `integration/capy-licence-2026-12-30`,
`capy/mobile-pro-2026-12-31`, `capy/i18n-ti-mobile`,
`feature/mobile-design-audit-cleanup`, `mobile-ui/freebuff-2026-12-29`).

## 1. Request path (code → Control Center → school server)

1. `mobile-app/src/services/resolve.ts` — `POST {CONTROL_CENTER}/api/v1/public/schools/resolve`
   with the school code. Returns name, code, `api_url`, `local_url`, branding
   (logo, colours, tagline), features, `license_status`, `locked`, `lock_message`.
2. `mobile-app/src/services/config.ts` — `GET {CONTROL_CENTER}/api/v1/public/config`
   (`minimum_version`, `maintenance_mode`, remote flags). Non-blocking: a failure
   falls back to bundled defaults.
3. `mobile-app/src/services/storage.ts` — school branding is cached per school
   under namespaced SecureStore keys (`zenova.cache.*`); the resolved school and
   the session survive a Control Center outage.
4. Login: `mobile-app/src/services/auth.ts` → `POST {school api_url}/api/v1/auth/login`
   (cookie/token), MFA through `/api/v1/auth/mfa/login`; the role comes back from
   the server.
5. `mobile-app/src/services/roleRouting.ts` — roles routed into an experience are
   **TEACHER, PARENT, STUDENT, DIRECTOR**; every other role gets the "use the web
   portal" state. `COMMON_PORTALS` (announcements, notifications, security) are
   open to any signed-in user.

## 2. Licence lock

- `resolve` carries `license_status` / `locked` / `lock_message`; locked schools
  render `SchoolLockedScreen` **before** login, with translated copy per status
  (only a server message that differs from the default is shown).
- Mid-session: the school backend answers a licence-gated call with **403**
  (`PERM_001`-style detail, e.g. "View only mode. Cannot use import without a
  valid license"). `mobile-app/src/services/api.ts` maps that onto
  `SchoolLockedError`; the app keeps the session and queued marks and offers
  *Try again*, which re-resolves.
- Server-side only (never re-implemented in the app): signature verification,
  hardware fingerprint, 45-day offline grace, heartbeat. The app holds no licence
  keys and does no signature checks.

## 3. Cloud vs local, offline queue

- Teachers probe `local_url` `/api/v1/health/live` (~2 s) → else cloud → else the
  offline queue. Parents and students are cloud only.
- Queue (`src/services/queue.ts`, `queueBackoff.ts`): FIFO, per-school namespaced,
  idempotency key per submitted record, exponential backoff, one flush at a time.
  The attendance window (08:00–10:00 Ethiopian time) is enforced **server-side**;
  a 403 from it surfaces as a plain "outside the window" message, not a silent
  drop.

## 4. Languages

`src/i18n/index.tsx` holds four dictionaries — `en`, `am`, `om`, `ti` — each with
**338 keys** today; `am`, `om` and `ti` are typed `typeof en`, so a missing key is
a compile error. Ethiopian calendar conversion lives in
`src/lib/ethiopian-date.ts` (used for am/ti dates).

## 5. Push

Push tokens are registered through `src/services/push.ts` against the school
server. There is no per-school `google-services.json` requirement in the app
code; the multi-school problem (one Firebase project for one store app, a
school-scoped relay) is recorded in `DECISIONS.md` (D-004) and `ROADMAP.md`.

## 6. Verification today (baseline, measured on this branch before v2 work)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` (mobile-app) | exit 0 |
| `npm test` (node:test unit suite) | **515 pass / 0 fail** |
| `node scripts/audit-design.mjs` | **0 findings**, no rule over baseline |
| Backend `pytest -q` | 1402 pass / 6 fail / 5 skip (the 6 are cp1252 file-read and backup-restore environment failures) |
| Android release APK | built (1.0.0 → 1.1.0); v2.0.0 not yet built |
| Expo / RN | expo 57.0.16, react 19.2.3, react-native 0.86.2 |

## 7. What already exists vs what v2 adds

Exists (verified in code): school resolve + config + lock screen, MFA, offline
queue, role routing for TEACHER/PARENT/STUDENT/DIRECTOR, four-language i18n,
theme tokens with dark/light, design audit, periods/behaviour/chat/rank spine
services (`src/services/spine.ts`), ID card QR, report cards, chat, behaviour,
director portal.

Added by this branch (the role-dashboard pass): director dashboard, student ID
card, report cards, behaviour feed, chat, parent attendance note, E.C. date on
the director hero.

Still to build for v2.0.0 (tracked in `FEATURE_MATRIX.md`): screens listed in §5
of the brief that are still stubs or absent (student documents, assignment
submission, teacher marksheet entry, settings/data-saver, partner sheet rules,
Expo Go degradation, EAS dev build) and the multi-school audit harness (§7).

## 8. Backend facts the app depends on

- `GET /api/v1/student-portal/dashboard|id-card|finance|documents`
- `GET /api/v1/parent-portal/dashboard|invoices|teachers|profile`, `POST /parent-portal/payments|attendance-comment`
- `GET /api/v1/timetable/today`, `/attendance/summary`, `/behavior/records`, `/chat/threads`, `/events/upcoming`
- `GET /api/v1/director/{overview,behavior-summary,gradebook-status,at-risk-students,staff-duty,enrollment-trend,activity}`
- `GET /api/v1/report-cards`, `/report-cards/{id}` (scoped by the viewer)
- `POST /api/v1/behavior/records` (staff only)
