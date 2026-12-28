import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { press, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import {
  TEST_SCHOOL,
  installBackendStub,
  resetMobileStore,
  signInForTest,
  type BackendStub,
  type Reply,
} from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { themeFromBranding } from "../theme/colors.ts"
import StudentPortal from "./StudentPortal.tsx"
import type { StudentDashboard, StudentFinance } from "../services/student.ts"

const theme = themeFromBranding({ primary_color: "#0B3D91" })

/** Mirrors the screen's formatting, so the assertion stays locale-agnostic. */
const money = (amount: number): string => `${amount.toLocaleString()} ETB`

const DASHBOARD: StudentDashboard = {
  student_name: "Abel Tesfaye",
  student_id: "STU-0009",
  attendance_pct: 92,
  total_days: 50,
  present_days: 46,
  absent_days: 4,
  late_days: 0,
  subject_grades: [{ subject: "Physics", score: 84, max_score: 100, grade: "A" }],
  today_schedule: [{ time: "08:00", subject: "Physics", room: "R12" }],
  upcoming_assignments: [{ title: "Lab report", subject: "Physics", due_date: "2026-11-02" }],
  wallet_balance: 120,
}

const FINANCE: StudentFinance = {
  student_name: "Abel Tesfaye",
  student_id: "STU-0009",
  wallet_balance: 120,
  total_billed: 3000,
  total_paid: 1000,
  outstanding_balance: 2000,
  invoices: [
    {
      id: "i1",
      invoice_number: "INV-100",
      total_amount: 3000,
      paid_amount: 1000,
      balance: 2000,
      status: "partial",
      issue_date: "2026-10-01T00:00:00Z",
      due_date: "2026-11-15T00:00:00Z",
      lines: [{ description: "Tuition", amount: 3000 }],
    },
  ],
  payment_history: [
    {
      id: "p1",
      payment_number: "PAY-1",
      amount: 1000,
      method: "cash",
      payment_date: "2026-10-02T00:00:00Z",
      reference: null,
    },
  ],
}

const EMPTY_DASHBOARD: StudentDashboard = {
  student_name: "Abel Tesfaye",
  student_id: "STU-0009",
  attendance_pct: 0,
  total_days: 0,
  present_days: 0,
  absent_days: 0,
  late_days: 0,
  subject_grades: [],
  today_schedule: [],
  upcoming_assignments: [],
  wallet_balance: 0,
}

const EMPTY_FINANCE: StudentFinance = {
  student_name: "Abel Tesfaye",
  student_id: "STU-0009",
  wallet_balance: 0,
  total_billed: 0,
  total_paid: 0,
  outstanding_balance: 0,
  invoices: [],
  payment_history: [],
}

let stub: BackendStub
let mounted: ScreenHarness | null = null

beforeEach(async () => {
  resetMobileStore()
  await signInForTest()
  stub = installBackendStub({
    "GET /student-portal/dashboard": () => ({ body: EMPTY_DASHBOARD }),
    "GET /student-portal/finance": () => ({ body: EMPTY_FINANCE }),
    "GET /student-portal/documents": () => ({ body: [] }),
    "GET /assignments": () => ({ body: { total: 0, data: [], skip: 0, limit: 50 } }),
    "GET /exams": () => ({ body: [] }),
  })
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen(initialView?: "dashboard" | "assignments" | "exams" | "finance" | "documents") {
  return (
    <I18nProvider>
      <StudentPortal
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
// Dashboard
// ---------------------------------------------------------------------------

test("the dashboard shows loading until the school answers", async () => {
  stub.route("GET", "/student-portal/dashboard", () => new Promise<Reply>(() => {}))

  const harness = await render(screen())
  mounted = harness

  assert.match(harness.text(), /Loading\.\.\./)
  assert.equal(harness.text().includes("No classes today."), false)
})

test("the dashboard shows the student, attendance, wallet, timetable, grades and work due", async () => {
  stub.route("GET", "/student-portal/dashboard", () => ({ body: DASHBOARD }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the dashboard" })
  const text = harness.text()
  assert.ok(text.includes("STU-0009"), text)
  assert.ok(text.includes("92%"), "attendance percentage")
  assert.ok(text.includes("46"), "days present")
  assert.ok(text.includes("4"), "days absent")
  assert.ok(text.includes(money(120)), "the wallet balance is formatted as money")
  assert.ok(text.includes("Today's schedule"), text)
  assert.ok(text.includes("08:00"), text)
  assert.ok(text.includes("Physics"), text)
  assert.ok(text.includes("R12"), text)
  assert.match(text, /84\s*\/\s*100/, "the grade is shown out of its maximum")
  assert.ok(text.includes("A"), "the letter grade is shown when the school provides one")
  assert.ok(text.includes("Lab report"), text)
  assert.ok(text.includes("2026-11-02"), "the assignment due date is trimmed")
})

test("a student with an empty timetable, no grades and no work due is told so", async () => {
  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the empty dashboard" })
  const text = harness.text()
  assert.ok(text.includes("No classes today."), text)
  assert.ok(text.includes("No grades available yet."), text)
  assert.ok(text.includes("No assignments."), text)
})

test("a null wallet_balance (no wallet row yet) renders as 0 ETB instead of crashing", async () => {
  stub.route("GET", "/student-portal/dashboard", () => ({ body: { ...DASHBOARD, wallet_balance: null } }))
  stub.route("GET", "/student-portal/finance", () => ({ body: { ...FINANCE, wallet_balance: null } }))

  const dashboard = await render(screen())
  mounted = dashboard
  await waitFor(() => dashboard.text().includes("Abel Tesfaye"), { label: "the dashboard" })
  assert.ok(dashboard.text().includes(money(0)), "null wallet renders as zero")
  assert.ok(dashboard.text().includes("Today's schedule"), "the rest of the dashboard still renders")
  await dashboard.unmount()

  const finance = await render(screen("finance"))
  mounted = finance
  await waitFor(() => finance.text().includes("INV-100"), { label: "the finance view" })
  assert.ok(finance.text().includes(money(0)), "null wallet renders as zero on finance too")
  assert.ok(finance.text().includes(money(3000)), "the other money totals still render")
})

test("a failed dashboard load offers a retry that recovers", async () => {
  stub.route("GET", "/student-portal/dashboard", () => ({ status: 503, body: { detail: "down" } }))

  const harness = await render(screen())
  mounted = harness

  // Failed GETs surface the backend's `detail`, not the bare status.
  await waitFor(() => harness.text().includes("down"), { label: "the error state" })
  assert.ok(harness.text().includes("Retry"))

  stub.route("GET", "/student-portal/dashboard", () => ({ body: DASHBOARD }))
  await press(harness, "Retry")

  await waitFor(() => harness.text().includes("92%"), { label: "the recovered dashboard" })
})

// ---------------------------------------------------------------------------
// Finance
// ---------------------------------------------------------------------------

test("the finance view shows wallet, totals, invoices and payment history", async () => {
  stub.route("GET", "/student-portal/finance", () => ({ body: FINANCE }))

  const harness = await render(screen("finance"))
  mounted = harness

  await waitFor(() => harness.text().includes("INV-100"), { label: "the finance view" })
  const text = harness.text()
  assert.ok(text.includes("Wallet balance"), text)
  assert.ok(text.includes(money(120)), text)
  assert.ok(text.includes("Billed"), text)
  assert.ok(text.includes(money(3000)), "the billed total")
  assert.ok(text.includes("Total paid"), text)
  assert.ok(text.includes(money(1000)), "the paid total")
  assert.ok(text.includes("Outstanding"), text)
  assert.ok(text.includes(money(2000)), "the outstanding total")
  assert.ok(text.includes("Tuition"), "invoice lines are listed")
  assert.ok(text.includes("Balance"), text)
  assert.ok(text.includes("partial"), "the invoice status is shown verbatim")
  assert.ok(text.includes("2026-11-15"), "the due date is trimmed")
  assert.ok(text.includes("Payment history"), text)
  assert.ok(text.includes("PAY-1"), "each payment is listed")
  assert.ok(text.includes("cash"), "with its method")
})

test("a student with no invoices or payments is told so", async () => {
  const harness = await render(screen("finance"))
  mounted = harness

  await waitFor(() => harness.text().includes("No pending invoices."), { label: "the empty finance view" })
  assert.ok(harness.text().includes("No payments yet."), harness.text())
  assert.ok(harness.text().includes("Billed"), "the totals still render, at zero")
})

// ---------------------------------------------------------------------------
// Assignments, exams, documents
// ---------------------------------------------------------------------------

test("the assignments view lists work with its due date", async () => {
  stub.route("GET", "/assignments", () => ({
    body: {
      total: 1,
      data: [
        { id: "a1", title: "Book report", subject: "English", due_date: "2026-11-05T00:00:00Z", status: "pending" },
      ],
      skip: 0,
      limit: 50,
    },
  }))

  const harness = await render(screen("assignments"))
  mounted = harness

  await waitFor(() => harness.text().includes("Book report"), { label: "the assignment list" })
  const text = harness.text()
  assert.ok(text.includes("English"), text)
  assert.ok(text.includes("2026-11-05"), "the due date is trimmed")
})

test("the exams view lists exams with their date and maximum score", async () => {
  stub.route("GET", "/exams", () => ({
    body: [
      {
        id: "e1",
        name: "Midterm Maths",
        subject_id: "s1",
        class_id: "c1",
        exam_date: "2026-11-10T00:00:00Z",
        max_score: 100,
      },
    ],
  }))

  const harness = await render(screen("exams"))
  mounted = harness

  await waitFor(() => harness.text().includes("Midterm Maths"), { label: "the exam list" })
  const text = harness.text()
  assert.ok(text.includes("2026-11-10"), text)
  assert.ok(text.includes("Max score"), text)
  assert.ok(text.includes("100"), text)
})

test("the documents view lists files with their type and date", async () => {
  stub.route("GET", "/student-portal/documents", () => ({
    body: [
      {
        id: "d1",
        filename: "report-card.pdf",
        file_url: "https://school.test/files/report-card.pdf",
        file_type: "application/pdf",
        created_at: "2026-10-05T00:00:00Z",
      },
    ],
  }))

  const harness = await render(screen("documents"))
  mounted = harness

  await waitFor(() => harness.text().includes("report-card.pdf"), { label: "the document list" })
  const text = harness.text()
  assert.ok(text.includes("application/pdf"), text)
  assert.ok(text.includes("2026-10-05"), text)
})

test("empty assignments, exams and documents each say so", async () => {
  const harness = await render(screen("assignments"))
  mounted = harness

  await waitFor(() => harness.text().includes("No assignments."), { label: "the empty assignment view" })

  await press(harness, "Exams")
  await waitFor(() => harness.text().includes("No exams scheduled."), { label: "the empty exam view" })

  await press(harness, "Documents")
  await waitFor(() => harness.text().includes("No documents yet."), { label: "the empty document view" })
})

test("the finance tab switches the portal from the dashboard to the ledger", async () => {
  stub.route("GET", "/student-portal/dashboard", () => ({ body: DASHBOARD }))
  stub.route("GET", "/student-portal/finance", () => ({ body: FINANCE }))

  const harness = await render(screen())
  mounted = harness
  await waitFor(() => harness.text().includes("Abel Tesfaye"), { label: "the dashboard" })
  assert.equal(harness.text().includes("INV-100"), false)

  await press(harness, "Finance")

  await waitFor(() => harness.text().includes("INV-100"), { label: "the finance view after the tab press" })
  assert.ok(harness.text().includes("Payment history"), harness.text())
})
