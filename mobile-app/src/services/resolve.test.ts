import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import { pickBaseUrl, probeLocalEndpoint, resolveSchool } from "./resolve.ts"
import { setControlCenterUrlOverride } from "../config/app.ts"

type FetchInit = { method?: string; body?: string; signal?: AbortSignal }
type Call = { url: string; init?: FetchInit }

const realFetch = globalThis.fetch
const realControlCenter = process.env.EXPO_PUBLIC_CONTROL_CENTER_URL

let calls: Call[] = []

/**
 * Install a fetch double. `handler` sees the request and returns a Response;
 * the recorded calls let a test assert *which* URLs were contacted — the whole
 * point of the LAN policy is that some URLs are never tried.
 */
function stubFetch(handler: (url: string, init?: FetchInit) => Response | Promise<Response>): void {
  calls = []
  globalThis.fetch = ((input: unknown, init?: FetchInit) => {
    const url = String(input)
    calls.push({ url, init })
    return handler(url, init)
  }) as unknown as typeof fetch
}

beforeEach(() => {
  setControlCenterUrlOverride("https://cc.test")
  process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = "https://cc.test"
})

afterEach(() => {
  globalThis.fetch = realFetch
  if (realControlCenter === undefined) delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  else process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = realControlCenter
  setControlCenterUrlOverride("")
})

// ---------------------------------------------------------------------------
// resolveSchool
// ---------------------------------------------------------------------------

test("an empty school id never reaches the network", async () => {
  stubFetch(() => new Response("{}"))

  assert.deepEqual(await resolveSchool("   "), {
    found: false,
    kind: "invalid",
    error: "code is required",
  })
  assert.equal(calls.length, 0)
})

test("a missing Control Center URL is a config error, not 'school not found'", async () => {
  setControlCenterUrlOverride("")
  delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  stubFetch(() => new Response("{}"))

  const result = await resolveSchool("omega")

  assert.equal(result.found, false)
  assert.equal(result.kind, "config")
  assert.equal(result.error, "no control center configured")
  assert.equal(calls.length, 0)
})

test("a known school resolves with its branding, features and LAN endpoint", async () => {
  const school = {
    name: "Omega Academy",
    domain: "omega.zenova.et",
    code: "omega",
    api_url: "https://omega.zenova.et",
    local_url: "http://10.0.0.5:8000",
    branding: { primary_color: "#123456" },
    features: { chapa: false },
    license_status: "active",
    locked: false,
  }
  stubFetch(() => new Response(JSON.stringify({ found: true, school }), { status: 200 }))

  const result = await resolveSchool("  omega  ")

  assert.equal(result.kind, "found")
  assert.equal(result.found, true)
  assert.deepEqual(result.school, school)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, "https://cc.test/api/v1/public/schools/resolve")
  assert.equal(calls[0].init?.method, "POST")
  // The id is trimmed before it is sent.
  assert.deepEqual(JSON.parse(calls[0].init?.body ?? "{}"), { code: "omega" })
})

test("an authoritative miss is reported as not_found", async () => {
  stubFetch(() => new Response(JSON.stringify({ found: false }), { status: 200 }))

  const result = await resolveSchool("nope")

  assert.equal(result.found, false)
  assert.equal(result.kind, "not_found")
})

test("an HTTP error is still a not_found, and an unparsable body is handled", async () => {
  stubFetch(() => new Response("not json", { status: 200 }))
  assert.equal((await resolveSchool("omega")).kind, "not_found")

  stubFetch(() => new Response(JSON.stringify({ detail: "bad" }), { status: 404 }))
  assert.equal((await resolveSchool("omega")).kind, "not_found")
})

test("a transport failure is a network error, not a missing school (R1)", async () => {
  stubFetch(() => Promise.reject(new Error("offline")))

  const result = await resolveSchool("omega")

  assert.equal(result.found, false)
  assert.equal(result.kind, "network")
  assert.equal(result.error, "resolve failed")
})

// ---------------------------------------------------------------------------
// probeLocalEndpoint
// ---------------------------------------------------------------------------

test("a reachable LAN endpoint is normalised before use", async () => {
  stubFetch(() => new Response("{}", { status: 200 }))

  assert.equal(await probeLocalEndpoint("http://10.0.0.5:8000///"), "http://10.0.0.5:8000")
  assert.equal(calls[0].url, "http://10.0.0.5:8000/api/v1/health/live")
})

test("an unreachable or unhealthy LAN endpoint yields null", async () => {
  stubFetch(() => new Response("nope", { status: 503 }))
  assert.equal(await probeLocalEndpoint("http://10.0.0.5:8000"), null)

  stubFetch(() => Promise.reject(new Error("ECONNREFUSED")))
  assert.equal(await probeLocalEndpoint("http://10.0.0.5:8000"), null)

  // No candidate means no request at all.
  calls = []
  assert.equal(await probeLocalEndpoint(""), null)
  assert.equal(calls.length, 0)
})

test("the probe gives up when the server hangs", async () => {
  stubFetch((_url, init) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))
  }))

  assert.equal(await probeLocalEndpoint("http://10.0.0.5:8000", 10), null)
})

// ---------------------------------------------------------------------------
// pickBaseUrl
// ---------------------------------------------------------------------------

test("the account's saved override wins when it answers", async () => {
  stubFetch((url) => new Response("{}", { status: url.startsWith("http://override") ? 200 : 500 }))

  assert.equal(
    await pickBaseUrl({ api_url: "https://omega.zenova.et", local_url: "http://10.0.0.5:8000" }, "http://override:9000"),
    "http://override:9000",
  )
  assert.equal(calls.length, 1)
})

test("the resolve-provided local_url is used when the override is dead", async () => {
  stubFetch((url) => new Response("{}", { status: url.startsWith("http://10.0.0.5") ? 200 : 500 }))

  assert.equal(
    await pickBaseUrl({ api_url: "https://omega.zenova.et", local_url: "http://10.0.0.5:8000" }, "http://override:9000"),
    "http://10.0.0.5:8000",
  )
})

test("without a reachable LAN endpoint the cloud API is used and no unprobed URL is followed", async () => {
  stubFetch(() => new Response("nope", { status: 503 }))

  const base = await pickBaseUrl(
    { api_url: "https://omega.zenova.et/", local_url: "http://10.0.0.5:8000" },
    "http://override:9000",
  )

  assert.equal(base, "https://omega.zenova.et")
  // Both candidates were probed; the cloud API itself was never probed, so the
  // only requests were health checks against the two LAN candidates.
  assert.deepEqual(
    calls.map((call) => call.url),
    ["http://override:9000/api/v1/health/live", "http://10.0.0.5:8000/api/v1/health/live"],
  )
})

test("a school with no LAN endpoint costs no request at all", async () => {
  stubFetch(() => new Response("{}", { status: 200 }))

  assert.equal(await pickBaseUrl({ api_url: "https://omega.zenova.et", local_url: null }), "https://omega.zenova.et")
  assert.equal(calls.length, 0)
})
