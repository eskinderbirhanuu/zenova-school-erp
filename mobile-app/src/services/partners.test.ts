import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import { fetchPartnerFeed } from "./partners.ts"
import { FALLBACK_PARTNERS } from "../config/partners.ts"
import { setControlCenterUrlOverride } from "../config/app.ts"
import { PARTNER_FEED_CACHE, readCachedFeed, writeCachedFeed } from "./storage.ts"

const realFetch = globalThis.fetch
const realControlCenter = process.env.EXPO_PUBLIC_CONTROL_CENTER_URL

type Call = { url: string }

let calls: Call[] = []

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

const livePartners = [
  { name: "ethio telecom", tagline: "Connectivity Partner" },
  { name: "Telebirr", tagline: "Mobile Money" },
]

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

test("the live feed is used and cached for the next launch", async () => {
  stubFetch(() => json({ partners: livePartners }))

  assert.deepEqual(await fetchPartnerFeed(), livePartners)

  assert.equal(calls[0].url, "https://cc.test/api/v1/public/partners")
  assert.deepEqual(await readCachedFeed(PARTNER_FEED_CACHE), livePartners)
})

test("without a Control Center the bundled list is shown and nothing is requested", async () => {
  setControlCenterUrlOverride("")
  delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  stubFetch(() => json({}))

  assert.deepEqual(await fetchPartnerFeed(), FALLBACK_PARTNERS)
  assert.equal(calls.length, 0)
})

test("without a Control Center a cached feed from a previous launch wins", async () => {
  setControlCenterUrlOverride("")
  delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  await writeCachedFeed(PARTNER_FEED_CACHE, livePartners)
  stubFetch(() => json({}))

  assert.deepEqual(await fetchPartnerFeed(), livePartners)
  assert.equal(calls.length, 0)
})

test("a failing or unreachable feed falls back to the cache, then to the bundled list", async () => {
  stubFetch(() => json({ detail: "boom" }, 500))
  assert.deepEqual(await fetchPartnerFeed(), FALLBACK_PARTNERS)

  await writeCachedFeed(PARTNER_FEED_CACHE, livePartners)
  stubFetch(() => Promise.reject(new TypeError("Network request failed")))
  assert.deepEqual(await fetchPartnerFeed(), livePartners)
})

test("an empty cached list is treated as no cache", async () => {
  await writeCachedFeed(PARTNER_FEED_CACHE, [])
  stubFetch(() => json({ detail: "boom" }, 500))

  assert.deepEqual(await fetchPartnerFeed(), FALLBACK_PARTNERS)
})

test("a response without a partners array falls back to the bundled list", async () => {
  stubFetch(() => json({ partners: "nope" }))

  assert.deepEqual(await fetchPartnerFeed(), FALLBACK_PARTNERS)
  // The fallback is cached too, so a later offline launch still shows a ticker.
  assert.deepEqual(await readCachedFeed(PARTNER_FEED_CACHE), FALLBACK_PARTNERS)
})
