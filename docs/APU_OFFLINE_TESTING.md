# APU Offline Queue — Behaviour and Testing

How a teacher's queued attendance behaves with no connectivity, what is verified,
and what still needs a device.

Status vocabulary: `PASS` (actually executed) · `PARTIAL` · `FAIL` · `BLOCKED` ·
`NOT TESTED`.

## 1. What the queue is

| Concern | Implementation |
|---|---|
| Durable store | `expo-secure-store` via `mobile-app/src/services/kv.ts` (AsyncStorage on web) |
| Queue module | `mobile-app/src/services/queue.ts` |
| Retry policy (pure) | `mobile-app/src/services/queueBackoff.ts` |
| Caller / UI | `mobile-app/src/screens/TeacherPortal.tsx` |
| Submit endpoint | `POST /api/v1/attendance/bulk` with a per-operation `X-Idempotency-Key` |

Work is stored **per account, per school** with `scopedStorageKey()` (school URL +
user id encoded into the key), and every write is guarded by the session generation
counter: switching school or signing out invalidates in-flight work instead of
leaking it into the next session. Storage writes are serialized (`mutations`,
`drains`) so two drains cannot double-submit the same item.

## 2. Retry policy

`queueBackoff.ts` (pure, unit-tested):

| Attempts | Delay before the next try |
|---|---|
| 0 (fresh) | 0 — send immediately |
| 1 | 5 s |
| 2 | 10 s |
| 3 | 20 s |
| … | doubling |
| ≥ 9 | capped at **15 min** |

- The delay is measured from `lastAttemptAt ?? queuedAt`, so a queued mark keeps
  retrying indefinitely (a teacher's attendance must never silently disappear for
  being old).
- A failed item does **not** block ready items: the drain skips anything still inside
  its backoff window and keeps going (`isReadyToSend`).
- Rejection rules: `4xx` (except `408`/`429`) is permanent and the item is dropped;
  `408`, `429`, `5xx` and transport failures are transient and retried.

## 3. What the teacher sees

- Pending banner: `{count} item(s) waiting to sync`; tapping it syncs immediately.
- Countdown while inside a backoff window: `Retrying in {seconds}s`, with an automatic
  retry when the window elapses (no tap needed).
- Failure detail under the banner: `Not synced yet: {reason}` — the app never claims a
  sync that the server has not confirmed.
- Connection row: `School server (local)` / `Cloud` / `Offline`, re-probed every 60 s,
  on demand (tap), and after any transport failure. Classification is pure and tested
  (`mobile-app/src/services/connectionMode.ts`).
- Queued scans/marks survive an app restart because the queue lives in secure storage,
  not memory.

## 4. Conflict and ordering policy

| Situation | Behaviour |
|---|---|
| Same mark sent twice (retry, crash, duplicate scan) | Server idempotency key returns the stored response; no second row |
| A date already marked by someone else | Server answers `errors: [{reason: "Attendance already marked for this date"}]`; the client reports it and does not overwrite |
| Unknown/foreign student in the payload | Server answers `Student not found in your school`; reported, nothing written |
| Attendee record edited on mobile while a queued item exists | The queued item is submitted as-is; the server stays authoritative. The client never "wins" a conflict by defaulting to the phone |
| Session expires mid-drain | `SessionExpiredError` aborts the drain and signs the user out; the queue is left intact |
| Offline QR scan | Not verified offline (no on-device token key) → the mark is queued as pending, never as verified |

## 5. Evidence

| Check | Command | Result |
|---|---|---|
| Backoff + readiness unit tests | `cd mobile-app && npm test` | **PASS** — 64/64 (incl. 8 in `queueBackoff.test.ts`) |
| Endpoint used by the queue, incl. idempotent replay | `bash deploy/e2e-verify.sh --suite attendance --open-attendance-window` | **PASS** — 5/5: `created=2`; same key replay returns the stored response; new key → *already marked*; unknown student rejected; window gate enforced |
| Teacher read path used while offline-caching | `cd mobile-app && npm run test:e2e:container` | **PASS** — portals 27/27, mfa 13/13, teacher 17/17, attendance 2/2, exit 0 |
| Type checks (app + tests) | `npx tsc --noEmit -p tsconfig.json`, `npx tsc --noEmit -p tsconfig.tests.json` | **PASS** — 0 errors each |
| Airplane-mode replay on a real device (queue → reconnect → drain) | — | **BLOCKED** — no Android device/emulator available here |
| Clock skew / very long offline period on device | — | **NOT TESTED** |

## 6. How to test it on a device (script for the next session)

1. Install the release APK on the school Wi-Fi, sign in as a teacher.
2. Turn off Wi-Fi/data, open **Mark attendance**, save a section.
   Expect: banner `N item(s) waiting to sync`, connection row `Offline`.
3. Kill the app from the recents list and reopen it. Expect: the same count is still
   there (durable storage), and the connection row returns when the OS reports a
   network again.
4. Re-enable Wi-Fi and tap the banner. Expect: `Syncing…` → banner disappears, and
   `GET /api/v1/attendance?section_id=…&date=…` shows exactly the rows that were
   queued (no duplicates).
5. Repeat step 2 twice on the same section, then reconnect. Expect: the second batch
   comes back as *already marked* rather than duplicating rows.
6. Change the device clock forward one day, reconnect. Expect: no duplicate rows and no
   loss of the queued item; the server's date semantics win.

## 7. Known limits

- The queue stores **attendance only**; graded marks/other mutations are not queued
  (they are online-only, and the UI says so via the failure state).
- Backoff state lives on the device; a reinstall discards pending work (documented, not
  silently dropped server-side).
- Cross-endpoint (LAN ↔ cloud) switching mid-session is still evaluated at boot; the
  app now *shows* the active endpoint but does not yet re-bind the session to another
  endpoint of the same school. See `APU_LOCAL_TEACHER_MODE.md` and the recommendation
  in `APU_GAPS_AND_DEPENDENCIES.md`.
