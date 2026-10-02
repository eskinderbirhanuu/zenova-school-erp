const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const vm = require("node:vm")
const ts = require("typescript")

function loadStorage(values = new Map()) {
  const file = path.join(__dirname, "../src/services/storage.ts")
  const source = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  const exports = {}
  vm.runInNewContext(source, {
    exports,
    URL,
    require: (name) => {
      assert.equal(name, "./kv")
      return {
        kvGet: async (key) => values.get(key) ?? null,
        kvSet: async (key, value) => { values.set(key, value) },
        kvDelete: async (key) => { values.delete(key) },
      }
    },
  })
  return exports
}

test("a session without a refresh token removes the previous account's refresh token", async () => {
  const storage = loadStorage()
  await storage.setStoredSession("old-access", "old-refresh")
  await storage.setStoredSession("new-access", null)
  assert.equal(await storage.getStoredToken(), "new-access")
  assert.equal(await storage.getStoredRefreshToken(), null)
})

test("token rotation replaces both stored tokens", async () => {
  const storage = loadStorage()
  await storage.setStoredSession("old-access", "old-refresh")
  await storage.setStoredSession("new-access", "new-refresh")
  assert.equal(await storage.getStoredToken(), "new-access")
  assert.equal(await storage.getStoredRefreshToken(), "new-refresh")
})

test("sign-out removes both stored tokens", async () => {
  const storage = loadStorage()
  await storage.setStoredSession("access", "refresh")
  await storage.clearStoredSession()
  assert.equal(await storage.getStoredToken(), null)
  assert.equal(await storage.getStoredRefreshToken(), null)
})

async function signIn(storage, userId, schoolUrl = "https://school.test") {
  await storage.setStoredSchoolUrl(schoolUrl)
  await storage.setStoredSession(`access-${userId}`, `refresh-${userId}`, { schoolUrl: storage.normalizeSchoolUrl(schoolUrl), userId, roleName: "TEACHER" })
  return storage.getSessionSnapshot(schoolUrl)
}

test("account caches survive logout and reboot but never cross account or school boundaries", async () => {
  const values = new Map()
  let storage = loadStorage(values)
  let alice = await signIn(storage, "alice")
  await storage.writeAccountCache("dashboard", { name: "Alice" }, alice)
  await storage.clearStoredSession()
  const bob = await signIn(storage, "bob")
  assert.equal(await storage.readAccountCache("dashboard", bob), null)
  assert.equal(await storage.readAccountCache("dashboard", alice), null)
  await storage.writeAccountCache("dashboard", { name: "late response" }, alice)
  alice = await signIn(storage, "alice")
  assert.equal((await storage.readAccountCache("dashboard", alice)).data.name, "Alice")
  storage = loadStorage(values)
  alice = await storage.getSessionSnapshot()
  assert.equal((await storage.readAccountCache("dashboard", alice)).data.name, "Alice")
  const otherSchool = await signIn(storage, "alice", "https://other.test")
  assert.equal(await storage.readAccountCache("dashboard", otherSchool), null)
})

test("legacy caches are not attributed to whichever user logs in first", async () => {
  const values = new Map([["dashboard", JSON.stringify({ savedAt: 1, data: "legacy" })]])
  const storage = loadStorage(values)
  const session = await signIn(storage, "alice")
  assert.equal(await storage.readAccountCache("dashboard", session), null)
  assert.equal(values.has("dashboard"), true)
  assert.match(storage.scopedStorageKey("dashboard", session), /^[A-Za-z0-9._-]+$/)
})

test("rotation preserves scope but a late refresh cannot restore a logged-out account", async () => {
  const storage = loadStorage()
  const alice = await signIn(storage, "alice", "https://SCHOOL.test/")
  assert.equal(await storage.rotateStoredSession(alice, "rotated", "rotated-refresh"), true)
  assert.equal(await storage.isSessionCurrent(alice), true)
  await storage.clearStoredSession()
  await signIn(storage, "bob")
  assert.equal(await storage.rotateStoredSession(alice, "late", "late-refresh"), false)
  assert.equal(await storage.getStoredToken(), "access-bob")
  assert.equal(await storage.getSessionSnapshot("https://other.test"), null)
})

