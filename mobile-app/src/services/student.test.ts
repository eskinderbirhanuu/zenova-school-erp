import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  fetchAssignments,
  fetchExams,
  fetchStudentDashboard,
  fetchStudentDocuments,
  fetchStudentFinance,
} from "./student.ts"
import { setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

let calls: { url: string; method: string }[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function stubFetch(payload: unknown = {}): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: { method?: string }) => {
    const url = String(input)
    calls.push({ url, method: init?.method ?? "GET" })
    return json(payload)
  }) as unknown as typeof fetch
}

async function signIn(): Promise<void> {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "student-1",
    roleName: "STUDENT",
  })
}

beforeEach(() => stubFetch())

afterEach(() => {
  globalThis.fetch = realFetch
})

test("the student reads use the documented portal paths", async () => {
  await signIn()
  const paths = [
    [fetchStudentDashboard, "/api/v1/student-portal/dashboard"],
    [fetchStudentFinance, "/api/v1/student-portal/finance"],
    [fetchStudentDocuments, "/api/v1/student-portal/documents"],
    [fetchAssignments, "/api/v1/assignments"],
    [fetchExams, "/api/v1/exams"],
  ] as const

  for (const [fetcher, path] of paths) {
    await fetcher(SCHOOL)
    assert.equal(calls.at(-1)?.url, `${SCHOOL}${path}`)
  }
})

test("the student dashboard payload is passed through untouched", async () => {
  await signIn()
  const dashboard = {
    student_name: "Sara Abebe",
    student_id: "STU-1",
    attendance_pct: 95,
    total_days: 100,
    present_days: 95,
    absent_days: 4,
    late_days: 1,
    subject_grades: [{ subject: "Maths", score: 88, max_score: 100, grade: "A" }],
    today_schedule: [{ time: "08:30", subject: "Maths", room: "R1" }],
    upcoming_assignments: [],
    wallet_balance: 250,
  }
  stubFetch(dashboard)

  assert.deepEqual(await fetchStudentDashboard(SCHOOL), dashboard)
})

test("a page of assignments keeps the backend's envelope", async () => {
  await signIn()
  const page = { total: 1, data: [{ id: "a1", title: "Algebra" }], skip: 0, limit: 20 }
  stubFetch(page)

  assert.deepEqual(await fetchAssignments(SCHOOL), page)
})
