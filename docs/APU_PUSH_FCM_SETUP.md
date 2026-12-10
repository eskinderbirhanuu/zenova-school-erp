# APU Push — FCM Credentials Setup Runbook

> **Status:** RUNBOOK — completes Gap N2 (FCM push channel) for on-device verification.
> The code path is fully implemented (`backend/app/services/fcm_relay.py`,
> `mobile-app/src/services/push.ts`); this document covers the **credentials and
> deployment steps** required before a real phone receives a push.

## 0. Why this exists

The push pipeline is end-to-end implemented:

```
event → Notification row → fcm_relay.send_push()
      → FCM HTTP v1 (service-account OAuth2 JWT → messages:send)
      → Android device → tap → deep-link resolver
```

But delivery needs three deploy-time inputs that no code change can provide:

1. **Backend**: `FEATURE_PUSH=true`, `FCM_PROJECT_ID`, `FCM_CREDENTIALS_JSON`
   (service-account key) — read by `backend/app/config.py` Settings.
2. **APK**: the app must be built with the **same Firebase project's**
   `google-services.json`. A token minted against a different Firebase project
   (including Expo's default project) is *not addressable* by the school's
   project — pushes silently no-op.
3. **Device**: notification permission granted + a registered device token
   (`push_devices` row) — happens automatically on sign-in when the flag is on.

`deploy/setup-fcm.sh` automates (1) on the school server; (2) is a rebuild step
done off-server; (3) is automatic once (1)+(2) are in place. `deploy/deploy.sh`
school deploys run a post-migration FCM health check: reading the env **as the
backend container sees it**, they print `OK` (enabled + credentials present), a
`Note` (push disabled — fine), or a `WARN` when `FEATURE_PUSH=true` but the
credentials are missing from the container (delivery would silently no-op).
WARNs never fail the deploy.

## 1. Firebase console (one-time per school, ~10 min)

1. Go to <https://console.firebase.google.com> and **create a project**
   (e.g. `zenova-<school-code>`). Analytics is optional.
2. **Project settings → General → Your apps → Add app → Android**:
   - Android package name: **`com.zenova.apu`** (must match `app.json`
     `expo.android.package` exactly).
   - SHA is optional (not required for FCM).
3. **Download `google-services.json`** for that Android app — this goes into
   the APK build (step 3), NOT onto the server.
4. **Project settings → Service accounts → Generate new private key** →
   download the JSON (e.g. `firebase-adminsdk-*.json`). **This** is the
   server credential. Treat it as a secret: do not email or commit it.
5. No "Cloud Messaging API (legacy)" enablement is needed — the relay uses
   FCM **HTTP v1** (`https://fcm.googleapis.com/v1/projects/<id>/messages:send`)
   with the service-account OAuth2 flow, which works out of the box.

## 2. Server: install the credentials (run on the school server)

SSH in, then from the deploy directory (contains `docker-compose.vps.yml`
and `.env.vps`):

```bash
# copy the service-account JSON up first, e.g.:
#   scp firebase-adminsdk-*.json p@<server>:/home/p/
bash setup-fcm.sh /home/p/firebase-adminsdk-xxxxx.json

# preview only: validate the JSON and print the exact planned changes,
# without writing anything, restarting anything, or creating a backup
bash setup-fcm.sh /home/p/firebase-adminsdk-xxxxx.json --dry-run
```

The script (safe to re-run; idempotent):

1. Validates the JSON is a real `service_account` key (python3/node/jq).
2. Backs up `.env.vps` (`*.bak.<timestamp>`) and rewrites the push lines:
   `FEATURE_PUSH=true`, `FCM_PROJECT_ID=<from the JSON>`,
   `FCM_CREDENTIALS_JSON='<single-line JSON>'`.
3. `docker compose --env-file .env.vps -f docker-compose.vps.yml up -d backend`.
4. Waits for the container healthcheck, then curls
   `GET /api/v1/config/features` and asserts `"push": true`.

**Rollback:** if the backend fails its health check after the restart, or
`push` is not reported live, the script restores the `.env.vps` backup and
recreates the backend with the previous env — the server ends up exactly as
before the run. The backup file is kept either way. Pass `--no-rollback` to
keep the failed env in place for debugging instead.

**`--dry-run`:** runs step 1 (full credential validation — a bad JSON still
exits 1) and then prints the plan instead of executing it: which existing
`FEATURE_PUSH`/`FCM_*` lines would be removed (secret values redacted), what
would be appended, and the restart/verify/rollback steps. Nothing is written,
no container is touched, no backup is created. Useful for checking a re-run
against an already-configured server (e.g. confirming a project-id change)
before committing to it.

Manual equivalent (if you prefer to do it by hand):

```bash
cp .env.vps .env.vps.bak.$(date +%s)
# single line, single-quoted — the JSON contains no single quotes
echo "FEATURE_PUSH=true"                    >> .env.vps
echo "FCM_PROJECT_ID=<your-project-id>"     >> .env.vps
echo "FCM_CREDENTIALS_JSON='<paste-entire-json-on-one-line>'" >> .env.vps
docker compose --env-file .env.vps -f docker-compose.vps.yml up -d backend
curl -sk https://<server-domain>/api/v1/config/features | grep push
```

> The `docker-compose.vps.yml` in this repo now passes `FEATURE_PUSH`,
> `FCM_PROJECT_ID` and `FCM_CREDENTIALS_JSON` into the backend container.
> On a server running an **older** compose file, the env vars would be set
> in `.env.vps` but never reach the container — update the compose file
> (or re-run the installer) if `/config/features` still reports `push: false`.

## 3. APK: rebuild with the school's google-services.json

On the build machine (not the server):

1. Copy the Android app's `google-services.json` (step 1.3) to
   `mobile-app/google-services.json` (gitignored — per-school credential).
   `npx expo prebuild -p android` auto-copies it to `android/app/` and wires
   the Google Services Gradle plugin (verified in the installed
   `@expo/config-plugins` `GoogleServices.js`).
2. Rebuild + re-sign the release APK as usual (gradle `assembleRelease`,
   release keystore — see `docs/APU_DEPLOYMENT.md`).
3. Install over the existing release build (same `CN=ZENOVA` key → update,
   no uninstall needed).

Without this step the phone's token belongs to a different Firebase project
and step 4 will show token registration but **no delivery**.

## 4. On-device verification

1. Open the app → resolve school → sign in.
2. Accept the **notification permission** prompt (Android 13+).
3. Backend-side, confirm the token landed:
   ```bash
   docker exec -it deploy-db-1 psql -U zenova -d zenova_prod \
     -c "SELECT platform, left(token, 16) AS token_prefix, is_active FROM push_devices ORDER BY created_at DESC LIMIT 5;"
   ```
4. Trigger a push — any notification event works, e.g. post an announcement
   from the web ERP (or send a message to the signed-in user).
5. Expect: a system push on the device; tapping it opens the deep-linked
   screen (`deepLink.ts`). Backend log trace on failure:
   ```bash
   docker compose -f docker-compose.vps.yml logs --tail 100 backend | grep -i fcm
   ```
   - `Pruned stale push token ...` → token from a different Firebase project
     or uninstalled app → rebuild the APK with this project's
     `google-services.json` (step 3).
   - `FCM push failed ...` → check `FCM_PROJECT_ID` matches the credential's
     `project_id` and the server has outbound HTTPS to
     `oauth2.googleapis.com` / `fcm.googleapis.com`.

## 5. Failure modes & notes

| Symptom | Cause | Fix |
| --- | --- | --- |
| Deploy log: `WARN: FEATURE_PUSH=true but missing ...` | `deploy.sh`'s post-deploy FCM health check found the flag on but credentials absent **in the container** (env vars not passed by compose, or never installed) | run `setup-fcm.sh`; if `.env.vps` already has the values, update the compose file (see below) |
| `/config/features` shows `push: false` | env vars not in compose (old file) or not in `.env.vps` | update compose file / re-run `setup-fcm.sh` |
| Token registered, no push delivered | APK built with a different Firebase project | step 3 rebuild |
| `UNREGISTERED` in backend logs | stale token (app reinstalled / project mismatch) | auto-pruned; re-sign-in re-registers |
| Push works on Wi-Fi but device asleep | Doze mode | `android.priority: high` is already set; test with screen on first |
| No permission prompt | App previously denied | Settings → Apps → ZENOVA → Notifications → allow |

Security notes:

- The service-account JSON is a **secret** — it lives only in `.env.vps`
  (root-owned) on the server and is never returned by any API. It is passed
  to the backend container as an env var, not a mounted file.
- `google-services.json` is NOT a secret in the same sense (it ships inside
  every APK anyway), but it is per-school — it is gitignored in
  `mobile-app/`.
- Disabling push later: set `FEATURE_PUSH=false` in `.env.vps` and
  `up -d backend`; registration endpoints then reject calls (403) and the
  relay no-ops. Device data is retained.

## 6. Offline verification harness (no Google, no phone)

`backend/scripts/fcm_push_harness.py` exercises the full relay path against
**fake local OAuth + FCM servers**, so OAuth JWT-bearer signing, the HTTP v1
request shape, UNREGISTERED pruning, and FCM-500 non-fatality can be verified
without real Google credentials or an Android device:

```bash
# in-process relay checks (no server, no DB) — fast
.venv312/Scripts/python.exe backend/scripts/fcm_push_harness.py

# full server path: spins a throwaway postgres:16 + redis:7 on free ports,
# runs alembic migrations, starts uvicorn with FEATURE_PUSH + fake-FCM env,
# then over HTTP: login -> register device token -> new-device alert ->
# push through send_notification -> fake OAuth -> fake FCM -> DB prune check
.venv312/Scripts/python.exe backend/scripts/fcm_push_harness.py --mode server
```

Exit code 0 = all checks passed; a JSON summary is printed. Server mode is
self-contained (needs only the local `postgres:16-alpine` / `redis:7-alpine`
images); pass `--database-url`/`--redis-url` to target an existing stack
instead. Verified green: relay 12/12, server 12/12, `tests/test_fcm_push.py`
18/18.

## 7. Related docs

- [APU_NOTIFICATIONS.md](APU_NOTIFICATIONS.md) — channel design (N2/N3).
- [APU_DEPLOYMENT.md](APU_DEPLOYMENT.md) — build/install pipeline.
- `backend/tests/test_fcm_push.py` — relay behavior (18 tests).
- `backend/scripts/fcm_push_harness.py` — offline E2E harness (relay + server modes).
