import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import { checkConnection } from "./connection.ts"

const realFetch = globalThis.fetch

let calls: { url: string }[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function stubFetch(handler: (url: string) => Response | Promise<Response>): void {
  calls = []
  globalThis.fetch = ((input: unknown) => {
    calls.push({ url: String(input) })
    return handler(String(input))
  }) as unknown as typeof fetch
}

beforeEach(() => {
  stubFetch(() => json({ status: "alive" }))
})

afterEach(() => {
  globalThis.fetch = realFetch
})

test("a reachable school LAN server reads as local", async () => {
  assert.equal(await checkConnection("http://10.0.0.5:8000"), "local")
  assert.equal(calls[0].url, "http://10.0.0.5:8000/api/v1/health/live")

  assert.equal(await checkConnection("http://localhost:8000"), "local")
  assert.equal(await checkConnection("http://zenova-server"), "local")
})

test("a reachable public school domain reads as cloud", async () => {
  assert.equal(await checkConnection("https://omega.zenova.et"), "cloud")
})

test("an unreachable server reads as offline regardless of its address", async () => {
  stubFetch(() => Promise.reject(new TypeError("Network request failed")))
  assert.equal(await checkConnection("http://10.0.0.5:8000"), "offline")

  stubFetch(() => json({ detail: "down" }, 503))
  assert.equal(await checkConnection("https://omega.zenova.et"), "offline")
})

test("a hung server times out as offline", async () => {
  stubFetch((_url) => new Promise<Response>((_resolve, reject) => {
    // The probe aborts on its own timer; mirror what fetch does with a signal.
    setTimeout(() => reject(new TypeError("aborted")), 5)
  }))

  assert.equal(await checkConnection("http://10.0.0.5:8000", 10), "offline")
})

test("the classification is display-only and never throws", async () => {
  // A nonsense base URL must produce a state, not an exception.
  assert.equal(await checkConnection("not a url"), "cloud")
})
