/**
 * Offline-cycle integration test.
 *
 * The unit tests cover the queue's rules one at a time. This file drives the
 * whole attendance cycle the way a teacher actually lives it — mark a section,
 * lose the network, walk to the office, come back — through the real modules
 * (storage → api → teacher → queue), with only two things faked:
 *
 *   - the network: a switchable `fetch` that can be offline, unhealthy or well;
 *   - the clock: `Date.now` is frozen so retry windows can be stepped through
 *     deterministically instead of waiting real seconds.
 *
 * What it protects: an attendance mark must never be lost, must never be
 * *accepted* twice (every retry of a batch reuses one idempotency key, so a
 * server that saw the failed attempt can still tell the replay apart), and must
 * never be sent by the wrong account on a shared device.
 */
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
import type { AttendanceBulkItem } from "./teacher.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch
const realNow = Date.now

const sectionA: AttendanceBulkItem[] = [
  { student_id: "student-1", date: "2026-10-24", status: "present" },
  { student_id: "student-2", date: "2026-10-24", status: "absent", reason: "sick" },
  { student_id: "student-3", date: "2026-10-24", status: "present" },
]

const sectionB: AttendanceBulkItem[] = [
  { student_id: "student-4", date: "2026-10-24", status: "late" },
]

type Network = "offline" | "online"

let now = 1_760_000_000_000
let network: Network = "offline"
let bulkStatus = 201
let bulkBody: unknown = { message: "Attendance saved" }
let bulkKeys: string[] = []
let bulkBodies: AttendanceBulkItem[][] = []

function advance(ms: number): void {
  now += ms
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function installNetwork(): void {
  bulkKeys = []
  bulkBodies = []
  bulkStatus = 201
  bulkBody = { message: "Attendance saved" }
  network = "offline"
  globalThis.fetch = (async (input: unknown, init?: { headers?: Record<string, string>; body?: string }) => {
    // A dropped link fails every request, including the CSRF handshake.
    if (network === "offline") throw new TypeError("Network request failed")

    const url = String(input)
    if (url.endsWith("/api/v1/auth/csrf-token")) return json({ csrf_token: "csrf-1" })
    if (url.endsWith("/api/v1/attendance/bulk")) {
      bulkKeys.push(init?.headers?.["X-Idempotency-Key"] ?? "")
      bulkBodies.push(JSON.parse(String(init?.body ?? "[]")) as AttendanceBulkItem[])
      return json(bulkBody, bulkStatus)
    }
    return json({ detail: `unexpected ${url}` }, 500)
  }) as unknown as typeof fetch
}

async function signIn(userId = "teacher-1"): Promise<SessionSnapshot> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", { schoolUrl: SCHOOL, userId, roleName: "TEACHER" })
  const snapshot = await getSessionSnapshot(SCHOOL)
  assert.ok(snapshot, "test setup must produce a live session")
  return snapshot
}

beforeEach(() => {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  now = 1_760_000_000_000
  Date.now = () => now
  installNetwork()
})

afterEach(() => {
  globalThis.fetch = realFetch
  Date.now = realNow
})

test("a batch marked during an outage is retried under one idempotency key and delivered", async () => {
  await signIn()
  const op = await enqueueAttendance(SCHOOL, sectionA)

  // 1. First attempt, link still down: nothing reaches the server.
  const down = await drainAttendanceQueue(SCHOOL)
  assert.equal(down.pending, 1)
  assert.equal(down.error, "Network request failed")
  assert.equal(bulkBodies.length, 0)

  // 2. Immediately trying again must respect the retry window.
  const tooSoon = await drainAttendanceQueue(SCHOOL)
  assert.equal(tooSoon.error, "Waiting to retry")
  assert.equal(bulkBodies.length, 0, "a flaky link must not be hammered")

  // 3. Five seconds later it is due, but the school server is still unhealthy.
  advance(5_000)
  bulkStatus = 503
  bulkBody = { detail: "Service unavailable" }
  network = "online"
  const unhealthy = await drainAttendanceQueue(SCHOOL)
  assert.equal(unhealthy.pending, 1)
  assert.equal(unhealthy.error, "Service unavailable")
  assert.equal((await getPendingAttendance())[0].attempts, 2)

  // 4. Ten seconds later everything is healthy again.
  advance(10_000)
  bulkStatus = 201
  bulkBody = { message: "Attendance saved" }
  const done = await drainAttendanceQueue(SCHOOL)

  assert.equal(done.pending, 0)
  assert.equal(done.error, "")
  assert.equal(done.lastSyncAt, now)
  // The unhealthy attempt did reach the server, so the batch was sent twice —
  // but always under the SAME idempotency key, and always with the same marks.
  // That is what stops the server marking the same three students twice.
  assert.equal(bulkBodies.length, 2)
  for (const body of bulkBodies) assert.deepEqual(body, sectionA)
  assert.deepEqual(bulkKeys, [op.id, op.id])
  assert.deepEqual(await getPendingAttendance(), [])
})

test("two sections queued offline are both delivered in order, then nothing more", async () => {
  await signIn()
  const first = await enqueueAttendance(SCHOOL, sectionA)
  const second = await enqueueAttendance(SCHOOL, sectionB)
  assert.notEqual(first.id, second.id)

  network = "online"
  const done = await drainAttendanceQueue(SCHOOL)

  assert.equal(done.pending, 0)
  assert.deepEqual(bulkBodies, [sectionA, sectionB])
  assert.deepEqual(bulkKeys, [first.id, second.id])

  // A second drain after success is a no-op, not a duplicate submission.
  const again = await drainAttendanceQueue(SCHOOL)
  assert.equal(again.pending, 0)
  assert.equal(bulkBodies.length, 2)
})

test("a batch the server refuses for good is dropped with a reason instead of retried forever", async () => {
  await signIn()
  await enqueueAttendance(SCHOOL, sectionA)

  network = "online"
  bulkStatus = 400
  bulkBody = { detail: "Attendance window closed" }
  const refused = await drainAttendanceQueue(SCHOOL)

  assert.equal(refused.pending, 0, "a 400 can never succeed")
  assert.equal(refused.error, "Attendance window closed")
  assert.deepEqual(await getPendingAttendance(), [])

  // And the queue stays empty afterwards.
  const after = await drainAttendanceQueue(SCHOOL)
  assert.equal(after.pending, 0)
  assert.equal(bulkBodies.length, 1)
})

test("signing out and back in on the same device recovers the unsent batch", async () => {
  await signIn()
  await enqueueAttendance(SCHOOL, sectionA)

  await clearStoredSession()

  assert.deepEqual(await getPendingAttendance(), [], "nothing is readable without a session")
  await assert.rejects(() => drainAttendanceQueue(SCHOOL), SessionExpiredError)

  await signIn()
  const recovered = await getPendingAttendance()
  assert.equal(recovered.length, 1, "the teacher's marks must survive a sign-out")
  assert.deepEqual(recovered[0].records, sectionA)

  network = "online"
  const done = await drainAttendanceQueue(SCHOOL)
  assert.equal(done.pending, 0)
  assert.deepEqual(bulkBodies, [sectionA])
})

test("a batch queued by one account is never sent by another on the same device", async () => {
  await signIn("teacher-1")
  await enqueueAttendance(SCHOOL, sectionA)

  // Another teacher picks up the tablet; the server is reachable for them.
  await signIn("teacher-2")
  network = "online"
  const other = await drainAttendanceQueue(SCHOOL)

  assert.equal(other.pending, 0)
  assert.equal(bulkBodies.length, 0, "a shared device must not submit another account's marks")

  // The original teacher signs back in and delivers their own batch.
  await signIn("teacher-1")
  const done = await drainAttendanceQueue(SCHOOL)
  assert.equal(done.pending, 0)
  assert.deepEqual(bulkBodies, [sectionA])
})

test("the teacher can clear a stuck batch without it ever reaching the server", async () => {
  await signIn()
  await enqueueAttendance(SCHOOL, sectionA)

  await clearPendingAttendance()
  network = "online"
  const done = await drainAttendanceQueue(SCHOOL)

  assert.equal(done.pending, 0)
  assert.equal(bulkBodies.length, 0)
})
