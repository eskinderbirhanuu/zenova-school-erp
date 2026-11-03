import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { press, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import {
  TEST_SCHOOL,
  installBackendStub,
  page,
  resetMobileStore,
  signInForTest,
  type BackendStub,
} from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { themeFromBranding } from "../theme/colors.ts"
import TeacherPortal from "./TeacherPortal.tsx"
import type {
  AttendanceRecord,
  Marksheet,
  RosterStudent,
  TeacherSubject,
  TimetableEntry,
} from "../services/teacher.ts"

const theme = themeFromBranding({ primary_color: "#0B3D91" })
const TODAY = new Date().toISOString().slice(0, 10)
const SECTION_ID = "sec-1234abcd"
/** How the section picker labels a section (`Section ${id.slice(0, 8)}`). */
const SECTION_LABEL = `Section ${SECTION_ID.slice(0, 8)}`

const SUBJECTS: TeacherSubject[] = [
  { id: "s1", name: "Mathematics", code: "MATH" },
  { id: "s2", name: "Physics", code: "PHY" },
]

const TIMETABLE: TimetableEntry[] = [
  {
    id: "t1",
    day_of_week: 0,
    start_time: "08:00:00",
    end_time: "09:00:00",
    subject_id: "s1",
    section_id: SECTION_ID,
  },
  {
    id: "t2",
    day_of_week: 1,
    start_time: "10:00:00",
    end_time: "11:00:00",
    subject_id: "s1",
    section_id: SECTION_ID,
  },
]

const ROSTER: RosterStudent[] = [
  {
    id: "st1",
    student_id: "STU-1",
    first_name: "Abel",
    last_name: "Tesfaye",
    grade_name: "Grade 5",
    section_name: "A",
  },
  {
    id: "st2",
    student_id: "STU-2",
    first_name: "Liya",
    last_name: "Bekele",
    grade_name: "Grade 5",
    section_name: "A",
  },
]

const MARKSHEET: Marksheet = {
  subject_id: "s1",
  section_id: SECTION_ID,
  section_name: "Section A",
  exams: [{ id: "e1", name: "Midterm", max_score: 100, exam_date: "2026-10-10" }],
  students: [
    { id: "st1", student_id: "STU-1", full_name: "Abel Tesfaye", results: { e1: 88 }, average: 88 },
  ],
}

const EXISTING_MARKS: AttendanceRecord[] = [
  { id: "r1", student_id: "STU-1", student_name: "Abel Tesfaye", date: TODAY, status: "present" },
]

let stub: BackendStub
let mounted: ScreenHarness | null = null

beforeEach(async () => {
  resetMobileStore()
  await signInForTest()
  stub = installBackendStub({
    "GET /teachers/me/subjects": () => ({ body: SUBJECTS }),
    "GET /timetable/by-teacher": () => ({ body: TIMETABLE }),
    "GET /teachers/me/students": () => ({ body: ROSTER }),
    "GET /attendance": () => ({ body: page(EXISTING_MARKS) }),
    "GET /exam-results/marksheet": () => ({ body: MARKSHEET }),
    "GET /health/live": () => ({ body: { status: "alive" } }),
  })
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen(initialView?: "subjects" | "roster" | "timetable" | "attendance" | "marksheet") {
  return (
    <I18nProvider>
      <TeacherPortal
        schoolUrl={TEST_SCHOOL}
        theme={theme}
        initialView={initialView}
        onBack={() => {}}
        onSessionExpired={() => {}}
      />
    </I18nProvider>
  )
}

// ---------------------------------------------------------------------------
// Roster
// ---------------------------------------------------------------------------

test("the roster lists the students of the selected subject", async () => {
  const harness = await render(screen("roster"))
  mounted = harness

  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the roster" })
  const text = harness.text()
  assert.ok(text.includes("Liya Bekele"), text)
  assert.ok(text.includes("STU-1"), text)
  assert.ok(text.includes("Grade 5"), text)
  assert.ok(text.includes("Mathematics"), "the subject picker shows the selected subject")

  // The first subject is chosen automatically, so the roster is not left
  // unfiltered (the fetch lands a tick after the list renders).
  await waitFor(
    () => stub.requestsTo("GET", "/teachers/me/students").some((r) => r.path.includes("subject_id=s1")),
    { label: "the roster request for the auto-selected subject" },
  )
})

test("an empty roster says so", async () => {
  stub.route("GET", "/teachers/me/students", () => ({ body: [] }))

  const harness = await render(screen("roster"))
  mounted = harness

  await waitFor(() => harness.text().includes("No students found."), { label: "the empty roster" })
})

test("choosing another subject refetches the roster for it", async () => {
  const harness = await render(screen("roster"))
  mounted = harness
  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the roster" })

  await press(harness, "Physics")

  await waitFor(
    () => stub.requestsTo("GET", "/teachers/me/students").some((r) => r.path.includes("subject_id=s2")),
    { label: "the roster request for the new subject" },
  )
})

// ---------------------------------------------------------------------------
// Timetable
// ---------------------------------------------------------------------------

test("the timetable groups entries by day with time, subject and section", async () => {
  const harness = await render(screen("timetable"))
  mounted = harness

  await waitFor(() => harness.text().includes("Monday"), { label: "the timetable" })
  const text = harness.text()
  assert.ok(text.includes("Tuesday"), "each day with classes gets its own card")
  assert.match(text, /08:00\s*–\s*09:00/, "the time range is shown without seconds")
  assert.match(text, /10:00\s*–\s*11:00/, text)
  assert.ok(text.includes("Mathematics"), "entries show the subject name, not its id")
  assert.ok(text.includes(SECTION_ID.slice(0, 8)), "and the section")
})

test("an empty timetable says so", async () => {
  stub.route("GET", "/timetable/by-teacher", () => ({ body: [] }))

  const harness = await render(screen("timetable"))
  mounted = harness

  await waitFor(() => harness.text().includes("No classes scheduled."), { label: "the empty timetable" })
})

// ---------------------------------------------------------------------------
// Attendance — mark
// ---------------------------------------------------------------------------

test("saving attendance sends every student present by default", async () => {
  stub.route("POST", "/attendance/bulk", () => ({ body: { created: 2, errors: [] } }))

  const harness = await render(screen("attendance"))
  mounted = harness
  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the mark list" })

  await press(harness, "Save attendance")

  await waitFor(() => harness.text().includes("Attendance saved."), { label: "the confirmation" })
  const [posted] = stub.requestsTo("POST", "/attendance/bulk")
  assert.ok(posted, "the attendance must be submitted")
  const records = posted.body as { student_id: string; date: string; status: string }[]
  assert.equal(records.length, 2)
  assert.deepEqual(
    records.map((record) => [record.student_id, record.status]),
    [
      ["st1", "present"],
      ["st2", "present"],
    ],
  )
  assert.equal(records[0].date, TODAY)
  assert.ok(posted.headers["X-Idempotency-Key"], "the submit is idempotent")
})

test("a changed status is included in the submitted records", async () => {
  stub.route("POST", "/attendance/bulk", () => ({ body: { created: 2, errors: [] } }))

  const harness = await render(screen("attendance"))
  mounted = harness
  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the mark list" })

  // The first "Absent" chip belongs to the first student in the roster.
  await press(harness, "Absent")
  await press(harness, "Save attendance")

  await waitFor(() => harness.text().includes("Attendance saved."), { label: "the confirmation" })
  const records = stub.requestsTo("POST", "/attendance/bulk")[0].body as { status: string }[]
  assert.equal(records[0].status, "absent")
  assert.equal(records[1].status, "present", "untouched students stay present")
})

test("a closed attendance window is explained, not queued", async () => {
  stub.route("POST", "/attendance/bulk", () => ({ status: 403, body: { detail: "closed" } }))

  const harness = await render(screen("attendance"))
  mounted = harness
  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the mark list" })

  await press(harness, "Save attendance")

  await waitFor(
    () => harness.text().includes("Attendance can only be marked 08:00–10:00 Ethiopian time."),
    { label: "the window message" },
  )
  assert.equal(
    harness.text().includes("waiting to sync"),
    false,
    "a window rejection must not be queued as if the network failed",
  )
})

test("a transport failure queues the marks and says so", async () => {
  stub.route("POST", "/attendance/bulk", () => {
    throw new Error("network down")
  })

  const harness = await render(screen("attendance"))
  mounted = harness
  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the mark list" })

  await press(harness, "Save attendance")

  await waitFor(() => harness.text().includes("Offline. Attendance queued"), {
    label: "the queued message",
  })
  const text = harness.text()
  // One queue entry holds the whole batch, so the teacher sees one item to sync
  // even though it carries both students.
  assert.ok(text.includes("1 item(s) waiting to sync"), `the banner counts the queue:\n${text}`)
})

// ---------------------------------------------------------------------------
// Attendance — fix a mark
// ---------------------------------------------------------------------------

test("fix mode lists today's marks and corrects one", async () => {
  stub.route("PATCH", "/attendance/r1", () => ({ body: { message: "ok" } }))

  const harness = await render(screen("attendance"))
  mounted = harness
  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the mark list" })

  // A class has to be chosen before today's marks can be looked up.
  await press(harness, SECTION_LABEL)
  await press(harness, "Fix a mark")

  await waitFor(() => stub.requestsTo("GET", "/attendance").length >= 1, { label: "the marks request" })
  const marksRequest = stub.requestsTo("GET", "/attendance")[0]
  assert.match(marksRequest.path, new RegExp(`section_id=${SECTION_ID}`))
  assert.match(marksRequest.path, new RegExp(`date=${TODAY}`))

  await press(harness, "Absent")

  await waitFor(() => harness.text().includes("Mark corrected."), { label: "the fix confirmation" })
  const [patched] = stub.requestsTo("PATCH", "/attendance/r1")
  assert.ok(patched, "the correction must reach the server")
  assert.deepEqual(patched.body, { status: "absent" })
})

// ---------------------------------------------------------------------------
// Marksheet
// ---------------------------------------------------------------------------

test("the marksheet asks for a section before it loads anything", async () => {
  const harness = await render(screen("marksheet"))
  mounted = harness

  await waitFor(() => harness.text().includes("Choose a subject and section first."), {
    label: "the prompt",
  })
  assert.equal(stub.requestsTo("GET", "/exam-results/marksheet").length, 0)
})

test("choosing a section loads the marksheet with scores and average", async () => {
  const harness = await render(screen("marksheet"))
  mounted = harness
  await waitFor(() => harness.text().includes(SECTION_LABEL), { label: "the section picker" })

  await press(harness, SECTION_LABEL)

  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the marksheet" })
  const text = harness.text()
  assert.ok(text.includes("Section A"), "the sheet is titled with the section")
  assert.ok(text.includes("88"), "the recorded score is shown")
  assert.ok(text.includes("Average"), text)
  assert.ok(text.includes("Midt"), "the exam column is labelled with its name")

  const [request] = stub.requestsTo("GET", "/exam-results/marksheet")
  assert.match(request.path, /subject_id=s1/)
  assert.match(request.path, new RegExp(`section_id=${SECTION_ID}`))
})

test("a section with no exams says there are no marks", async () => {
  stub.route("GET", "/exam-results/marksheet", () => ({
    body: { ...MARKSHEET, exams: [], students: [] },
  }))

  const harness = await render(screen("marksheet"))
  mounted = harness
  await waitFor(() => harness.text().includes(SECTION_LABEL), { label: "the section picker" })

  await press(harness, SECTION_LABEL)

  await waitFor(() => harness.text().includes("No marks available for this section."), {
    label: "the empty marksheet",
  })
})
