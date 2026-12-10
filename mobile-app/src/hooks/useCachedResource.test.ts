import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, renderHook, waitFor, type HookHarness } from "../../scripts/test/react-harness.ts"
import { useCachedResource, formatFreshness, type CachedResource } from "./useCachedResource.ts"
import {
  clearStoredSession,
  getSessionSnapshot,
  readAccountCache,
  setStoredSchoolUrl,
  setStoredSession,
  writeAccountCache,
  type SessionSnapshot,
} from "../services/storage.ts"

const SCHOOL = "https://school.test"
const CACHE_KEY = "portal.home"

interface Fees {
  fees: number
}

function resetSecureStore(): void {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
}

async function signedInSnapshot(): Promise<SessionSnapshot> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "user-1",
    roleName: "PARENT",
  })
  const snapshot = await getSessionSnapshot()
  assert.ok(snapshot, "test setup: a session should exist")
  return snapshot
}

/** A promise the test resolves by hand, so the cached copy is observable first. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (error: unknown) => void } {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

let mounted: HookHarness<CachedResource<Fees>> | null = null
beforeEach(resetSecureStore)
afterEach(async () => {
  await mounted?.unmount()
  mounted = null
})

test("serves the cached copy first, then the fresh one", async () => {
  const snapshot = await signedInSnapshot()
  await writeAccountCache(CACHE_KEY, { fees: 1 }, snapshot)
  const fresh = deferred<Fees>()
  const loader = (): Promise<Fees> => fresh.promise

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness

  await waitFor(() => harness.result.current.data?.fees === 1, { label: "the cached copy" })
  assert.equal(harness.result.current.loading, true, "the background refresh is still running")
  assert.ok(typeof harness.result.current.freshness === "number", "the cached copy carries its timestamp")

  fresh.resolve({ fees: 2 })
  await waitFor(() => harness.result.current.data?.fees === 2, { label: "the fresh copy" })
  assert.equal(harness.result.current.loading, false)
  assert.equal(harness.result.current.error, "")
  assert.equal(harness.result.current.sessionExpired, false)
})

test("the fresh response replaces the cache", async () => {
  const snapshot = await signedInSnapshot()
  await writeAccountCache(CACHE_KEY, { fees: 1 }, snapshot)

  const loader = async (): Promise<Fees> => ({ fees: 9 })
  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness

  await waitFor(() => harness.result.current.data?.fees === 9, { label: "the fresh copy" })

  // The hook writes the cache right after publishing the data; poll for it
  // rather than sleeping a guessed interval.
  let cached = await readAccountCache<Fees>(CACHE_KEY, snapshot)
  for (let attempt = 0; attempt < 40 && cached?.data.fees !== 9; attempt += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
    })
    cached = await readAccountCache<Fees>(CACHE_KEY, snapshot)
  }
  assert.deepEqual(cached?.data, { fees: 9 }, "offline reads after this load must see the newer data")
})

test("with no cache it stays loading until the network answers", async () => {
  await signedInSnapshot()
  const fresh = deferred<Fees>()
  const loader = (): Promise<Fees> => fresh.promise

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness

  assert.equal(harness.result.current.data, null)
  assert.equal(harness.result.current.loading, true)

  fresh.resolve({ fees: 3 })
  await waitFor(() => harness.result.current.data?.fees === 3, { label: "the network copy" })
  assert.equal(harness.result.current.loading, false)
})

test("a missing session reports sessionExpired without calling the loader", async () => {
  let calls = 0
  const loader = async (): Promise<Fees> => {
    calls += 1
    return { fees: 1 }
  }

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness

  await waitFor(() => harness.result.current.loading === false, { label: "the hook to settle" })
  assert.equal(harness.result.current.sessionExpired, true)
  assert.equal(calls, 0, "no request may be attempted for a signed-out session")
})

test("a loader failure surfaces its message and stops loading", async () => {
  await signedInSnapshot()
  const loader = async (): Promise<Fees> => {
    throw new Error("School server unreachable")
  }

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness

  await waitFor(() => harness.result.current.loading === false, { label: "the hook to settle" })
  assert.equal(harness.result.current.error, "School server unreachable")
  assert.equal(harness.result.current.sessionExpired, false)
  assert.equal(harness.result.current.data, null)
})

test("a non-Error rejection still yields a readable message", async () => {
  await signedInSnapshot()
  const loader = (): Promise<Fees> => Promise.reject("nope")

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness

  await waitFor(() => harness.result.current.loading === false, { label: "the hook to settle" })
  assert.equal(harness.result.current.error, "Load failed")
})

test("reload() refetches", async () => {
  await signedInSnapshot()
  let calls = 0
  const loader = async (): Promise<Fees> => {
    calls += 1
    return { fees: calls }
  }

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness
  await waitFor(() => harness.result.current.data?.fees === 1, { label: "the first load" })

  await act(async () => {
    harness.result.current.reload()
  })

  await waitFor(() => harness.result.current.data?.fees === 2, { label: "the reloaded copy" })
  assert.equal(calls, 2)
})

test("signing out mid-load discards the response instead of showing it", async () => {
  await signedInSnapshot()
  const fresh = deferred<Fees>()
  const loader = (): Promise<Fees> => fresh.promise

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  mounted = harness
  assert.equal(harness.result.current.loading, true)

  await clearStoredSession()
  fresh.resolve({ fees: 4 })
  await waitFor(() => harness.result.current.loading === false, { label: "the hook to settle" })

  assert.equal(harness.result.current.data, null, "a response for a dead session must not be rendered")
})

test("an unmount cancels the in-flight load", async () => {
  await signedInSnapshot()
  const fresh = deferred<Fees>()
  const loader = (): Promise<Fees> => fresh.promise

  const harness = await renderHook(() => useCachedResource(loader, CACHE_KEY))
  assert.equal(harness.result.current.loading, true)

  await harness.unmount()
  fresh.resolve({ fees: 5 })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
  })

  assert.equal(harness.result.current.data, null, "no state update may land on an unmounted screen")
})

test("formatFreshness describes age in the coarsest useful unit", () => {
  const now = Date.now()
  assert.equal(formatFreshness(null), null)
  assert.equal(formatFreshness(now), "just now")
  assert.equal(formatFreshness(now - 5 * 60_000), "5m ago")
  assert.equal(formatFreshness(now - 3 * 3_600_000), "3h ago")
  assert.equal(formatFreshness(now - 2 * 86_400_000), "2d ago")
  // A clock that moved backwards must not print a negative age.
  assert.equal(formatFreshness(now + 60_000), "just now")
})
