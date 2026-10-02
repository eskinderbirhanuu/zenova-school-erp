const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const path = require("node:path")
const { test } = require("node:test")
const vm = require("node:vm")
const ts = require("typescript")

function app(values = new Map()) {
  const modules = new Map()
  const submissions = []
  let account = "alice"
  const load = (name) => {
    if (modules.has(name)) return modules.get(name)
    const exports = {}
    modules.set(name, exports)
    const source = ts.transpileModule(readFileSync(path.join(__dirname, `../src/services/${name}.ts`), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText
    vm.runInNewContext(source, {
      exports, URL, URLSearchParams, Headers, Response,
      fetch: async (url, options = {}) => {
        if (url.endsWith("/auth/login") || url.endsWith("/auth/mfa/login")) {
          return new Response(JSON.stringify({ role_name: "TEACHER" }), { headers: { "set-cookie": `access_token=${account}; Path=/, refresh_token=refresh-${account}; Path=/` } })
        }
        if (url.endsWith("/auth/me")) return new Response(JSON.stringify({ id: account, role_name: "TEACHER" }))
        if (url.endsWith("/csrf-token")) return new Response(JSON.stringify({ csrf_token: "test-csrf" }))
        if (url.endsWith("/attendance/bulk")) {
          submissions.push({ url, token: options.headers.Authorization, records: JSON.parse(options.body) })
          return new Response(JSON.stringify({ created: 1, errors: [] }))
        }
        throw new Error(`Unexpected request: ${url}`)
      },
      require: (dependency) => dependency === "./kv" ? {
        kvGet: async (key) => values.get(key) ?? null,
        kvSet: async (key, value) => { values.set(key, value) },
        kvDelete: async (key) => { values.delete(key) },
      } : load(dependency.slice(2)),
    })
    return exports
  }
  return { load, values, submissions, setAccount: (value) => { account = value } }
}

const school = "https://school.test"
const records = [{ student_id: "student-a", date: "2026-09-16", status: "present" }]

async function login(application, account, url = school) {
  application.setAccount(account)
  await application.load("storage").setStoredSchoolUrl(url)
  await application.load("auth").login(url, account, "test-password", false)
}

test("login, offline queue, logout, another account, and original account preserve isolation and continuity", async () => {
  const application = app()
  const storage = application.load("storage")
  const queue = application.load("queue")
  await login(application, "alice")
  const pending = await queue.enqueueAttendance(school, records)
  await storage.clearStoredSession()
  await login(application, "bob")
  assert.equal((await queue.getPendingAttendance()).length, 0)
  await queue.drainAttendanceQueue(school)
  assert.equal(application.submissions.length, 0)
  await storage.clearStoredSession()
  await login(application, "alice")
  assert.equal((await queue.getPendingAttendance())[0].id, pending.id)
  await queue.drainAttendanceQueue(school)
  assert.equal(application.submissions.length, 1)
  assert.equal(application.submissions[0].token, "Bearer alice")
  assert.equal((await queue.getPendingAttendance()).length, 0)
})

test("same user ID at another school cannot see or drain queued work", async () => {
  const application = app()
  const queue = application.load("queue")
  await login(application, "alice")
  const pending = await queue.enqueueAttendance(school, records)
  await login(application, "alice", "https://other.test")
  assert.equal((await queue.getPendingAttendance()).length, 0)
  await assert.rejects(queue.drainAttendanceQueue(school))
  assert.equal(application.submissions.length, 0)
  await login(application, "alice")
  assert.equal((await queue.getPendingAttendance())[0].id, pending.id)
})

test("unscoped legacy queues remain untouched and are never replayed or cleared by an account", async () => {
  const legacy = JSON.stringify([{ id: "legacy-op", baseUrl: school, records, attempts: 0, queuedAt: 1 }])
  const application = app(new Map([["zenova.pending.attendance", legacy]]))
  await login(application, "alice")
  const queue = application.load("queue")
  assert.equal((await queue.getPendingAttendance()).length, 0)
  await queue.drainAttendanceQueue(school)
  await queue.clearPendingAttendance()
  assert.equal(application.submissions.length, 0)
  assert.equal(application.values.get("zenova.pending.attendance"), legacy)
})

module.exports = { app, login, school, records }
