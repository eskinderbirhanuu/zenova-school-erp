import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import { defaultAnnouncement, fetchRemoteConfig, isVersionAtLeast, normalizeAnnouncement, pickAnnouncement } from "./config.ts"
import { setControlCenterUrlOverride } from "../config/app.ts"

const realFetch = globalThis.fetch
const realControlCenter = process.env.EXPO_PUBLIC_CONTROL_CENTER_URL

const FALLBACK = {
  minimum_version: "1.0.0",
  recommended_version: "1.0.0",
  maintenance_mode: false,
  message: "",
  features: {},
  announcement: defaultAnnouncement(),
}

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

test("the live config drives version gating, maintenance mode and features", async () => {
  const config = {
    minimum_version: "1.2.0",
    recommended_version: "1.4.0",
    maintenance_mode: true,
    message: "Back at 18:00",
    features: { chapa: false, push: true },
    announcement: {
      enabled: true,
      text: { en: "Welcome to ZENOVA", am: "እንኳን ደህና መጡ", om: "Baga nagaan dhuftan", ti: "እንቋዕ ደሓን መጻእኩም" },
    },
  }
  stubFetch(() => json(config))

  assert.deepEqual(await fetchRemoteConfig(), config)
  assert.equal(calls[0].url, "https://cc.test/api/v1/public/config")
})

test("the ZENOVA announcement block is validated: trimmed, capped, known languages only", () => {
  const ann = normalizeAnnouncement({
    enabled: true,
    text: { en: "  Hello  ", am: 5, om: "A".repeat(400), ti: "\u12cd\u12d5", fr: "Bonjour" },
    url: "https://ignored.example",
  })
  assert.equal(ann.enabled, true)
  assert.equal(ann.text.en, "Hello")
  assert.equal(ann.text.am, "")
  assert.equal(ann.text.om.length, 280)
  assert.equal(ann.text.ti, "\u12cd\u12d5")
  assert.deepEqual(Object.keys(ann.text).sort(), ["am", "en", "om", "ti"])
  assert.equal("fr" in ann.text, false)
  assert.equal("url" in ann, false)

  assert.deepEqual(normalizeAnnouncement(undefined), defaultAnnouncement())
  assert.equal(normalizeAnnouncement({ enabled: "yes" }).enabled, false)
  assert.equal(normalizeAnnouncement({ enabled: true, text: ["x"] }).text.en, "")
})

test("pickAnnouncement follows the active language and falls back to English", () => {
  const on = normalizeAnnouncement({
    enabled: true,
    text: { en: "English line", am: "\u12a0\u121b\u122d\u129b \u1218\u1201\u12dd", om: "", ti: "" },
  })
  assert.equal(pickAnnouncement(on, "am"), "\u12a0\u121b\u122d\u129b \u1218\u1201\u12dd")
  assert.equal(pickAnnouncement(on, "om"), "English line")
  assert.equal(pickAnnouncement(on, "ti"), "English line")
  assert.equal(pickAnnouncement(on, "en"), "English line")
  assert.equal(pickAnnouncement({ ...on, enabled: false }, "en"), null)
  assert.equal(pickAnnouncement(normalizeAnnouncement({ enabled: true, text: {} }), "en"), null)
  assert.equal(pickAnnouncement(null, "en"), null)
})

test("a config without an announcement keeps the bar off", async () => {
  stubFetch(() => json({ maintenance_mode: false }))
  const cfg = await fetchRemoteConfig()
  assert.equal(cfg.announcement.enabled, false)
  assert.equal(pickAnnouncement(cfg.announcement, "en"), null)
})

test("a partial config is completed with safe defaults", async () => {
  stubFetch(() => json({ maintenance_mode: true }))

  assert.deepEqual(await fetchRemoteConfig(), { ...FALLBACK, maintenance_mode: true })
})

test("every failure mode falls back instead of blocking the app", async () => {
  // Not configured at all.
  setControlCenterUrlOverride("")
  delete process.env.EXPO_PUBLIC_CONTROL_CENTER_URL
  stubFetch(() => json({}))
  assert.deepEqual(await fetchRemoteConfig(), FALLBACK)
  assert.equal(calls.length, 0)

  setControlCenterUrlOverride("https://cc.test")

  // HTTP error, unreachable host, and a body that is not JSON.
  stubFetch(() => json({ detail: "boom" }, 503))
  assert.deepEqual(await fetchRemoteConfig(), FALLBACK)

  stubFetch(() => Promise.reject(new TypeError("Network request failed")))
  assert.deepEqual(await fetchRemoteConfig(), FALLBACK)

  stubFetch(() => new Response("<html>gateway</html>", { status: 200 }))
  assert.deepEqual(await fetchRemoteConfig(), FALLBACK)
})

test("versions compare numerically, not as strings", async () => {
  assert.equal(isVersionAtLeast("1.0.0", "1.0.0"), true)
  assert.equal(isVersionAtLeast("1.2.0", "1.1.9"), true)
  assert.equal(isVersionAtLeast("1.9.0", "1.10.0"), false)
  assert.equal(isVersionAtLeast("2.0.0", "1.99.99"), true)
  assert.equal(isVersionAtLeast("1.0.0", "1.0.1"), false)
})

test("missing or malformed version segments count as zero", async () => {
  assert.equal(isVersionAtLeast("1.2", "1.2.0"), true)
  assert.equal(isVersionAtLeast("1.2.0", "1.2"), true)
  assert.equal(isVersionAtLeast("1.x.0", "1.0.0"), true)
  assert.equal(isVersionAtLeast("1.x.0", "1.1.0"), false)
  assert.equal(isVersionAtLeast("", "0.0.1"), false)
})
