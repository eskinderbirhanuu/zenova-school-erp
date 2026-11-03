// ZENOVA staff experience E2E — the Control Center half.
//
// Staff sign in against the CC (NOT a school server) and the staff dashboard
// reads the fleet overview + per-school drill-down. This suite exercises the
// exact API contract `src/services/staff.ts` relies on, against a running
// Control Center:
//
//   POST {CC}/api/v1/auth/login           {email, password} → {access_token}
//   POST {CC}/api/v1/auth/verify          bearer → {valid: true, email}
//   GET  {CC}/api/v1/monitoring/dashboard bearer → {total_customers,
//                                                   active_licenses, online_now,
//                                                   online_window_minutes}
//   GET  {CC}/api/v1/monitoring/schools   bearer → {online_window_minutes,
//                                                   schools: [{id, name,
//                                                   school_code, version,
//                                                   online, last_seen_at}]}
//
// Like cc-link.mjs, the app's REAL pure modules are imported (ts type-stripped
// by Node) and applied to the live responses — the classification rules under
// test are the shipped ones, not a re-implementation. `staff.ts` itself is not
// importable here (it pulls expo-secure-store), so its wire behavior is
// covered by hitting the same endpoints the same way.
//
// Usage: node scripts/e2e/staff.mjs   (npm run test:e2e:staff)
//   E2E_CC_URL        (http://localhost:8001)   Control Center base URL
//   E2E_CC_EMAIL      (admin@zenova.app)        CC super-admin email
//   E2E_CC_PASSWORD   (change-me)               CC super-admin password
//
// Note: the CC rate-limits login failures (10 per 5 min per IP). This suite
// sends exactly ONE wrong-password attempt, never a 429 probe — lockouts last
// 5 minutes and would also block the operator's own logins.
import process from 'node:process'
import { register } from 'node:module'
import { check, finish } from './helpers.mjs'

// Extensionless app-source imports need Metro-style resolution (ts-hooks.mjs).
register('./ts-hooks.mjs', import.meta.url)

const CC = (process.env.E2E_CC_URL ?? 'http://localhost:8001').replace(/\/+$/, '')
const EMAIL = process.env.E2E_CC_EMAIL ?? 'admin@zenova.app'
const PASSWORD = process.env.E2E_CC_PASSWORD ?? 'change-me'

// The app's shipped classification/parsing rules (src/services/staffModel.ts).
const {
  classifyStaffLogin,
  parseFleetDashboard,
  parseTokenVerify,
  parseFleetSchools,
  classifyFleetResult,
  classifySchoolsResult,
  classifyLastSeen,
  sortSchoolsForDrilldown,
} = await import(new URL('../../src/services/staffModel.ts', import.meta.url).href)

const j = async (r) => r.json().catch(() => ({}))
console.log(`CC: ${CC}   email: ${EMAIL}\n`)

// ── 1) CC reachable at all ──────────────────────────────────────────────────
const rootRes = await fetch(`${CC}/`)
const root = await j(rootRes)
check(
  'CC reachable (GET / 200 + service banner)',
  rootRes.status === 200 && root.service === 'ZENOVA Control Center',
  `status=${rootRes.status} service=${root.service}`,
)

// ── 2) Negative auth: the login path rejects bad credentials ────────────────
const badRes = await fetch(`${CC}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: 'definitely-not-the-password-e2e' }),
})
check('wrong password → 401', badRes.status === 401, `status=${badRes.status}`)
check(
  "app classifier maps 401 → 'invalid' (StaffLoginScreen shows invalid-credentials)",
  classifyStaffLogin(badRes.status) === 'invalid',
  `classify=${classifyStaffLogin(badRes.status)}`,
)

const verifyNoAuthRes = await fetch(`${CC}/api/v1/auth/verify`, {
  method: 'POST',
  headers: { Authorization: 'Bearer not-a-real-token' },
})
check('garbage token → /auth/verify 401', verifyNoAuthRes.status === 401, `status=${verifyNoAuthRes.status}`)

const dashNoAuthRes = await fetch(`${CC}/api/v1/monitoring/dashboard`)
check('no bearer → /monitoring/dashboard 401', dashNoAuthRes.status === 401, `status=${dashNoAuthRes.status}`)
check(
  "app classifier maps 401 → 'expired' (dashboard routes back to staff sign-in)",
  classifyFleetResult(dashNoAuthRes.status, null).kind === 'expired',
  `kind=${classifyFleetResult(dashNoAuthRes.status, null).kind}`,
)

const schoolsNoAuthRes = await fetch(`${CC}/api/v1/monitoring/schools`)
check('no bearer → /monitoring/schools 401', schoolsNoAuthRes.status === 401, `status=${schoolsNoAuthRes.status}`)
check(
  "app classifier maps schools 401 → 'expired'",
  classifySchoolsResult(schoolsNoAuthRes.status, null).kind === 'expired',
  `kind=${classifySchoolsResult(schoolsNoAuthRes.status, null).kind}`,
)

// ── 3) Staff login mints a bearer token ─────────────────────────────────────
const loginRes = await fetch(`${CC}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
})
const loginBody = await j(loginRes)
check('staff login 200', loginRes.status === 200, `status=${loginRes.status} body=${JSON.stringify(loginBody).slice(0, 120)}`)
const token = typeof loginBody.access_token === 'string' ? loginBody.access_token : ''
check('login returns a JWT-shaped access_token', token.split('.').length === 3 && token.length > 20, `len=${token.length}`)
check(
  "app classifier maps 200 → 'ok'",
  classifyStaffLogin(loginRes.status) === 'ok',
  `classify=${classifyStaffLogin(loginRes.status)}`,
)

const AUTH = { Authorization: `Bearer ${token}` }

// ── 4) The token is accepted and identifies the super admin ─────────────────
const verifyRes = await fetch(`${CC}/api/v1/auth/verify`, { method: 'POST', headers: AUTH })
const verifyBody = await j(verifyRes)
check('/auth/verify 200 with the minted token', verifyRes.status === 200, `status=${verifyRes.status}`)
check(
  'verify payload parses as valid:true (app parseTokenVerify)',
  parseTokenVerify(verifyBody) === true,
  `body=${JSON.stringify(verifyBody)}`,
)

// ── 5) Fleet overview: the dashboard the staff home renders ─────────────────
const dashRes = await fetch(`${CC}/api/v1/monitoring/dashboard`, { headers: AUTH })
const dashBody = await j(dashRes)
const fleet = parseFleetDashboard(dashBody)
check('/monitoring/dashboard 200 with bearer', dashRes.status === 200, `status=${dashRes.status} body=${JSON.stringify(dashBody).slice(0, 160)}`)
check(
  'dashboard payload parses into the app StaffFleet shape',
  fleet !== null,
  fleet ? `total=${fleet.totalCustomers} licenses=${fleet.activeLicenses} online=${fleet.onlineNow} window=${fleet.onlineWindowMinutes}min` : 'parse failed',
)
if (fleet) {
  check(
    'fleet numbers are non-negative integers',
    [fleet.totalCustomers, fleet.activeLicenses, fleet.onlineNow].every(
      (n) => Number.isInteger(n) && n >= 0,
    ),
    `total=${fleet.totalCustomers} licenses=${fleet.activeLicenses} online=${fleet.onlineNow}`,
  )
  check(
    'presence window is a positive number of minutes',
    Number.isInteger(fleet.onlineWindowMinutes) && fleet.onlineWindowMinutes > 0,
    `window=${fleet.onlineWindowMinutes}min`,
  )
  check(
    'online_now never exceeds total_customers',
    fleet.onlineNow <= fleet.totalCustomers,
    `online=${fleet.onlineNow} total=${fleet.totalCustomers}`,
  )
}
check(
  'classifyFleetResult(200, body) → ok',
  dashRes.status === 200 && classifyFleetResult(dashRes.status, dashBody).kind === 'ok',
  `kind=${classifyFleetResult(dashRes.status, dashBody).kind}`,
)

// ── 6) Per-school drill-down ────────────────────────────────────────────────
const schoolsRes = await fetch(`${CC}/api/v1/monitoring/schools`, { headers: AUTH })
const schoolsBody = await j(schoolsRes)
const schoolsResult = classifySchoolsResult(schoolsRes.status, schoolsBody)
check('/monitoring/schools 200 with bearer', schoolsRes.status === 200, `status=${schoolsRes.status}`)
check('schools payload parses via the app classifier → ok', schoolsResult.kind === 'ok', `kind=${schoolsResult.kind}`)
const schools = schoolsResult.kind === 'ok' ? schoolsResult.schools : []
check('at least one school in the fleet (seed with seed-cc-demo.py if empty)', schools.length > 0, `n=${schools.length}`)

// Wire contract per school row — exactly what parseFleetSchools and SchoolRow read.
const badRows = schools.filter(
  (s) =>
    !Number.isInteger(s.id) ||
    typeof s.name !== 'string' ||
    typeof s.schoolCode !== 'string' ||
    typeof s.version !== 'string' ||
    typeof s.online !== 'boolean' ||
    !(s.lastSeenAt === null || typeof s.lastSeenAt === 'string'),
)
check(
  `every school row carries the full drill-down shape (${schools.length - badRows.length}/${schools.length})`,
  badRows.length === 0 && schools.length > 0,
  badRows.length ? `bad ids: ${badRows.slice(0, 5).map((s) => s.id).join(', ')}` : 'all rows well-formed',
)

// last_seen_at is UTC-labelled on the wire (naive timestamps would shift every
// relative reading) — re-read the raw payload to assert the ISO suffix.
const rawSchools = Array.isArray(schoolsBody.schools) ? schoolsBody.schools : []
const nonUtc = rawSchools.filter(
  (s) => typeof s.last_seen_at === 'string' && !s.last_seen_at.endsWith('+00:00'),
)
check(
  'every last_seen_at is UTC-labelled (+00:00) or null',
  nonUtc.length === 0,
  nonUtc.length ? `offenders: ${nonUtc.slice(0, 3).map((s) => s.name).join(', ')}` : 'all labelled',
)

// ── 7) The two endpoints can never disagree about who is online ─────────────
// /monitoring/schools and /monitoring/dashboard must use the SAME presence
// window, so the headline count matches the drill-down rows.
const onlineInList = schools.filter((s) => s.online).length
check(
  'dashboard online_now == count of online schools in the drill-down',
  dashRes.status === 200 && fleet !== null && fleet.onlineNow === onlineInList,
  `dashboard=${fleet?.onlineNow} list=${onlineInList}`,
)
const windowInList = schoolsResult.kind === 'ok' ? schoolsResult.onlineWindowMinutes : 0
check(
  'both endpoints report the same presence window',
  fleet === null || fleet.onlineWindowMinutes === windowInList,
  `dashboard=${fleet?.onlineWindowMinutes} schools=${windowInList}`,
)

// ── 8) Presence semantics: online flag ↔ last-seen classification ───────────
// classifyLastSeen must agree with the CC's own online flag: online ⇒ heard
// from within the window; "never reported" ⇒ never online.
const nowMs = Date.now()
const mismatched = schools.filter((s) => {
  const seen = classifyLastSeen(s.lastSeenAt, nowMs)
  if (s.online) return !(seen.key === 'lastSeenMinutes' || seen.key === 'lastSeenHours')
  if (!s.lastSeenAt) return seen.key !== 'lastSeenNever'
  return !(seen.key === 'lastSeenHours' || seen.key === 'lastSeenDays')
})
check(
  `classifyLastSeen agrees with the online flag for every school (${schools.length - mismatched.length}/${schools.length})`,
  mismatched.length === 0,
  mismatched.length ? `mismatched: ${mismatched.slice(0, 3).map((s) => s.name).join(', ')}` : 'consistent',
)

// ── 9) Drill-down ordering: online schools surface first ────────────────────
const sorted = sortSchoolsForDrilldown(schools)
const sawOfflineBeforeOnline = (() => {
  let seenOffline = false
  for (const s of sorted) {
    if (!s.online) seenOffline = true
    else if (seenOffline) return true
  }
  return false
})()
check('sortSchoolsForDrilldown puts every online school before offline ones', !sawOfflineBeforeOnline, `n=${sorted.length}`)

// ── 10) The token is the ONLY path in: it expires with the CC's JWT TTL ─────
// (Verified as a shape check — an actually-expired token can't be produced
// without waiting an hour, so assert the classifier treats non-200 as a
// transient failure worth retrying rather than a logout.)
check(
  "app classifier maps 5xx → 'unavailable' (retryable, not a logout)",
  classifyFleetResult(503, null).kind === 'unavailable' && classifySchoolsResult(500, null).kind === 'unavailable',
  'fleet=unavailable schools=unavailable',
)

await finish('staff')
