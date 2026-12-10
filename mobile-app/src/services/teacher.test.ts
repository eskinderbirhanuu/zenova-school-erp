import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  fetchMarksheet,
  fetchSectionAttendance,
  fetchTeacherRoster,
  fetchTeacherSubjects,
  fetchTeacherTimetable,
  fixAttendance,
  submitAttendance,
} from "./teacher.ts"
import { clearCsrfCache } from "./api.ts"
import { setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

type Init = { method?: string; headers?: Record<string, string>; body?: string }
type Call = { url: string; method: string; headers: Record<string, string>; body?: string }

let calls: Call[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function stubFetch(): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    calls.push({
      url,
      method: init?.method ?? "GET",
      headers: init?.headers ?? {},
      body: init?.body,
    })
    if (url.endsWith("/auth/csrf-token")) return json({ csrf_token: "csrf-1" })
    return json({ items: [], total: 0, page: 1, page_size: 20, total_pages: 0 })
  }) as unknown as typeof fetch
}

async function signIn(): Promise<void> {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "teacher-1",
    roleName: "TEACHER",
  })
}

beforeEach(stubFetch)

afterEach(() => {
  globalThis.fetch = realFetch
})

// These wrappers are one-liners, but their *paths* are the contract with the
// backend: a typo here is a 404 no screen can explain. Pinning each path is the
// cheapest possible guard against that.

test("the teacher endpoints use the documented paths", async () => {
  await signIn()

  await fetchTeacherSubjects(SCHOOL)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/teachers/me/subjects`)

  await fetchTeacherTimetable(SCHOOL)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/timetable/by-teacher`)
})

test("the roster omits filters it was not given", async () => {
  await signIn()

  await fetchTeacherRoster(SCHOOL)
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/teachers/me/students`)

  await fetchTeacherRoster(SCHOOL, "section-1")
  assert.equal(calls.at(-1)?.url, `${SCHOOL}/api/v1/teachers/me/students?section_id=section-1`)

  await fetchTeacherRoster(SCHOOL, "section-1", "subject-1")
  assert.equal(
    calls.at(-1)?.url,
    `${SCHOOL}/api/v1/teachers/me/students?section_id=section-1&subject_id=subject-1`,
  )
})

test("attendance is read for one section and one day", async () => {
  await signIn()

  await fetchSectionAttendance(SCHOOL, "section-1", "2026-10-24")

  assert.equal(
    calls.at(-1)?.url,
    `${SCHOOL}/api/v1/attendance?date=2026-10-24&section_id=section-1`,
  )
})

test("the marksheet needs both a subject and a section", async () => {
  await signIn()

  await fetchMarksheet(SCHOOL, "subject-1", "section-1")

  assert.equal(
    calls.at(-1)?.url,
    `${SCHOOL}/api/v1/exam-results/marksheet?subject_id=subject-1&section_id=section-1`,
  )
})

test("fixing a mark is a PATCH against that record", async () => {
  await signIn()

  await fixAttendance(SCHOOL, "attendance-1", { status: "late", reason: "bus" })

  const call = calls.at(-1)
  assert.equal(call?.url, `${SCHOOL}/api/v1/attendance/attendance-1`)
  assert.equal(call?.method, "PATCH")
  assert.deepEqual(JSON.parse(call?.body ?? "null"), { status: "late", reason: "bus" })
})

test("submitting attendance carries the idempotency key", async () => {
  await signIn()

  await submitAttendance(
    SCHOOL,
    [{ student_id: "student-1", date: "2026-10-24", status: "present" }],
    "op-42",
  )

  const write = calls.find((call) => call.url.endsWith("/attendance/bulk"))
  assert.ok(write)
  assert.equal(write.method, "POST")
  assert.equal(write.headers["X-Idempotency-Key"], "op-42")
  assert.equal(write.headers["X-CSRF-Token"], "csrf-1")
  assert.deepEqual(JSON.parse(write.body ?? "null"), [
    { student_id: "student-1", date: "2026-10-24", status: "present" },
  ])
})
