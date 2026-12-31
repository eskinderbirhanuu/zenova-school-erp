import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, press, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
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
import ParentPortal from "./ParentPortal.tsx"
import type {
  ParentChild,
  ParentDashboard,
  ParentPaymentDashboard,
  Receipt,
} from "../services/parent.ts"

const theme = themeFromBranding({ primary_color: "#0B3D91" })

/** Mirrors the screen's formatting, so the assertion stays locale-agnostic. */
const money = (amount: number): string => `${amount.toLocaleString()} ETB`

const CHILD: ParentChild = {
  id: "c1",
  full_name: "Liya Bekele",
  student_id: "STU-0001",
  class_name: "Grade 5",
  class_code: "G5",
  relationship: "Mother",
  attendance_pct: 96,
  grades: [{ subject: "Maths", exam: "Midterm", score: 88, max_score: 100, grade: "A" }],
  fees: [{ label: "Term 1 tuition", amount: "1500", paid: "0", status: "unpaid" }],
}

const DASHBOARD: ParentDashboard = {
  parent: { id: "p1", full_name: "Meseret Bekele", phone: "+251900000000" },
  children: [CHILD],
}

const PAYMENTS: ParentPaymentDashboard = {
  parent_id: "p1",
  total_outstanding: 2500,
  total_paid: 1500,
  children: [
    {
      id: "c1",
      name: "Liya Bekele",
      student_id: "STU-0001",
      total_fees: 4000,
      paid_amount: 1500,
      outstanding_balance: 2500,
    },
  ],
  payment_history: [],
  recent_invoices: [
    {
      id: "i1",
      invoice_number: "INV-001",
      student_id: "c1",
      student_name: "Liya Bekele",
      total_amount: 4000,
      paid_amount: 1500,
      balance: 2500,
      status: "partial",
      due_date: "2026-11-15T00:00:00Z",
      lines: [{ description: "Tuition", amount: 4000 }],
    },
  ],
}

const RECEIPT: Receipt = {
  id: "r1",
  receipt_number: "RCP-77",
  amount_paid: 1500,
  payment_method: "cash",
  payment_date: "2026-10-02T00:00:00Z",
  status: "completed",
}

const EMPTY_DASHBOARD: ParentDashboard = { parent: { id: "p1", full_name: "Parent" }, children: [] }
const EMPTY_PAYMENTS: ParentPaymentDashboard = {
  parent_id: "p1",
  total_outstanding: 0,
  total_paid: 0,
  children: [],
  payment_history: [],
  recent_invoices: [],
}

let stub: BackendStub
let mounted: ScreenHarness | null = null
let sessionExpiredCalls = 0

beforeEach(async () => {
  resetMobileStore()
  await signInForTest()
  stub = installBackendStub({
    "GET /parent-portal/dashboard": () => ({ body: EMPTY_DASHBOARD }),
    "GET /parent-payments/dashboard": () => ({ body: EMPTY_PAYMENTS }),
    "GET /parent-payments/receipts": () => ({ body: [] }),
  })
  sessionExpiredCalls = 0
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen(initialView?: "dashboard" | "invoices" | "receipts" | "pay") {
  return (
    <I18nProvider>
      <ParentPortal
        schoolUrl={TEST_SCHOOL}
        schoolName="Test Academy"
        theme={theme}
        initialView={initialView}
        onBack={() => {}}
        onSessionExpired={() => {
          sessionExpiredCalls += 1
        }}
      />
    </I18nProvider>
  )
}

// ---------------------------------------------------------------------------
// My children (dashboard)
// ---------------------------------------------------------------------------

test("the children view shows loading until the school answers", async () => {
  stub.route("GET", "/parent-portal/dashboard", () => new Promise<Reply>(() => {}))

  const harness = await render(screen())
  mounted = harness

  assert.match(harness.text(), /Loading\.\.\./)
  assert.equal(harness.text().includes("No linked children yet."), false)
})

test("a child is shown with attendance, outstanding balance and fees", async () => {
  stub.route("GET", "/parent-portal/dashboard", () => ({ body: DASHBOARD }))
  stub.route("GET", "/parent-payments/dashboard", () => ({ body: PAYMENTS }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Liya Bekele"), { label: "the child card" })
  const text = harness.text()
  assert.ok(text.includes("Grade 5 • Mother"), text)
  assert.ok(text.includes("96%"), "attendance comes from the child record")
  assert.ok(
    text.includes(money(2500)),
    "the outstanding balance is joined from the payments endpoint, not invented",
  )
  assert.ok(text.includes("Term 1 tuition"), text)
  assert.ok(text.includes(money(1500)), "the fee amount is formatted as money")
  assert.ok(text.includes("My children"), "the portal names itself")
  assert.ok(text.includes("Pay now"), "a child with fees offers the pay action")
})

test("no linked children says so instead of an empty card", async () => {
  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("No linked children yet."), { label: "the empty state" })
  assert.equal(harness.text().includes("Loading..."), false)
})

test("a child with no fees says so", async () => {
  stub.route("GET", "/parent-portal/dashboard", () => ({
    body: { parent: DASHBOARD.parent, children: [{ ...CHILD, fees: [] }] },
  }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("No fees to show."), { label: "the no-fees note" })
})

test("a failed dashboard load offers a retry", async () => {
  stub.route("GET", "/parent-portal/dashboard", () => ({ status: 500, body: { detail: "boom" } }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Request failed (500)"), { label: "the error state" })
  assert.ok(harness.text().includes("Retry"))

  stub.route("GET", "/parent-portal/dashboard", () => ({ body: DASHBOARD }))
  await press(harness, "Retry")

  await waitFor(() => harness.text().includes("Liya Bekele"), { label: "the recovered children view" })
})

// ---------------------------------------------------------------------------
// Invoices (finance)
// ---------------------------------------------------------------------------

test("the invoices view totals what is owed and lists each invoice", async () => {
  stub.route("GET", "/parent-payments/dashboard", () => ({ body: PAYMENTS }))

  const harness = await render(screen("invoices"))
  mounted = harness

  await waitFor(() => harness.text().includes("INV-001"), { label: "the invoice list" })
  const text = harness.text()
  assert.ok(text.includes("Total outstanding"), text)
  assert.ok(text.includes("Total paid"), text)
  assert.ok(text.includes(money(2500)), "the outstanding total comes from the payment dashboard")
  assert.ok(text.includes(money(1500)), text)
  assert.ok(text.includes("Liya Bekele"), "the invoice names the student")
  assert.ok(text.includes("Balance"), text)
  assert.ok(text.includes("Status"), text)
  assert.ok(text.includes("partial"), "the invoice status is shown verbatim")
})

test("no pending invoices says so", async () => {
  const harness = await render(screen("invoices"))
  mounted = harness

  await waitFor(() => harness.text().includes("No pending invoices."), { label: "the empty invoice list" })
  assert.ok(harness.text().includes("Total outstanding"), "the totals still render, at zero")
})

// ---------------------------------------------------------------------------
// Receipts
// ---------------------------------------------------------------------------

test("the receipts view lists each receipt with its method and date", async () => {
  stub.route("GET", "/parent-payments/receipts", () => ({ body: [RECEIPT] }))

  const harness = await render(screen("receipts"))
  mounted = harness

  await waitFor(() => harness.text().includes("RCP-77"), { label: "the receipt list" })
  const text = harness.text()
  assert.ok(text.includes(money(1500)), text)
  assert.ok(text.includes("cash"), text)
  assert.ok(text.includes("Method"), text)
  assert.ok(text.includes("2026-10-02"), "the payment date is trimmed")
})

test("no receipts says so", async () => {
  const harness = await render(screen("receipts"))
  mounted = harness

  await waitFor(() => harness.text().includes("No receipts yet."), { label: "the empty receipts view" })
})

// ---------------------------------------------------------------------------
// Pay
// ---------------------------------------------------------------------------

test("the pay form posts the invoice id and amount, and shows the server's refusal", async () => {
  stub.route("POST", "/parent-portal/payments", () => ({
    status: 400,
    body: { detail: "Invoice not found" },
  }))

  const harness = await render(screen("pay"))
  mounted = harness

  // Nothing to pay yet: the button must not fire a request.
  await press(harness, "Pay now")
  assert.equal(stub.requestsTo("POST", "/parent-portal/payments").length, 0)

  const field = (label: string) => {
    const [input] = harness.findAll(
      (node) => node.type === "TextInput" && node.props.accessibilityLabel === label,
    )
    assert.ok(input, `no field labelled "${label}"`)
    return input
  }
  await act(async () => field("Invoice ID").props.onChangeText("inv-1"))
  await act(async () => field("Amount").props.onChangeText("1500"))

  await press(harness, "Pay now")

  const [posted] = stub.requestsTo("POST", "/parent-portal/payments")
  assert.ok(posted, "the payment must be sent")
  const body = posted.body as Record<string, unknown>
  assert.equal(body.invoice_id, "inv-1")
  assert.equal(body.amount, 1500)
  assert.equal(body.payment_method, "cash")
  assert.match(String(body.payment_date), /^\d{4}-\d{2}-\d{2}$/, "a payment date is sent")

  await waitFor(() => harness.text().includes("Invoice not found"), { label: "the server's message" })
})

test("a paid invoice lands on the receipt screen with the server's amount and reference", async () => {
  stub.route("POST", "/parent-portal/payments", () => ({
    body: {
      id: "pay-1",
      payment_number: "RC-2026-00418",
      amount: 12400,
      payment_method: "cash",
      payment_date: "2026-01-12T14:05:00Z",
      status: "paid",
    },
  }))

  const harness = await render(screen("pay"))
  mounted = harness

  const field = (label: string) => {
    const [input] = harness.findAll(
      (node) => node.type === "TextInput" && node.props.accessibilityLabel === label,
    )
    assert.ok(input, `no field labelled "${label}"`)
    return input
  }
  await act(async () => field("Invoice ID").props.onChangeText("inv-1"))
  await act(async () => field("Amount").props.onChangeText("12400"))

  await press(harness, "Pay now")

  await waitFor(() => harness.text().includes("Payment received"), { label: "the receipt screen" })
  const text = harness.text()
  assert.ok(text.includes(money(12400)), `the server's amount is the figure:\n${text}`)
  assert.ok(text.includes("RC-2026-00418"), "the receipt carries the payment's own number")
  assert.ok(text.includes("2026-01-12, 14:05"), "the paid date is shown with its time")
  assert.equal(text.includes("Invoice ID"), false, "the form is gone once the payment lands")

  await press(harness, "Done")
  await waitFor(() => harness.text().includes("Invoices"), { label: "back to invoices" })
})

test("an expired session is reported to the app from the finance view too", async () => {
  resetMobileStore() // no session: every loader reports it before requesting

  const harness = await render(screen("invoices"))
  mounted = harness

  await waitFor(() => sessionExpiredCalls >= 1, { label: "the session-expired callback" })
  assert.equal(stub.requestsTo("GET", "/parent-payments").length, 0)
})
