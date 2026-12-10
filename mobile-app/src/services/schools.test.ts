import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import { searchSchools } from "./schools.ts"
import { setControlCenterUrlOverride } from "../config/app.ts"

const realFetch = globalThis.fetch
const realControlCenter = process.env.EXPO_PUBLIC_CONTROL_CENTER_URL

let calls: { url: string }[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function stubFetch(handler: () => Response | Promise<Response>): void {
  calls = []
  globalThis.fetch = ((input: unknown) => {
    calls.push({ url: String(input) })
    return handler()
  }) as unknown as typeof fetch
}

beforeEach(() => {
  setControlCenterUrlOverride("https://cc.test")
  process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = "https://cc.test"
})

afterEach(() => {
  globalThis.fetch = realFetch
  setControlCenterUrlOverride("")
  if (realControlCenter === undefined) delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  else process.env.EXPO_PUBLIC_CONTROL_CENTER_URL = realControlCenter
})

test("a search asks the Control Center and returns the matches", async () => {
  const schools = [{ name: "Omega Academy", domain: "omega.zenova.et", code: "omega" }]
  stubFetch(() => json({ schools }))

  assert.deepEqual(await searchSchools("om ega"), schools)
  assert.equal(calls[0].url, "https://cc.test/api/v1/public/schools?search=om%20ega")
})

test("a search is impossible without a Control Center, and says so by returning nothing", async () => {
  setControlCenterUrlOverride("")
  delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  stubFetch(() => json({ schools: [] }))

  assert.deepEqual(await searchSchools("omega"), [])
  assert.equal(calls.length, 0)
})

test("a failing search degrades to an empty list so the user can type the address", async () => {
  stubFetch(() => json({ detail: "boom" }, 500))
  assert.deepEqual(await searchSchools("omega"), [])

  stubFetch(() => Promise.reject(new TypeError("Network request failed")))
  assert.deepEqual(await searchSchools("omega"), [])

  stubFetch(() => json({ schools: "nope" }))
  assert.deepEqual(await searchSchools("omega"), [])
})
