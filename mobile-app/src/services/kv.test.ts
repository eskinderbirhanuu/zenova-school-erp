import { test } from "node:test"
import assert from "node:assert/strict"

import { kvDelete, kvGet, kvSet } from "./kv.ts"

function setPlatform(os: string): void {
  ;(globalThis as unknown as { __zenovaRnTest: { platformOS: string } }).__zenovaRnTest.platformOS = os
}

test("web key-value storage persists in localStorage so a reload keeps the session marker", async () => {
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key: string, value: string) => void data.set(key, String(value)),
    removeItem: (key: string) => void data.delete(key),
  }
  ;(globalThis as unknown as { localStorage?: unknown }).localStorage = storage
  setPlatform("web")
  try {
    await kvSet("zenova.test.key", "value-1")
    assert.equal(data.get("zenova.test.key"), "value-1")
    assert.equal(await kvGet("zenova.test.key"), "value-1")

    await kvSet("zenova.test.key", "value-2")
    assert.equal(await kvGet("zenova.test.key"), "value-2")

    await kvDelete("zenova.test.key")
    assert.equal(await kvGet("zenova.test.key"), null)
  } finally {
    setPlatform("ios")
    delete (globalThis as unknown as { localStorage?: unknown }).localStorage
  }
})

test("web key-value storage falls back to memory when localStorage is unavailable", async () => {
  setPlatform("web")
  try {
    await kvSet("zenova.mem.key", "mem-1")
    assert.equal(await kvGet("zenova.mem.key"), "mem-1")
    await kvDelete("zenova.mem.key")
    assert.equal(await kvGet("zenova.mem.key"), null)
  } finally {
    setPlatform("ios")
  }
})
