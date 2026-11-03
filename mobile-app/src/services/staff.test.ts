import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  clearStoredStaffToken,
  fetchStaffFleet,
  fetchStaffSchools,
  getStoredStaffToken,
  staffLogin,
  staffLogout,
  verifyStaffToken,
} from "./staff.ts"
import { setControlCenterUrlOverride } from "../config/app.ts"
import { getSessionSnapshot, setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const realFetch = globalThis.fetch
const realControlCenter = process.env.EXPO_PUBLIC_CONTROL_CENTER_URL

type Init = { method?: string; headers?: Record<string, string>; body?: string }
type Call = { url: string; method: string; headers: Record<string, string>; body?: string }

let calls: Call[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function stubFetch(handler: () => Response | Promise<Response>): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    calls.push({ url, method: init?.method ?? "GET", headers: init?.headers ?? {}, body: init?.body })
    return handler()
  }) as unknown as typeof fetch
}

/** Sign a staff member in so a token is stored for the dashboard calls. */
async function staffSignIn(): Promise<void> {
  stubFetch(() => json({ access_token: "staff-token-1" }))
  assert.equal(await staffLogin("staff@zenova.app", "secret"), "ok")
}

const fleet = {
  total_customers: 12,
  active_licenses: 10,
  online_now: 7,
  online_window_minutes: 60,
}

const schools = {
  schools: [
    {
      id: 1,
      name: "Omega Academy",
      school_code: "omega",
      version: "1.2.0",
      online: true,
      last_seen_at: "2026-10-24T08:00:00Z",
    },
  ],
  online_window_minutes: 60,
}

beforeEach(() => {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  setControlCenterUrlOverride("https://cc.test")
  process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = "https://cc.test"
})

afterEach(() => {
  globalThis.fetch = realFetch
  setControlCenterUrlOverride("")
  if (realControlCenter === undefined) delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  else process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = realControlCenter
})

// ---------------------------------------------------------------------------
// sign-in / sign-out
// ---------------------------------------------------------------------------

test("a staff sign-in stores the token under its own key", async () => {
  stubFetch(() => json({ access_token: "staff-token-1" }))

  assert.equal(await staffLogin("staff@zenova.app", "secret"), "ok")
  assert.equal(await getStoredStaffToken(), "staff-token-1")

  assert.equal(calls[0].url, "https://cc.test/api/v1/auth/login")
  assert.equal(calls[0].method, "POST")
  assert.deepEqual(JSON.parse(calls[0].body ?? "null"), {
    email: "staff@zenova.app",
    password: "secret",
  })
})

test("the staff token never collides with a school session", async () => {
  await setStoredSchoolUrl("https://school.test")
  await setStoredSession("school-access", "school-refresh", null)
  await staffSignIn()

  assert.equal(await getStoredStaffToken(), "staff-token-1")
  assert.equal((await getSessionSnapshot())?.accessToken, "school-access")

  await staffLogout()
  assert.equal(await getStoredStaffToken(), null)
  assert.equal((await getSessionSnapshot())?.accessToken, "school-access")
})

test("a rejected sign-in stores nothing and says why", async () => {
  stubFetch(() => json({ detail: "Invalid credentials" }, 401))

  assert.equal(await staffLogin("staff@zenova.app", "wrong"), "invalid")
  assert.equal(await getStoredStaffToken(), null)
})

test("rate limiting and network failures are reported distinctly", async () => {
  stubFetch(() => json({ detail: "Too many attempts" }, 429))
  assert.equal(await staffLogin("staff@zenova.app", "secret"), "rate_limited")

  stubFetch(() => Promise.reject(new TypeError("Network request failed")))
  assert.equal(await staffLogin("staff@zenova.app", "secret"), "network")

  stubFetch(() => json({ detail: "boom" }, 500))
  assert.equal(await staffLogin("staff@zenova.app", "secret"), "network")
})

test("an unusable Control Center URL is caught before any request", async () => {
  setControlCenterUrlOverride("")
  delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  stubFetch(() => json({ access_token: "x" }))

  assert.equal(await staffLogin("staff@zenova.app", "secret"), "unconfigured")
  assert.equal(calls.length, 0)
})

test("a 200 without a token stores nothing (pinned: the dashboard then asks for a sign-in)", async () => {
  stubFetch(() => json({ message: "ok" }))

  assert.equal(await staffLogin("staff@zenova.app", "secret"), "ok")
  assert.equal(await getStoredStaffToken(), null)
  assert.deepEqual(await fetchStaffFleet(), { kind: "expired" })
})

test("signing out drops the token", async () => {
  await staffSignIn()
  await clearStoredStaffToken()
  assert.equal(await getStoredStaffToken(), null)
})

// ---------------------------------------------------------------------------
// fleet dashboard
// ---------------------------------------------------------------------------

test("the fleet overview is fetched with the staff bearer token", async () => {
  await staffSignIn()
  stubFetch(() => json(fleet))

  const outcome = await fetchStaffFleet()

  assert.deepEqual(outcome, {
    kind: "ok",
    fleet: { totalCustomers: 12, activeLicenses: 10, onlineNow: 7, onlineWindowMinutes: 60 },
  })
  assert.equal(calls[0].url, "https://cc.test/api/v1/monitoring/dashboard")
  assert.equal(calls[0].headers.Authorization, "Bearer staff-token-1")
})

test("a fleet payload without a presence window uses the documented default", async () => {
  await staffSignIn()
  stubFetch(() => json({ total_customers: 1, active_licenses: 1, online_now: 0 }))

  const outcome = await fetchStaffFleet()

  assert.ok(outcome.kind === "ok")
  assert.equal(outcome.fleet.onlineWindowMinutes, 120)
})

test("the fleet dashboard distinguishes a dead session from an outage", async () => {
  await staffSignIn()

  stubFetch(() => json({ detail: "expired" }, 401))
  assert.deepEqual(await fetchStaffFleet(), { kind: "expired" })

  stubFetch(() => json({ detail: "down" }, 500))
  assert.deepEqual(await fetchStaffFleet(), { kind: "unavailable" })

  stubFetch(() => Promise.reject(new TypeError("Network request failed")))
  assert.deepEqual(await fetchStaffFleet(), { kind: "unavailable" })

  stubFetch(() => json({ total_customers: "many" }))
  assert.deepEqual(await fetchStaffFleet(), { kind: "unavailable" })
})

test("without a staff token the dashboard reports a dead session and sends nothing", async () => {
  stubFetch(() => json(fleet))

  assert.deepEqual(await fetchStaffFleet(), { kind: "expired" })
  assert.equal(calls.length, 0)
})

test("an unusable Control Center is unavailable, not expired", async () => {
  await staffSignIn()
  setControlCenterUrlOverride("")
  delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  stubFetch(() => json(fleet))

  assert.deepEqual(await fetchStaffFleet(), { kind: "unavailable" })
  assert.equal(calls.length, 0)
})

// ---------------------------------------------------------------------------
// per-school drill-down
// ---------------------------------------------------------------------------

test("the school drill-down maps the CC's rows", async () => {
  await staffSignIn()
  stubFetch(() => json(schools))

  const outcome = await fetchStaffSchools()

  assert.deepEqual(outcome, {
    kind: "ok",
    schools: [
      {
        id: 1,
        name: "Omega Academy",
        schoolCode: "omega",
        version: "1.2.0",
        online: true,
        lastSeenAt: "2026-10-24T08:00:00Z",
      },
    ],
    onlineWindowMinutes: 60,
  })
  assert.equal(calls[0].url, "https://cc.test/api/v1/monitoring/schools")
})

test("the drill-down also distinguishes a dead session from an outage", async () => {
  await staffSignIn()

  stubFetch(() => json({ detail: "expired" }, 403))
  assert.deepEqual(await fetchStaffSchools(), { kind: "expired" })

  stubFetch(() => json({ detail: "down" }, 502))
  assert.deepEqual(await fetchStaffSchools(), { kind: "unavailable" })

  stubFetch(() => json({ schools: "nope" }))
  assert.deepEqual(await fetchStaffSchools(), { kind: "unavailable" })
})

test("the drill-down needs a token too", async () => {
  stubFetch(() => json(schools))

  assert.deepEqual(await fetchStaffSchools(), { kind: "expired" })
  assert.equal(calls.length, 0)
})

// ---------------------------------------------------------------------------
// token verification
// ---------------------------------------------------------------------------

test("token verification reports ok, rejected and unreachable", async () => {
  await staffSignIn()

  stubFetch(() => json({ valid: true }))
  assert.equal(await verifyStaffToken(), "ok")
  assert.equal(calls[0].url, "https://cc.test/api/v1/auth/verify")
  assert.equal(calls[0].headers.Authorization, "Bearer staff-token-1")

  stubFetch(() => json({ valid: false }))
  assert.equal(await verifyStaffToken(), "rejected")

  // Re-sign in — verifyStaffToken clears the token on rejection (ZEN-034)
  await staffSignIn()
  stubFetch(() => json({ detail: "expired" }, 401))
  assert.equal(await verifyStaffToken(), "rejected")

  stubFetch(() => json({ detail: "boom" }, 500))
  assert.equal(await verifyStaffToken(), "unreachable")

  stubFetch(() => Promise.reject(new TypeError("Network request failed")))
  assert.equal(await verifyStaffToken(), "unreachable")
})

test("verification without a token is unreachable (nothing to verify)", async () => {
  stubFetch(() => json({ valid: true }))

  assert.equal(await verifyStaffToken(), "unreachable")
  assert.equal(calls.length, 0)
})
