# APU QR Card Scanner

Real camera QR scanning for the teacher attendance workflow, built on the existing
ZENOVA QR contract (no new QR format was invented).

Status vocabulary: `PASS` (actually executed) · `PARTIAL` · `FAIL` · `BLOCKED`
(external dependency) · `NOT TESTED`.

## 1. What was implemented

| Piece | Where |
|---|---|
| Scanner screen (camera, frame, torch, states) | `mobile-app/src/screens/QrScanScreen.tsx` |
| Payload parsing + backend classification | `mobile-app/src/services/qrPayload.ts`, `mobile-app/src/services/qr.ts` |
| Teacher entry points | `mobile-app/src/screens/TeacherPortal.tsx` (`initialScan`, `markPresentByScan`), `mobile-app/src/screens/HomeScreen.tsx` ("Scan card" tile) |
| Camera dependency | `expo-camera` (`package.json`), plugin config in `app.json` |
| Unit tests | `mobile-app/src/services/qrPayload.test.ts` |

## 2. Backend contract actually used (verified in source)

1. `POST /api/v1/students/{id}/generate-qr` → `{ uuid, reference_type, reference_id }`.
   The QR *image* encodes the **uuid**, not a student id (`backend/app/api/v1/endpoints/students.py`).
2. `GET /api/v1/qr/{uuid}` → `{ valid, reference_type, reference_id, message }`
   (`backend/app/api/v1/endpoints/qr.py`, `backend/app/services/qr_service.py`):
   active + expiry enforced. **Unauthenticated, not school-scoped, rate-limited 60/min.**
3. `GET /api/v1/students/{reference_id}` — school-scoped and ownership-gated; **this**
   call is what proves the card belongs to the caller's school (`404` otherwise).
4. `POST /api/v1/attendance/bulk` with `X-Idempotency-Key` — reused for the actual
   mark; there is no "scan" endpoint and none was invented.

Because step 2 is not tenant-scoped, the scanner never treats a `valid: true` there
as authorization. A card from another school is surfaced as **wrong school**, not
silently accepted (see `wrong_school` in `qr.ts`).

## 3. Payload rules (client)

`parseQrPayload()` accepts only:

- a bare card uuid (`^[0-9a-f]{8}-…$`), or
- a URL carrying one — `?uuid=`, `?qr=`, `?code=`, or a trailing path segment.

Everything else is a value, never an exception: `empty`, `too_long`
(> `QR_MAX_PAYLOAD` = 512 chars), or `not_zenova_qr`. A raw student number
(`STU-2026-00001`) is explicitly **not** accepted as proof of identity.
Server refusals are classified into `not_found` / `inactive` / `expired` / `unknown`
by `rejectReasonFromMessage()`, which only reads the server's own message.

## 4. Screen behaviour

| Requirement | Implementation |
|---|---|
| Full-screen camera with a visible scan frame | `CameraView` + framed overlay |
| Flashlight | Torch toggle (`enableTorch`), accessible label/state |
| Cancel | Header back action; camera unmounts on close |
| Loading / validating indicator | `phase === "busy"` overlay |
| Success / invalid / expired / revoked / wrong school / network error | One result card per `QrScanOutcome` variant |
| Duplicate processing prevention | In-flight lock (`busy` ref) **and** a 2.5 s rescan guard on the identical payload (`RESCAN_GUARD_MS`) |
| Unsafe payload handling | Malformed payloads are reported; nothing is uploaded or logged |
| Camera permission | Requested only when the screen opens, with the reason shown *before* the system prompt |
| Denied / permanently denied | Separate copy; permanently denied offers **Open settings** (`Linking.openSettings()`); the rest of the app keeps working |
| No hidden camera use | Camera exists only inside this screen; images are never captured, stored or uploaded |

## 5. Offline policy (no fake verification)

- A scan is **always** verified server-side. When the network is unavailable the
  screen says `offline` and never claims a card was verified.
- Only a `valid` outcome can be marked present
  (`if (outcome?.status !== "valid") return` in `QrScanScreen`), so an offline or
  rejected scan can never create an attendance record.
- The teacher can still record attendance through the ordinary marking flow, which
  is queued and labelled as pending/unverified by the offline queue
  (see [`APU_OFFLINE_TESTING.md`](APU_OFFLINE_TESTING.md)).
- There is **no** on-device cryptographic verification of the card token: the token
  is AES-GCM under a server key the app does not hold (`qr_service.py`). The mobile
  side therefore cannot validate a card without the server, and does not pretend to.
  A documented offline-verification contract would be required to change that.

## 6. Tests and evidence

| Check | Command | Result |
|---|---|---|
| Payload parsing/classification unit tests | `cd mobile-app && npm test` | **PASS** — 64/64 unit tests green (incl. `qrPayload.test.ts`) |
| App type check | `npx tsc --noEmit -p tsconfig.json` | **PASS** — 0 errors |
| Test type check | `npx tsc --noEmit -p tsconfig.json` (`typecheck:tests`) | **PASS** — 0 errors |
| Bundle includes camera + fonts | `npx expo export --platform android` | **PASS** — 1027 modules, 3 font assets |
| Attendance write path the scan uses (bulk + idempotency) | `bash deploy/e2e-verify.sh --suite attendance --open-attendance-window` | **PASS** — 5/5: create (`created=2`), same-key replay returns the stored response, new-key duplicate rejected as *already marked*, unknown student rejected, window gate honoured |
| Real camera scan on a device/emulator | — | **BLOCKED** — no Android device or emulator in this environment |
| Cross-school card rejection on a real device | — | **NOT TESTED** — depends on the item above |

No `PASS` above is based on source inspection alone; the device row is explicitly
`BLOCKED` rather than assumed.

## 7. Backend recommendations (not implemented — would need backend approval)

1. **Authenticate and tenant-scope `GET /qr/{uuid}`.** Today it is a capability URL:
   knowledge of a uuid reveals `reference_type` + the internal `reference_id`. Adding
   auth plus a `school_id` in the response would let a client refuse a foreign card in
   one call instead of two, and would remove a small information-disclosure surface.
2. **Offline verification contract** — if QR attendance must work with no network at
   all, the backend needs to issue a verifiable offline token (e.g. short-lived,
   school-scoped, per-student signed payload) and document the accepted clock skew.
   Until then the app queues marks as *pending verification* rather than verified.

## 8. Limits and next steps

- Only **student** cards are scannable (`SCANNABLE_REFERENCE_TYPES = ["student"]`);
  teacher/staff/parent QR types are rejected as `wrong_type`, which matches the APU
  product scope (no registrar/admin functions on mobile).
- Card generation stays on the web ERP; the mobile app does not generate QR codes.
- Device testing (camera, torch, permission dialogs, Amharic layout in the scan card)
  remains the outstanding verification step; the strongest available substitute here
  was the full API path plus type/bundle gates.
