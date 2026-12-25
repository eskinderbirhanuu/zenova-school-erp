# School ⇄ Control Center Channel

**Audience:** Developers, IT Admins · **Status:** implemented, unit-tested; not yet verified against a live Control Center and a live school on the same LAN.

A deployed school server used to be invisible to the operator. The Control Center's fleet view
could only be fed by an **admin-authenticated** monitoring endpoint, and a school has no Control
Center credentials — so its rows were typed in by hand or left empty, and "online" was a guess.
This document describes the channel that closes that gap, what each side guarantees, and how to
turn it on.

## What the channel does

| Direction | Call | Trigger | Auth |
|---|---|---|---|
| School → CC | `POST /api/v1/public/schools/heartbeat` | startup + after every licence heartbeat (hourly) | none (public, rate-limited) |
| School → CC | `GET /api/v1/updates/latest?current_version=…` | admin opens Settings / `GET /api/v1/health/update-status` | none |
| CC → mobile | `POST /api/v1/public/schools/resolve` (licence fields added) | every APU school lookup | none |

Nothing in the channel carries secrets: the school report is a liveness signal (school code,
version, server id, dependency status) and the licence state travels outward, never inward. That is
why it does **not** reuse the shared sync secret — a leaked report lets someone claim a school is
up, not impersonate one.

## School side

`backend/app/services/control_center_service.py`

- `report_to_control_center(trigger=…)` posts the report and is **best-effort**: an unreachable or
  misconfigured Control Center logs one line and never affects school operations. Repeats inside
  60 s are skipped so a restart loop cannot hammer the public endpoint.
- `check_for_update()` asks whether a newer release exists and always returns the same shape
  (`configured`, `current_version`, `update_available`, `latest_version`, `is_mandatory`,
  `changelog`, `file_size`, `checked_at`, `message`) so the admin UI needs no special cases.
  Updates stay **operator-driven**: the school is told, it never installs anything by itself.
- Report version: `settings.build_id` when the deployment injected one, otherwise `0.0.0`
  (the string `"0"` means "not set", not a version).

Wiring: `backend/app/main.py` reports once at boot (`force=True`), `heartbeat_service.send_heartbeat`
reports after each licence heartbeat, and `GET /api/v1/health/update-status`
(`SETTINGS_MANAGE`) exposes the update answer to the admin UI, adding
`installation: "manual"` and the operator note.

Configuration: `CONTROL_CENTER_URL` (`settings.control_center_url`, empty = channel off). It is
shipped in `deploy/docker-compose.vps.yml`, `deploy/install.sh` and `deploy/.env.vps.example`.
Compose must pass it explicitly — a variable that exists only in `.env.vps` is never seen by the
container (this is the same trap that silently sent the school's licence checks to the default
license-server URL in August 2026).

## Control Center side

`control-center/backend/app/api/v1/endpoints/partners.py`

- `POST /public/schools/heartbeat` is **update-only**. An unknown school is answered with
  `{"found": false, "error": "unknown school"}` — an unauthenticated caller must never be able to
  create a customer row. The operator adds the school first; the school then appears on its next
  beat (within the hour, no restart needed) or immediately on restart.
- A known school gets a `heartbeats` row and updates `customers.last_seen_at`, `customers.version`
  and `customers.agent_server_id`. The response tells the school the operator's licence view
  (`is_active`, `license_status`) so drift is visible on both ends.
- Per-IP rate limit: 60 requests / 300 s (process-local window; the Control Center is a single-admin
  app without Redis). One school beats hourly, so the limit only stops abuse.

`control-center/backend/app/services/license_status.py` — one rule, three consumers (fleet table,
heartbeat response, mobile resolve). A missing licence reads `unknown`; an inactive row keeps its
status; an `is_active` row past `expires_at` reads `expired` **before** any sweep runs, because the
clock is the authority. `suspended`/`revoked`/`expired` are locking; `pending` is not — an
issued-but-not-activated licence is an operator-side state and the school may still serve users.

## Presence and the "online" window

A school reports hourly, so the fleet view counts a school as online if it was heard from within
**two** intervals (`PRESENCE_WINDOW = 2 h` in `monitoring.py`); one missed beat must not flip a
healthy deployment to offline. Before this change `online_now` counted rows in the `heartbeats`
table over a five-minute window — written only by the admin-authenticated endpoint a school cannot
reach — so a perfectly healthy deployment read as offline. The window is returned to the UI as
`online_window_minutes`, and the stat card label is derived from it rather than hard-coded.

Timestamps cross the wire **UTC-labelled**. `last_seen_at` is stored naive-UTC, and a JSON
timestamp with no offset is read as *local* time by browsers — a school that reported a minute ago
rendered as "3 h ago" in UTC+03:00. The customer schema stamps the offset on serialization, and the
fleet components treat a bare timestamp as UTC so an older Control Center renders correctly too.

## What the mobile app does with a locked school

`POST /public/schools/resolve` now carries `license_status`, `locked` and `lock_message`
(plus `id`). The APU refuses to enter a locked school at selection time and shows the operator's
own words when they wrote some (`mobile-app/src/services/schoolLock.ts`, `schoolLocked` i18n key as
the fallback copy, unit-tested in `schoolLock.test.ts`).

Two honest limitations:

- a school already stored on the device is not re-resolved at every launch, so a licence suspended
  mid-session is enforced by the **school's own backend** (gated features fail closed) rather than by
  the app; the app surfaces those failures through its existing error paths.
- the public school *search* feed (`/public/schools`) does not carry licence state, so a school
  chosen from the list is not gated at selection. Resolving every pick would break LAN-only setups
  where the Control Center is unreachable by design.

## Testing

| Suite | File | Covers |
|---|---|---|
| Control Center | `tests/test_public_school_heartbeat.py` (15) | unknown school not created, presence/version/server id persisted, case-insensitive code and domain match, resolve licence state, rate limit |
| Control Center | `tests/test_fleet_view.py` (14) | the licence rule (missing/inactive/expired/naive-vs-aware), per-school status in the schools list and detail, newest licence wins, presence window boundaries |
| School backend | `tests/test_control_center_service.py` (21) | report payload/shape, restart-loop suppression, unconfigured/unreachable Control Center, update-check shapes, startup wiring |
| Mobile | `src/services/schoolLock.test.ts` (4) | lock detection, operator message vs fallback copy, older Control Center without the field |

Run them:

```bash
cd control-center/backend && python -m pytest tests/ -q
cd backend && python -m pytest tests/test_control_center_service.py -q
cd mobile-app && npm test
```

## Enabling it in a deployment

1. In the Control Center, register the school (it must exist there before it can report).
2. On the school server, set `CONTROL_CENTER_URL` in `.env.vps` (e.g. `https://cc.zenova.local`)
   and recreate the backend container: `docker compose --env-file .env.vps -f deploy/docker-compose.vps.yml up -d backend`.
3. Watch the school log for `Reported to Control Center (startup): license_status=…`.
   `Control Center does not know this school yet (code=…)` means step 1 is missing.
4. Open Control Center → Monitoring: the school appears with version, **Last Seen** and **Licence**.
