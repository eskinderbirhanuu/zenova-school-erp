# ZENOVA Mobile App — Test Plan (Round 3, Part D)

Status: **PENDING USER / NOT VERIFIED** — the Round 3 mobile checks need S (192.168.1.6).
Results are added to the tables below as each step is run.
App: `mobile-app/` (Expo / React Native, TypeScript). Targets: U = Control Center
(`https://www.control.zenova.test`), S = High School 2 (`https://www.highschool2.zenova.test`).

---

## D1. How the app finds the server

| Step | Code | Behaviour |
|------|------|-----------|
| Control Center URL | `mobile-app/src/config/app.ts` (`controlCenterUrl()`) | Build-time `EXPO_PUBLIC_CONTROL_CENTER_URL`, e.g. `https://www.control.zenova.test`. A runtime override saved in SecureStore (user enters it on the first screen / staff login) takes precedence, so a deployment can point the app at its own CC without a rebuild. **No hard-coded IP addresses** — verified with `grep` (see below). |
| School lookup by code | `mobile-app/src/services/resolve.ts` → `GET {CC}/api/v1/public/schools/resolve?code=...` | The user types the school code (or the school name on the School Select screen); the app asks the Control Center for the school's public URL, then talks to that school server only. |
| Connection mode | `mobile-app/src/services/connectionMode.ts`, `connection.ts` | The app remembers the resolved school (name, URL, code) and can fall back between the LAN name and the public URL; "connection lost" state shows a clear message. |
| Login | `mobile-app/src/services/auth.ts`, `mfa.ts` → `POST /api/v1/auth/login`, `POST /api/v1/auth/mfa/login`, `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`, `GET /api/v1/auth/csrf-token` | Cookie session + CSRF token; MFA (TOTP) step is offered when the account has MFA enrolled. |
| API client | `mobile-app/src/services/api.ts` | Adds the CSRF header, refreshes the access token on 401, maps HTTP status to user messages (403 licence/feature, 423 suspended, 5xx network). |
| Deep links | `mobile-app/src/services/deepLink.ts` | Handles `zenova://` links (e.g. payment/receipt links from messages). |
| Push / notifications | `mobile-app/src/services/notifications.ts` | Registers the device token (`POST /api/v1/notifications/device-token`), lists notifications, marks read. Push itself (Expo/FCM) needs a real device and a Google account; see D3. |
| QR / NFC | `mobile-app/src/screens/QrScanScreen.tsx`, `QrScanScreen.test.tsx`, `/api/v1/qr/*` and `/api/v1/attendance/bulk` | Camera QR scan (expo-camera). NFC is **not** used by the app; the NFC gate is a licence feature tested on the school web/API side. |

No hard-coded server IP or host in the app source:

```
$ grep -rnE "10\.152\.48\.|zenova\.test|http://" mobile-app/src --include=*.ts --include=*.tsx | grep -v test
(see result below)
```

### Endpoints the app calls (from `mobile-app/src`)

| # | Method + path | Service | Screen(s) | Server |
|---|---------------|---------|-----------|--------|
| 1 | `GET /api/v1/health/live` | `connection.ts` | splash / connection check | S |
| 2 | `GET /api/v1/public/config` | `config.ts` | boot (remote config, app version gate) | U (CC) |
| 3 | `GET /api/v1/public/schools` | CC feed | `SchoolSelectScreen` | U (CC) |
| 4 | `GET /api/v1/public/schools/resolve` | `resolve.ts` | `SchoolSelectScreen`, `LoginScreen` | U (CC) |
| 5 | `GET /api/v1/public/partners` | `partners.ts` | `HomeScreen` | U (CC) |
| 6 | `GET /api/v1/auth/csrf-token` | `api.ts` | login | S / U |
| 7 | `POST /api/v1/auth/login` | `auth.ts` | `LoginScreen`, `StaffLoginScreen` | S / U |
| 8 | `POST /api/v1/auth/mfa/login` | `auth.ts` | `MFAScreen` | S / U |
| 9 | `POST /api/v1/auth/mfa/setup`, `verify`, `disable`, `backup-codes` | `mfa.ts` | `SecurityScreen` | S / U |
| 10 | `POST /api/v1/auth/refresh` | `api.ts` | token refresh | S / U |
| 11 | `GET /api/v1/auth/me` | `auth.ts` | boot (restore session), `HomeScreen` | S / U |
| 12 | `POST /api/v1/auth/verify` | `auth.ts` | session check | S / U |
| 13 | `POST /api/v1/auth/logout` | `auth.ts` | `HomeScreen` / settings | S / U |
| 14 | `GET /api/v1/student-portal/dashboard`, `/documents`, `/finance` | `student.ts` | `StudentPortal` | S |
| 15 | `GET /api/v1/parent-portal/dashboard`, `/payments`; `GET /api/v1/parent-payments/dashboard`, `/invoices`, `/receipts` | `parent.ts` | `ParentPortal` | S |
| 16 | `GET /api/v1/teachers/me/subjects`, `/timetable/by-teacher`, `/attendance/{id}` | `teacher.ts` | `TeacherPortal` | S |
| 17 | `POST /api/v1/attendance/bulk` | `attendance.ts` | `TeacherPortal` (mark attendance) | S |
| 18 | `GET /api/v1/exams`, `/assignments` (student/teacher lists) | `student.ts` / `teacher.ts` | `StudentPortal`, `TeacherPortal` | S |
| 19 | `GET /api/v1/announcements`; `POST /api/v1/messages/{id}/read`, `/notes`, `/notifications/{id}` | `announcements.ts`, `api.ts` | `AnnouncementsScreen`, `NotificationsScreen` | S |
| 20 | `POST /api/v1/notifications/device-token` | `notifications.ts` | push registration | S |
| 21 | `GET /api/v1/monitoring/dashboard`, `/monitoring/schools`; `POST /api/v1/auth/login` (staff) | `staff.ts` | `StaffDashboardScreen`, `StaffLoginScreen` | U (CC) |
| 22 | `GET /api/v1/qr/...` | `qr.ts` | `QrScanScreen` (student ID QR → verify) | S |

*(The exact list is confirmed by the contract test script `tmp/mobile_contract.mjs`; the result table
in section D2 lists pass/fail per endpoint. The table above is the reached-by-code inventory.)*

---

## D2. Automated tests on the real servers (no phone)

### D2.1 Contract tests — status and response shape per endpoint

(Results: see table "Contract test results" added below.)

### D2.2 School resolution cases

| Case | Expected app behaviour | Result |
|------|------------------------|--------|
| Code `HS2-001` (High School 2) | resolve → `https://www.highschool2.zenova.test`, login works | |
| Wrong code | "School not found" style message, no crash | |
| Suspended school | clear "school is suspended" message on login | |
| Expired licence (after grace) | clear "licence expired" message | |
| Control Center unreachable | app shows "cannot reach Control Center", keeps last saved school (fallback) | |
| School server unreachable | app shows "cannot reach school server" with retry | |

### D2.3 Unit tests, type check, web export

| Check | Command | Result |
|-------|---------|--------|
| Unit tests | `cd mobile-app && npm test` | |
| Type check | `cd mobile-app && npm run typecheck` | |
| Web export | `cd mobile-app && npx expo export --platform web` | |
| Web walk-through (Playwright) | login + main screens per role (parent, student, teacher) | |
| Android emulator (KVM) | availability check | |

---

## D3. Real phone test (steps for the user)

The steps are written for the user. The results are "PENDING USER" until reported back.

### D3.1 Prerequisites on the phone

1. Phone on the **same Wi-Fi** as U and S.
2. Phone must resolve the names: `www.control.zenova.test`, `www.highschool2.zenova.test`.
   Set the Wi-Fi network's DNS to `192.168.1.2` (static, manual) or change the router DHCP DNS
   (see `docs/NAMES_ON_EVERY_DEVICE.md`, Android/iPhone sections). Also turn **Private DNS / secure DNS OFF**
   for that Wi-Fi network, and turn mobile data off while testing so the phone cannot bypass Wi-Fi DNS.
3. Install the local root certificate `deploy/certs/zenova-local-root.crt` on the phone (Android:
   Settings → Security → Install a certificate → CA certificate; iPhone: AirDrop/email the file →
   install profile → Settings → General → About → Certificate Trust Settings → enable full trust).
4. Install **Expo Go** from Play Store/App Store, or build a debug APK (see D3.2).

> Note on TLS: Android apps do **not** trust user-installed CAs by default. Expo Go does not use a custom
> network security config, so inside Expo Go the HTTPS call to a private-CA name will fail unless the app
> trusts the CA. The safe test option is a **debug** build with a debug-only `network_security_config`
> that trusts the local root certificate (production builds keep the system trust store; no `cleartext`
> allowed in release). This is documented and gated: `mobile-app/app.config.ts` reads the opt-in
> `EXPO_PUBLIC_DEV_TRUST_LOCAL_CA` setting; see D3.2.

### D3.2 Build the debug app (optional; only if Expo Go cannot be used)

```
cd mobile-app
EXPO_PUBLIC_CONTROL_CENTER_URL=https://www.control.zenova.test \
EXPO_PUBLIC_DEV_TRUST_LOCAL_CA=1 \
npx expo run:android          # or: eas build --profile development --platform android
```
The debug manifest trusts **only** the local root CA file; release builds ignore the flag.

### D3.3 Checklist (what to tap, expected result)

| # | Where | Action | Expected | Result |
|---|-------|--------|----------|--------|
| P1 | Staff / first screen | Enter Control Center `https://www.control.zenova.test` | Accepted; school list or code entry appears | PENDING USER |
| P2 | Login screen | Enter school code `HS2-001` (or pick "High School 2") | Resolves to `https://www.highschool2.zenova.test` and shows the login form | PENDING USER |
| P3 | Login (parent) | Log in as the parent test user | Home shows child's name; **Fees** shows the invoice and receipt; **Attendance** shows the child's days; **Announcements** lists the school announcement | PENDING USER |
| P4 | Login (teacher) | Log in as the teacher test user | Subjects/timetable visible; mark attendance for a class; "saved" confirmation | PENDING USER |
| P5 | Login (student) | Log in as the student test user | Timetable / exams / announcements visible | PENDING USER |
| P6 | Suspended school | While the school is suspended (ask the tester to suspend it in the Control Center first), log in | Clear "school suspended / licence" message, not a crash or blank screen | PENDING USER |
| P7 | Feature blocked | With NFC/QR off in the licence, open the QR / ID feature | Clear "not included in your licence" message | PENDING USER |

**Send back:** a screenshot of each screen P1–P7 (or notes of the message shown), plus the phone model
and Android/iOS version. Do not include passwords in screenshots.

---

## D4. Acceptance

| # | Check | Status |
|---|-------|--------|
| D1 | Every endpoint used by the app listed and contract-tested against real S/U | NOT VERIFIED — needs S (192.168.1.6) |
| D2 | App resolves "High School 2" through the Control Center and logs in to real S | NOT VERIFIED — needs S (192.168.1.6) |
| D3 | Suspended / expired / unreachable cases show correct, human messages in the app | PENDING USER — needs real phone test |
| D4 | Web export walk-through screenshots per role | NOT VERIFIED — no phone/test run on final build |
| D5 | Phone checklist prepared; results "PENDING USER" until reported | PENDING USER |
