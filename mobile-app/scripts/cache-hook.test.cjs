const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const vm = require("node:vm")
const ts = require("typescript")

function hook({ cached = null, current = true, snapshot = { scope: { userId: "alice" } } } = {}) {
  const writes = []
  const reads = []
  const states = []
  let effect
  const exports = {}
  class SessionExpiredError extends Error {}
  const source = ts.transpileModule(readFileSync(path.join(__dirname, "../src/hooks/useCachedResource.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  vm.runInNewContext(source, {
    exports,
    require: (name) => {
      if (name === "react") return {
        useCallback: (fn) => fn,
        useEffect: (fn) => { effect = fn },
        useState: (value) => { const index = states.length; states.push(value); return [value, (next) => { states[index] = next }] },
      }
      if (name.endsWith("/api")) return { SessionExpiredError }
      if (name.endsWith("/storage")) return {
        getSessionSnapshot: async () => snapshot,
        isSessionCurrent: async () => current,
        readAccountCache: async (key, scope) => { reads.push([key, scope]); return cached },
        writeAccountCache: async (...args) => { writes.push(args) },
      }
      throw new Error(`Unexpected dependency ${name}`)
    },
  })
  return { exports, states, reads, writes, snapshot, run: () => effect() }
}

const flush = () => new Promise((resolve) => setImmediate(resolve))

test("resource hook reads and writes only account-scoped cache", async () => {
  const subject = hook()
  subject.exports.useCachedResource(async () => ({ value: 7 }), "student-dashboard")
  subject.run()
  await flush()
  assert.equal(subject.reads.length, 1)
  assert.equal(subject.reads[0][1], subject.snapshot)
  assert.equal(subject.writes.length, 1)
  assert.equal(subject.writes[0][2], subject.snapshot)
  assert.equal(subject.states[0].value, 7)
})

test("resource hook retains scoped cache when offline", async () => {
  const subject = hook({ cached: { data: { value: 3 }, savedAt: 100 } })
  subject.exports.useCachedResource(async () => { throw new Error("offline") }, "student-dashboard")
  subject.run()
  await flush()
  assert.equal(subject.states[0].value, 3)
  assert.equal(subject.states[1], 100)
  assert.equal(subject.writes.length, 0)
})

test("resource hook discards a response after session changes", async () => {
  const subject = hook({ current: false })
  subject.exports.useCachedResource(async () => ({ value: 7 }), "student-dashboard")
  subject.run()
  await flush()
  assert.equal(subject.states[0], null)
  assert.equal(subject.writes.length, 0)
})

test("resource hook without a session never reads cache or calls loader", async () => {
  const subject = hook({ snapshot: null })
  let called = false
  subject.exports.useCachedResource(async () => { called = true }, "student-dashboard")
  subject.run()
  await flush()
  assert.equal(called, false)
  assert.equal(subject.reads.length, 0)
  assert.equal(subject.states[4], true)
})
