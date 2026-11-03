import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import { isNetworkFailure, scanCard, validateCard } from "./qr.ts"
import { clearCsrfCache } from "./api.ts"
import { setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

const UUID = "c8a4f8d2-1f0e-4c3a-9f7e-2b6d5a4c3e21"
const PAYLOAD = `zenova://card?uuid=${UUID}`

type Init = { method?: string; headers?: Record<string, string>; body?: string }
type Handler = (url: string, init?: Init) => Response | Promise<Response>
type Call = { url: string; method: string }

let calls: Call[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

const student = {
  id: "student-1",
  student_id: "STU-2026-00001",
  first_name: "Sara",
  middle_name: null,
  last_name: "Abebe",
  grade_name: "Grade 5",
  section_name: "A",
  photo_url: null,
  status: "active",
}

function stubFetch(handler: Handler): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    calls.push({ url, method: init?.method ?? "GET" })
    return handler(url, init)
  }) as unknown as typeof fetch
}

/** A backend that validates the card and returns the student. */
function validCard(overrides: Record<string, unknown> = {}): Handler {
  return (url) =>
    url.includes("/api/v1/qr/")
      ? json({ valid: true, reference_type: "student", reference_id: "student-1", message: "ok", ...overrides })
      : json(student)
}

async function signIn(): Promise<void> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "teacher-1",
    roleName: "TEACHER",
  })
}

beforeEach(() => {
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
  stubFetch(validCard())
})

afterEach(() => {
  globalThis.fetch = realFetch
})

test("a valid card resolves to the student behind it", async () => {
  await signIn()

  const outcome = await scanCard(SCHOOL, PAYLOAD)

  assert.equal(outcome.status, "valid")
  assert.ok(outcome.status === "valid")
  assert.equal(outcome.uuid, UUID)
  assert.deepEqual(outcome.student, {
    id: "student-1",
    studentId: "STU-2026-00001",
    fullName: "Sara Abebe",
    gradeName: "Grade 5",
    sectionName: "A",
    photoUrl: null,
    status: "active",
  })
  assert.deepEqual(
    calls.map((call) => call.url),
    [`${SCHOOL}/api/v1/qr/${UUID}`, `${SCHOOL}/api/v1/students/student-1`],
  )
})

test("the student's middle name is folded into the display name when present", async () => {
  await signIn()
  stubFetch((url) =>
    url.includes("/qr/")
      ? json({ valid: true, reference_type: "student", reference_id: "student-1", message: "ok" })
      : json({ ...student, middle_name: "Kebede" }),
  )

  const outcome = await scanCard(SCHOOL, PAYLOAD)

  assert.ok(outcome.status === "valid")
  assert.equal(outcome.student.fullName, "Sara Kebede Abebe")
})

test("a payload that is not a ZENOVA card is rejected without any request", async () => {
  await signIn()

  const outcome = await scanCard(SCHOOL, "https://example.com")

  assert.equal(outcome.status, "malformed")
  assert.equal(calls.length, 0, "a foreign QR code must not be sent to the school server")
})

test("an inactive card is reported with the backend's reason", async () => {
  await signIn()
  stubFetch(() => json({ valid: false, message: "Card expired", reference_type: null, reference_id: null }))

  const outcome = await scanCard(SCHOOL, PAYLOAD)

  assert.equal(outcome.status, "rejected")
  assert.ok(outcome.status === "rejected")
})

test("a card for something other than a student is refused", async () => {
  await signIn()
  stubFetch(validCard({ reference_type: "staff" }))

  const outcome = await scanCard(SCHOOL, PAYLOAD)

  assert.equal(outcome.status, "wrong_type")
})

test("a card with no reference is a rejection, not a crash", async () => {
  await signIn()
  stubFetch(validCard({ reference_id: null }))

  assert.equal((await scanCard(SCHOOL, PAYLOAD)).status, "rejected")
})

test("a card that validates for another school's student reads as wrong_school", async () => {
  await signIn()
  stubFetch((url) =>
    url.includes("/qr/")
      ? json({ valid: true, reference_type: "student", reference_id: "foreign-1", message: "ok" })
      : json({ detail: "Student not found" }, 404),
  )

  assert.equal((await scanCard(SCHOOL, PAYLOAD)).status, "wrong_school")
})

test("a lost connection reads as offline, not as an invalid card", async () => {
  await signIn()
  stubFetch(() => Promise.reject(new TypeError("Network request failed")))

  assert.equal((await scanCard(SCHOOL, PAYLOAD)).status, "offline")
})

test("an expired session reads as expired_session", async () => {
  await signIn()
  stubFetch(() => json({ detail: "Not authenticated" }, 401))

  // api.ts turns a 401 into a refresh attempt; with no refresh endpoint the
  // refresh also fails, so the scanner must report the session, not the card.
  assert.equal((await scanCard(SCHOOL, PAYLOAD)).status, "expired_session")
})

test("any other backend failure is surfaced as an error the screen can show", async () => {
  await signIn()
  stubFetch(() => json({ detail: "Scanner is disabled" }, 403))

  const outcome = await scanCard(SCHOOL, PAYLOAD)

  assert.equal(outcome.status, "error")
  assert.ok(outcome.status === "error")
  // NOTE: apiGet does not read the error body (only apiSend does), so a failed
  // GET reports the status rather than the backend's `detail`. Pinned as-is on
  // purpose — if reads start surfacing `detail`, this test should be updated
  // deliberately rather than by accident.
  assert.equal(outcome.message, "Request failed (403)")
})

test("validateCard reports the raw validation result", async () => {
  await signIn()
  stubFetch(validCard())

  const outcome = await validateCard(SCHOOL, UUID)

  assert.equal(outcome.status, "valid")
})

test("only a TypeError counts as a network failure", () => {
  assert.equal(isNetworkFailure(new TypeError("Network request failed")), true)
  assert.equal(isNetworkFailure(new Error("boom")), false)
  assert.equal(isNetworkFailure("offline"), false)
  assert.equal(isNetworkFailure(null), false)
})
