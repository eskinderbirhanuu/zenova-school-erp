import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import { SessionExpiredError } from "./api.ts"
import {
  clearPendingAttendance,
  drainAttendanceQueue,
  enqueueAttendance,
  getPendingAttendance,
} from "./queue.ts"
import {
  clearStoredSession,
  getSessionSnapshot,
  setStoredSchoolUrl,
  setStoredSession,
  type SessionSnapshot,
} from "./storage.ts"
import { backoffDelayMs } from "./queueBackoff.ts"
import type { AttendanceBulkItem } from "./teacher.ts"

const SCHOOL = "https://school.test"
const OTHER_SCHOOL = "https://other.school.test"

const records: AttendanceBulkItem[] = [
  { student_id: "student-1", date: "2026-10-24", status: "present" },
  { student_id: "student-2", date: "2026-10-24", status: "absent", reason: "sick" },
]

type BulkCall = { headers: Record<string, string>; body: string }
type Handler = () => Response | Promise<Response>

let bulkCalls: BulkCall[] = []
let bulkHandler: Handler = () => json({ message: "ok" })
const realFetch = globalThis.fetch

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function resetStubs(): void {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
}

function installFetch(): void {
  bulkCalls = []
  globalThis.fetch = (async (input: unknown, init?: { headers?: Record<string, string>; body?: string }) => {
    const url = String(input)
    if (url.endsWith("/api/v1/auth/csrf-token")) return json({ csrf_token: "csrf-1" })
    if (url.endsWith("/api/v1/attendance/bulk")) {
      bulkCalls.push({ headers: init?.headers ?? {}, body: String(init?.body ?? "") })
      return bulkHandler()
    }
    return json({ detail: `unexpected ${url}` }, 500)
  }) as unknown as typeof fetch
}

async function signIn(school = SCHOOL, userId = "teacher-1"): Promise<SessionSnapshot> {
  await setStoredSchoolUrl(school)
  await setStoredSession("access-1", "refresh-1", { schoolUrl: school, userId, roleName: "TEACHER" })
  const snapshot = await getSessionSnapshot(school)
  assert.ok(snapshot, "test setup must produce a live session")
  return snapshot
}

beforeEach(() => {
  resetStubs()
  installFetch()
  bulkHandler = () => json({ message: "ok" })
})

afterEach(() => {
  globalThis.fetch = realFetch
})

// ---------------------------------------------------------------------------
// enqueue
// ---------------------------------------------------------------------------

test("a queued batch is stored against the signed-in account", async () => {
  await signIn()

  const op = await enqueueAttendance(SCHOOL, records)
  const pending = await getPendingAttendance()

  assert.equal(pending.length, 1)
  assert.equal(pending[0].id, op.id)
  assert.deepEqual(pending[0].records, records)
  assert.equal(pending[0].attempts, 0)
  assert.equal(pending[0].baseUrl, SCHOOL)
  assert.equal(bulkCalls.length, 0, "queueing must not touch the network")
})

test("nothing is queued without a session", async () => {
  await assert.rejects(() => enqueueAttendance(SCHOOL, records), SessionExpiredError)
  assert.deepEqual(await getPendingAttendance(), [])
})

test("each school/account gets its own queue", async () => {
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  await signIn(SCHOOL, "teacher-2")

  assert.deepEqual(await getPendingAttendance(), [])
  const status = await drainAttendanceQueue(SCHOOL)
  assert.equal(status.pending, 0)
  assert.equal(bulkCalls.length, 0, "another account's batch must never be sent")
})

// ---------------------------------------------------------------------------
// drain: success paths
// ---------------------------------------------------------------------------

test("draining sends the batch with its id as the idempotency key and clears it", async () => {
  await signIn()
  const op = await enqueueAttendance(SCHOOL, records)

  const status = await drainAttendanceQueue(SCHOOL)

  assert.equal(status.pending, 0)
  assert.equal(status.error, "")
  assert.equal(typeof status.lastSyncAt, "number")
  assert.equal(bulkCalls.length, 1)
  assert.equal(bulkCalls[0].headers["X-Idempotency-Key"], op.id)
  assert.equal(bulkCalls[0].headers["X-CSRF-Token"], "csrf-1")
  assert.equal(bulkCalls[0].headers.Cookie, "csrf_token=csrf-1")
  assert.deepEqual(JSON.parse(bulkCalls[0].body), records)
  assert.deepEqual(await getPendingAttendance(), [])
})

test("a partial result still clears the batch but reports what was skipped", async () => {
  bulkHandler = () => json({ created: 1, errors: [{ student_id: "student-2", reason: "Already marked" }] })
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  const status = await drainAttendanceQueue(SCHOOL)

  assert.equal(status.pending, 0)
  assert.equal(status.error, "Some marks were skipped: Already marked")
})

test("concurrent drains send the batch exactly once", async () => {
  bulkHandler = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    return json({ message: "ok" })
  }
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  const [first, second] = await Promise.all([
    drainAttendanceQueue(SCHOOL),
    drainAttendanceQueue(SCHOOL),
  ])

  assert.equal(bulkCalls.length, 1)
  assert.equal(first.pending, 0)
  assert.deepEqual(first, second)
})

// ---------------------------------------------------------------------------
// drain: failure policy
// ---------------------------------------------------------------------------

test("a permanent refusal drops the batch and says why", async () => {
  bulkHandler = () => json({ detail: "Attendance window closed" }, 400)
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  const status = await drainAttendanceQueue(SCHOOL)

  assert.equal(status.pending, 0, "a 400 can never succeed, so it must not retry forever")
  assert.equal(status.error, "Attendance window closed")
})

test("a rate limit keeps the batch for a later retry", async () => {
  bulkHandler = () => json({ detail: "Too many requests" }, 429)
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  const status = await drainAttendanceQueue(SCHOOL)

  assert.equal(status.pending, 1)
  assert.equal(status.error, "Too many requests")
  const [pending] = await getPendingAttendance()
  assert.equal(pending.attempts, 1)
  assert.equal(typeof pending.lastAttemptAt, "number")
  assert.ok((status.nextAttemptAt ?? 0) > Date.now(), "the retry must be scheduled in the future")
})

test("a server error keeps the batch for a later retry", async () => {
  bulkHandler = () => json({ detail: "boom" }, 500)
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  const status = await drainAttendanceQueue(SCHOOL)

  assert.equal(status.pending, 1)
  assert.equal(status.error, "boom")
})

test("a batch waiting out its backoff is not resent before it is due", async () => {
  bulkHandler = () => json({ detail: "Too many requests" }, 429)
  await signIn()
  await enqueueAttendance(SCHOOL, records)
  await drainAttendanceQueue(SCHOOL)
  assert.equal(bulkCalls.length, 1)

  const status = await drainAttendanceQueue(SCHOOL)

  assert.equal(bulkCalls.length, 1, "the retry window must be respected")
  assert.equal(status.pending, 1)
  assert.equal(status.error, "Waiting to retry")
  assert.ok(status.nextAttemptAt !== null)
  assert.ok(backoffDelayMs(1) > 0)
})

test("one failing batch does not block the next one", async () => {
  let call = 0
  bulkHandler = () => {
    call += 1
    return call === 1 ? json({ detail: "boom" }, 500) : json({ message: "ok" })
  }
  await signIn()
  await enqueueAttendance(SCHOOL, records)
  await enqueueAttendance(SCHOOL, [{ student_id: "student-3", date: "2026-10-24", status: "present" }])

  const status = await drainAttendanceQueue(SCHOOL)

  assert.equal(bulkCalls.length, 2, "the second batch must still be attempted")
  assert.equal(status.pending, 1)
  // The failure is the batch that stays queued; the one that succeeded is gone.
  const [remaining] = await getPendingAttendance()
  assert.deepEqual(remaining.records, records)
})

test("a drain aborts when the session is no longer valid", async () => {
  await signIn()
  await enqueueAttendance(SCHOOL, records)
  await clearStoredSession()

  await assert.rejects(() => drainAttendanceQueue(SCHOOL), SessionExpiredError)
})

test("a drain refuses a base URL that is not the signed-in school", async () => {
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  await assert.rejects(() => drainAttendanceQueue(OTHER_SCHOOL), SessionExpiredError)
  assert.equal(bulkCalls.length, 0)
})

test("the queue can be cleared without sending anything", async () => {
  await signIn()
  await enqueueAttendance(SCHOOL, records)

  await clearPendingAttendance()

  assert.deepEqual(await getPendingAttendance(), [])
  assert.equal(bulkCalls.length, 0)
})
