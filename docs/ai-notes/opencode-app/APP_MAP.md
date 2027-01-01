# APP_MAP — ZENOVA mobile app (Expo SDK 57, RN 0.86, React 19) — 2026-12-26

Source: `mobile-app/` in worktree, branch `opencode/mobile-app-check` @ base `e542c15`.

## Shape / navigation (App.tsx stage machine)
- One root component, no navigator library. Stages: `booting → school → login → mfa → home → portal | update | staffLogin → staffDashboard`.
- Roles routed on `HomeScreen` via `roleRouting.ts`: supported roles TEACHER, PARENT, STUDENT (case-insensitive); all roles also get common portals `announcements`, `notifications`, `security` (MFA). Others are refused client-side (mirrors backend).
- Portals: `ParentPortal` (dashboard, invoices, receipts, pay), `StudentPortal` (dashboard, finance, documents, assignments, exams), `TeacherPortal` (tabs: subjects, roster, timetable, attendance, marksheet, QR scan), `AnnouncementsScreen`, `NotificationsScreen` (notifications + messages), `SecurityScreen` (MFA enable/verify/disable/recovery), `QrScanScreen` (expo-camera).
- Zenova staff flow (separate from school): `StaffLoginScreen` → `StaffDashboardScreen` (fleet metrics + schools list) using Control Center staff JWT.
- Boot: load CC URL override; read stored schoolUrl/token/branding; `fetchRemoteConfig()` (`GET {CC}/api/v1/public/config`): `maintenance_mode` or `APP_VERSION(1.0.0) < minimum_version` → `update`; stored token → `validateSession()` (`GET /auth/me`, binds user id + role name); `SessionExpiredError` → clear → login; other error → home (offline-first); stored URL → login; stored staff token → verify → staffDashboard; else school picker. `SchoolSelectScreen` callbacks: manual URL, search result, or resolved school.

## Finding the server
1. Build-time `EXPO_PUBLIC_CONTROL_CENTER_URL` or runtime override stored at `zenova.controlCenterUrl` (SchoolSelect "Advanced settings", `config/app.ts`).
2. School code → `POST {CC}/api/v1/public/schools/resolve {code}` (8 s timeout) → `{found, school{name,domain,code,api_url,local_url,local_url_label,branding{logo_url,primary_color,secondary_color,accent_color,tagline},features,license_status,locked,lock_message}}`.
3. `pickBaseUrl`: candidates = [stored per-school override `zenova.localUrl.<code>`, `local_url`], each health-probed `GET {candidate}/api/v1/health/live` (2 s); first OK wins, else `api_url`. Manual entry = `https://<typed host>`.
4. School search: `GET {CC}/api/v1/public/schools?search=` → `{schools:[{name,domain,code}]}`; selecting a result opens `https://<domain>` directly (no resolve, no lock check).
5. **Licence lock at resolve only**: if `school.locked` true, `SchoolSelectScreen` shows `lock_message` or i18n `schoolLocked` and refuses to continue. Resolve is NOT repeated on boot/login, manual/search selection has no lock check.

## Auth / session storage
- Storage: SecureStore on native, localStorage on web, keys `zenova.schoolUrl`, `zenova.accessToken`, `zenova.refreshToken`, `zenova.schoolBranding`, `zenova.session.v2`, `zenova.localUrl.<code>`, `zenova.controlCenterUrl`, `zenova.staffToken`, account cache `zenova.scoped.v2.<school>.<user>.<key>`.
- Login `POST /api/v1/auth/login {email|employee_id, password}`: tokens taken from `Set-Cookie access_token/refresh_token` (`extractCookie`); response may carry `mfa_required` / `mfa_setup_required` + `mfa_token` → stage `mfa`.
- MFA: bootstrap `POST /auth/mfa/bootstrap/setup {mfa_token}` → `{secret, qr_code_url}`; `POST /auth/mfa/bootstrap/verify {mfa_token, code}` → backup codes; normal `POST /auth/mfa/login {mfa_token, mfa_code}`.
- Refresh: `POST /api/v1/auth/refresh {refresh_token}` (single-flight in auth.ts); `apiGet/apiSend` on 401 call `refreshSession`, retry once, else `SessionExpiredError` → app calls `onSessionExpired` → sign out. `validateSession` = `GET /auth/me` and checks `id` matches stored snapshot and `role_name`.
- Logout: best-effort `POST /api/v1/auth/logout` with Bearer + CSRF; clears local session.
- Client (`services/api.ts`): base `${schoolUrl}/api/v1`; `Authorization: Bearer`; mutations fetch `GET /api/v1/auth/csrf-token`, send `X-CSRF-Token` header + `Cookie: csrf_token=...` (1 h cache); `apiGet` non-OK throws `ApiError("Request failed (N)", N)` — **does not parse error body**; `apiSend` throws `ApiError(detail, N, code)` when `detail` is a string.

## Endpoints the app calls
| Area | Method + path (under `${school}/api/v1`) | Fields / notes |
|---|---|---|
| Auth | POST `/auth/login`; POST `/auth/refresh`; POST `/auth/logout`; GET `/auth/me`; GET `/auth/csrf-token` | login `{email or employee_id, password}`; me `{id, role_name, roles, mfa_enabled}`; tokens from cookies |
| MFA | POST `/auth/mfa/login {mfa_token,mfa_code}`; POST `/auth/mfa/bootstrap/setup`, `/bootstrap/verify`; POST `/auth/mfa/setup`; `/auth/mfa/verify {code}`; `/auth/mfa/disable {password}`; `/auth/mfa/backup-codes` | setup → `{secret, qr_code_url}`; verify/backup → `{backup_codes}` |
| Parent | GET `/parent-portal/dashboard`; GET `/parent-payments/dashboard`, `/invoices`, `/receipts`; POST `/parent-portal/payments {invoice_id, amount, payment_method:"cash", payment_date}` | expects children, grades, fees; invoices/receipts arrays |
| Student | GET `/student-portal/dashboard`, `/finance`, `/documents`; GET `/assignments`; GET `/exams` | arrays/objects as typed in `student.ts` |
| Teacher | GET `/teachers/me/subjects`; GET `/teachers/me/students?section_id&subject_id`; GET `/timetable/by-teacher`; GET `/attendance?date&section_id` (paginated `{items,total,page,page_size,total_pages}`); POST `/attendance/bulk` (array, `X-Idempotency-Key`); PATCH `/attendance/{id}`; GET `/exam-results/marksheet?subject_id&section_id` | attendance marks; marksheet |
| QR | GET `/qr/{uuid}` (licence-gated `qr`) → `{valid,message,reference_type,reference_id}`; then GET `/students/{reference_id}` | outcomes: valid/malformed/rejected/wrong_type/wrong_school/offline/expired_session/error; 403 → `{status:"error", message}` |
| Notifications | GET `/notifications?unread_only&page&page_size`; POST `/notifications/{id}/read`; POST `/notifications/read-all`; GET `/messages?include_sent&page&page_size`; POST `/messages/{id}/read` | paginated `{items,total,page,...}` |
| Announcements | GET `/announcements` | array |
| Push | GET `/config/features` (needs `push` true); POST `/notifications/device-token {token,platform,device_id}`; DELETE `/notifications/device-token/{token}` | expo-notifications; best-effort |
| Control Center | POST `/public/schools/resolve`; GET `/public/config`; GET `/public/schools?search=`; GET `/public/partners`; staff: POST `/auth/login`, POST `/auth/verify`, GET `/monitoring/dashboard`, GET `/monitoring/schools` | staff token in `zenova.staffToken`; 401/403 → expired → staffLogin; 429 → rate_limited |
| Health | GET `{candidate}/api/v1/health/live` | URL probe |

## Licence handling (as coded)
- Resolve-time lock: `locked` from CC (suspended/revoked/expired → CC `license_status`), message = `lock_message` (CC English text) or i18n `schoolLocked` (EN "temporarily unavailable. Contact the school office." / AM translation).
- After login: no licence state is fetched or stored. Reads are allowed by the backend in view-only mode (returns data); writes fail 403 `View only mode: changes are disabled (...)` → `apiSend` shows backend English `detail` as the screen error. GETs failing 403 show only `Request failed (403)`.
- Feature gates (`require_licensed_feature`): backend 403 "View only mode. Cannot use {feature} without a valid license." or "Your licence plan does not include {feature}. Contact ZENOVA to upgrade." Only feature the app calls directly is QR (`/qr/{uuid}` via GET → `apiGet` drops the detail; QrScanScreen shows "Request failed (403)"). NFC, import, ID card are admin-web/backend only (not in app).
- No "licence suspended" banner inside the app after login; no heartbeat/origin from app; school-side Redis `license:status` (TTL 1800 s) refreshed by school heartbeat from CC.
- Unlicensed/suspended behaviour verified live later in FINDINGS/REPORT.

## Offline / cache / queue
- `useCachedResource(loader, key)`: serves scoped account cache first, refreshes, exposes `freshness` + `error` + `reload`; `SessionExpiredError` → `sessionExpired`.
- Teacher attendance queue (`services/queue.ts`): pending bulk attendance ops persisted per school+user with backoff (`queueBackoff.ts`), replayed FIFO on reconnect / `attendance/bulk` with stable idempotency key; fix-a-mark via PATCH is immediate (not queued).
- Parent payment, notifications read, MFA are online only; network failures surface error text.
- Push: `registerDeviceForPush` on sign-in/boot; deep links via `deepLink.ts` (notification type → portal/view/tab), guarded by `canOpenPortal`.
- Updates: remote `maintenance_mode` / `minimum_version` → `UpdateRequiredScreen`.

## i18n / theme
- `src/i18n/index.tsx`: `en` + `am` dictionaries (Amharic), no device-locale auto-detect (default en; toggle in Home/Login?). ~keys: 280 lines per lang.
- Theme: `theme/tokens.ts` light+dark palettes, spacing 4-px scale, radius, type scale (16 body / 12 floor), elevation, motion, `MIN_TOUCH_TARGET=44`, contrast helpers; `theme/colors.ts` school branding → primary/secondary/accent (+ `readableAccentOn` ≥4.5), `AppThemeProvider` follows OS colour scheme, Ethiopic font loaded via `useAppFonts` (NotoSansEthiopic bundled), remounts on language/font/scheme change.

## Unclear / to verify (→ FINDINGS.md)
- F-LIC-1: lifecycle after login (suspend/expire/feature) has no in-app licence state/banner — only raw 403 on writes and "Request failed (403)" on QR.
- F-LIC-2: Grants on search/manual path do not check `locked`.
- F-QR-1: `apiGet` discards backend 403 `detail`; QR unlicensed shows "Request failed (403)".
- F-CFG-1: `isControlCenterConfigured` empty default → staff/CC flows need build-time URL or Advanced setting; manual school URL falls back to `https://` only.
- F-BOOT-1: licence lock re-checked only at resolve, not on stored session boot.
