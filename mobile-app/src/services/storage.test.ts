import { test, beforeEach } from "node:test"
import assert from "node:assert/strict"

import { kvDelete, kvSet } from "./kv.ts"
import {
  PARTNER_FEED_CACHE,
  bindStoredIdentity,
  clearStoredLocalUrl,
  clearStoredSchoolUrl,
  clearStoredSession,
  getSessionSnapshot,
  getStoredControlCenterUrl,
  getStoredLocalUrl,
  getStoredRefreshToken,
  getStoredSchoolBranding,
  getStoredSchoolUrl,
  getStoredToken,
  isSessionCurrent,
  normalizeSchoolUrl,
  readAccountCache,
  readCachedFeed,
  readCachedFeedEntry,
  rotateStoredSession,
  scopedStorageKey,
  setStoredControlCenterUrl,
  setStoredLocalUrl,
  setStoredSchoolBranding,
  setStoredSchoolUrl,
  setStoredSession,
  writeAccountCache,
  writeCachedFeed,
  type SessionSnapshot,
} from "./storage.ts"

const SCHOOL_A = "https://a.school.test"
const SCHOOL_B = "https://b.school.test"
const USER = "user-1"

/** The SecureStore stub publishes its reset on globalThis (see scripts/test). */
function resetSecureStore(): void {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
}

async function signIn(school = SCHOOL_A, userId = USER): Promise<void> {
  await setStoredSchoolUrl(school)
  await setStoredSession("access-1", "refresh-1", { schoolUrl: school, userId, roleName: "TEACHER" })
}

beforeEach(resetSecureStore)

// ---------------------------------------------------------------------------
// normalizeSchoolUrl
// ---------------------------------------------------------------------------

test("school URLs are normalized to a stable base", () => {
  assert.equal(normalizeSchoolUrl("https://school.test/"), "https://school.test")
  assert.equal(normalizeSchoolUrl("  https://school.test///  "), "https://school.test")
  assert.equal(normalizeSchoolUrl("HTTPS://School.Test"), "https://school.test")
  assert.equal(normalizeSchoolUrl("http://10.0.0.5:8000"), "http://10.0.0.5:8000")
})

test("school URLs that could leak credentials or smuggle a path are rejected", () => {
  for (const bad of [
    "ftp://school.test",
    "http://user:secret@school.test",
    "http://school.test?token=1",
    "http://school.test#frag",
    "school.test",
    "",
    "   ",
  ]) {
    assert.throws(() => normalizeSchoolUrl(bad), `expected ${JSON.stringify(bad)} to be rejected`)
  }
})

// ---------------------------------------------------------------------------
// school binding + session isolation
// ---------------------------------------------------------------------------

test("the school URL round-trips through its accessor", async () => {
  await setStoredSchoolUrl("https://school.test/")
  assert.equal(await getStoredSchoolUrl(), "https://school.test")

  await clearStoredSchoolUrl()
  assert.equal(await getStoredSchoolUrl(), null)
})

test("switching school wipes the previous account's session (no cross-school token bleed)", async () => {
  await signIn(SCHOOL_A)
  assert.ok(await getSessionSnapshot())

  await setStoredSchoolUrl(SCHOOL_B)

  assert.equal(await getSessionSnapshot(), null)
  assert.equal(await getStoredToken(), null)
  assert.equal(await getStoredSchoolUrl(), SCHOOL_B)
})

test("a session is only returned for the school it was created for", async () => {
  await signIn(SCHOOL_A)

  assert.equal(await getSessionSnapshot(SCHOOL_B), null)
  assert.ok(await getSessionSnapshot(SCHOOL_A))
  assert.equal((await getSessionSnapshot())?.accessToken, "access-1")
})

test("a session without a bound identity has no scope, so nothing account-scoped is readable", async () => {
  await setStoredSchoolUrl(SCHOOL_A)
  await setStoredSession("access-1", "refresh-1", null)

  const snapshot = await getSessionSnapshot()

  assert.ok(snapshot)
  assert.equal(snapshot.scope, null)
})

test("scoped keys are stable, account-specific and safe to store", async () => {
  await signIn(SCHOOL_A)
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot
  const userOne = scopedStorageKey("zenova.pending.attendance", snapshot)

  await setStoredSession("access-2", "refresh-2", { schoolUrl: SCHOOL_A, userId: "user-2", roleName: "TEACHER" })
  const other = (await getSessionSnapshot()) as SessionSnapshot
  const userTwo = scopedStorageKey("zenova.pending.attendance", other)

  assert.equal(userOne, scopedStorageKey("zenova.pending.attendance", snapshot))
  assert.notEqual(userOne, userTwo)
  assert.notEqual(userOne, scopedStorageKey("other-key", snapshot))
  assert.match(userOne, /^zenova\.scoped\.v2(\.[0-9a-f]{6,}){3}$/)
})

test("account scoping refuses to guess when there is no identity", async () => {
  await setStoredSchoolUrl(SCHOOL_A)
  await setStoredSession("access-1", "refresh-1", null)
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot

  assert.throws(() => scopedStorageKey("k", snapshot), /Account identity is unavailable/)
})

test("isSessionCurrent is true for the live session only", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot
  assert.equal(await isSessionCurrent(snapshot), true)

  await clearStoredSession()
  assert.equal(await isSessionCurrent(snapshot), false)
})

test("isSessionCurrent rejects a snapshot from a previous sign-in", async () => {
  await signIn(SCHOOL_A, USER)
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot

  await signIn(SCHOOL_A, "user-2")

  assert.equal(await isSessionCurrent(snapshot), false)
})

// ---------------------------------------------------------------------------
// session writes
// ---------------------------------------------------------------------------

test("a write against a stale generation is rejected instead of clobbering a newer session", async () => {
  await signIn()

  await assert.rejects(
    () => setStoredSession("stale", null, null, 12_345),
    /Session changed/,
  )
})

test("clearing the session drops the tokens but keeps the school", async () => {
  await signIn()

  await clearStoredSession()

  assert.equal(await getSessionSnapshot(), null)
  assert.equal(await getStoredToken(), null)
  assert.equal(await getStoredRefreshToken(), null)
  assert.equal(await getStoredSchoolUrl(), SCHOOL_A)
})

test("a legacy install's token keys are still readable", async () => {
  // Installs that predate the combined session record stored plain token keys.
  await setStoredSchoolUrl(SCHOOL_A)
  await kvDelete("zenova.session.v2")
  await kvSet("zenova.accessToken", "legacy-access")
  await kvSet("zenova.refreshToken", "legacy-refresh")

  assert.equal(await getStoredToken(), "legacy-access")
  assert.equal(await getStoredRefreshToken(), "legacy-refresh")

  const snapshot = await getSessionSnapshot()
  assert.equal(snapshot?.accessToken, "legacy-access")
  assert.equal(snapshot?.refreshToken, "legacy-refresh")
  assert.equal(snapshot?.scope, null)
  assert.equal(snapshot?.schoolUrl, SCHOOL_A)
})

test("rotating a session replaces both tokens", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot

  assert.equal(await rotateStoredSession(snapshot, "access-2", "refresh-2"), true)

  const rotated = await getSessionSnapshot()
  assert.equal(rotated?.accessToken, "access-2")
  assert.equal(rotated?.refreshToken, "refresh-2")
  assert.equal(rotated?.scope?.userId, USER)
})

test("rotation refuses a snapshot whose refresh token was already rotated", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot
  assert.equal(await rotateStoredSession(snapshot, "access-2", "refresh-2"), true)

  // Replaying the same snapshot must not overwrite the newer tokens.
  assert.equal(await rotateStoredSession(snapshot, "access-3", "refresh-3"), false)
  assert.equal((await getSessionSnapshot())?.accessToken, "access-2")
})

test("rotation refuses a snapshot from a previous sign-in", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot
  await clearStoredSession()
  await signIn()

  assert.equal(await rotateStoredSession(snapshot, "access-2", "refresh-2"), false)
})

test("binding the identity attaches the account to the session", async () => {
  await setStoredSchoolUrl(SCHOOL_A)
  await setStoredSession("access-1", "refresh-1", null)
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot

  assert.equal(await bindStoredIdentity(snapshot, USER, "PARENT"), true)

  const bound = await getSessionSnapshot()
  assert.deepEqual(bound?.scope, { schoolUrl: SCHOOL_A, userId: USER, roleName: "PARENT" })
})

test("binding refuses to re-point a session at a different account", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot

  assert.equal(await bindStoredIdentity(snapshot, "someone-else", "ADMIN"), false)
  assert.equal((await getSessionSnapshot())?.scope?.userId, USER)
})

test("binding refuses an empty identity and a stale snapshot", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot

  assert.equal(await bindStoredIdentity(snapshot, "", "TEACHER"), false)

  await setStoredSession("access-2", "refresh-2", null)
  assert.equal(await bindStoredIdentity(snapshot, "user-9", "TEACHER"), false)
})

// ---------------------------------------------------------------------------
// small caches
// ---------------------------------------------------------------------------

test("school branding round-trips and is null when absent or corrupt", async () => {
  assert.equal(await getStoredSchoolBranding(), null)

  await setStoredSchoolBranding({ primary_color: "#123456", tagline: "Learn" })
  assert.deepEqual(await getStoredSchoolBranding(), { primary_color: "#123456", tagline: "Learn" })

  await setStoredSchoolBranding(null)
  assert.equal(await getStoredSchoolBranding(), null)

  await kvSet("zenova.schoolBranding", "{not json")
  assert.equal(await getStoredSchoolBranding(), null)
})

test("a LAN endpoint override is stored per school code", async () => {
  await setStoredLocalUrl("Omega", "http://10.0.0.5:8000/")

  assert.equal(await getStoredLocalUrl("omega"), "http://10.0.0.5:8000")
  assert.equal(await getStoredLocalUrl("OMEGA"), "http://10.0.0.5:8000")
  assert.equal(await getStoredLocalUrl("other"), null)

  await clearStoredLocalUrl("Omega")
  assert.equal(await getStoredLocalUrl("omega"), null)

  // An empty value clears the override rather than storing "".
  await setStoredLocalUrl("omega", "http://10.0.0.5:8000")
  await setStoredLocalUrl("omega", "   ")
  assert.equal(await getStoredLocalUrl("omega"), null)
})

test("the Control Center override is trimmed and can be cleared (R5)", async () => {
  await setStoredControlCenterUrl("  https://cc.test///  ")
  assert.equal(await getStoredControlCenterUrl(), "https://cc.test")

  await setStoredControlCenterUrl("")
  assert.equal(await getStoredControlCenterUrl(), null)
})

test("the partner feed cache keeps its data and timestamp", async () => {
  const before = Date.now()
  await writeCachedFeed(PARTNER_FEED_CACHE, { partners: ["a"] })

  const entry = await readCachedFeedEntry<{ partners: string[] }>(PARTNER_FEED_CACHE)

  assert.deepEqual(entry?.data, { partners: ["a"] })
  assert.ok((entry?.savedAt ?? 0) >= before)
  assert.deepEqual(await readCachedFeed(PARTNER_FEED_CACHE), { partners: ["a"] })
})

test("a missing or corrupt feed cache reads as nothing", async () => {
  assert.equal(await readCachedFeed("zenova.missing"), null)
  assert.equal(await readCachedFeedEntry("zenova.missing"), null)

  await kvSet("zenova.corrupt", "}{")
  assert.equal(await readCachedFeed("zenova.corrupt"), null)
  assert.equal(await readCachedFeedEntry("zenova.corrupt"), null)
})

test("account caches are scoped to the live session", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot

  await writeAccountCache("home", { fees: 100 }, snapshot)
  assert.deepEqual((await readAccountCache<{ fees: number }>("home", snapshot))?.data, { fees: 100 })

  // A different account never sees that cache entry.
  await setStoredSession("access-2", "refresh-2", { schoolUrl: SCHOOL_A, userId: "user-2", roleName: "TEACHER" })
  const other = (await getSessionSnapshot()) as SessionSnapshot
  assert.equal(await readAccountCache("home", other), null)

  // A stale snapshot reads as nothing rather than serving another account's data.
  await clearStoredSession()
  assert.equal(await readAccountCache("home", snapshot), null)
})

test("account cache writes are refused without a bound identity", async () => {
  await signIn()
  const snapshot = (await getSessionSnapshot()) as SessionSnapshot
  const unscoped = { ...snapshot, scope: null } as SessionSnapshot

  await writeAccountCache("home", { fees: 1 }, unscoped)

  assert.equal(await readAccountCache("home", unscoped), null)
})
