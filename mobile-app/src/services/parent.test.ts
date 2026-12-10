import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"

import {
  fetchParentDashboard,
  fetchParentInvoices,
  fetchParentPaymentDashboard,
  fetchReceipts,
  makeParentPayment,
} from "./parent.ts"
import { clearCsrfCache } from "./api.ts"
import { setStoredSchoolUrl, setStoredSession } from "./storage.ts"

const SCHOOL = "https://school.test"
const realFetch = globalThis.fetch

type Init = { method?: string; headers?: Record<string, string>; body?: string }
type Call = { url: string; method: string; body?: string }

let calls: Call[] = []

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

function stubFetch(payload: unknown = {}): void {
  calls = []
  globalThis.fetch = (async (input: unknown, init?: Init) => {
    const url = String(input)
    calls.push({ url, method: init?.method ?? "GET", body: init?.body })
    if (url.endsWith("/auth/csrf-token")) return json({ csrf_token: "csrf-1" })
    return json(payload)
  }) as unknown as typeof fetch
}

async function signIn(): Promise<void> {
  await setStoredSchoolUrl(SCHOOL)
  await setStoredSession("access-1", "refresh-1", {
    schoolUrl: SCHOOL,
    userId: "parent-1",
    roleName: "PARENT",
  })
}

beforeEach(() => {
  // Each test starts signed out, so "no session" really means no session.
  ;(globalThis as unknown as { __zenovaSecureStoreReset?: () => void }).__zenovaSecureStoreReset?.()
  clearCsrfCache()
  stubFetch()
})

afterEach(() => {
  globalThis.fetch = realFetch
})

test("the parent reads use the documented portal paths", async () => {
  await signIn()
  const paths = [
    [fetchParentDashboard, "/api/v1/parent-portal/dashboard"],
    [fetchParentPaymentDashboard, "/api/v1/parent-payments/dashboard"],
    [fetchParentInvoices, "/api/v1/parent-payments/invoices"],
    [fetchReceipts, "/api/v1/parent-payments/receipts"],
  ] as const

  for (const [fetcher, path] of paths) {
    await fetcher(SCHOOL)
    assert.equal(calls.at(-1)?.url, `${SCHOOL}${path}`)
    assert.equal(calls.at(-1)?.method, "GET")
  }
})

test("the parent dashboard payload is passed through untouched", async () => {
  await signIn()
  const dashboard = {
    parent: { id: "p1", full_name: "Abebe Kebede", phone: "+251900000000" },
    children: [
      {
        id: "c1",
        full_name: "Sara Abebe",
        student_id: "STU-1",
        class_name: "Grade 5",
        class_code: "G5",
        relationship: "father",
        attendance_pct: 92.5,
        grades: [{ subject: "Maths", exam: "Midterm", score: 88, max_score: 100 }],
        fees: [{ label: "Tuition", amount: "5000.00", paid: "2000.00", status: "partial" }],
      },
    ],
  }
  stubFetch(dashboard)

  assert.deepEqual(await fetchParentDashboard(SCHOOL), dashboard)
})

test("paying an invoice posts the invoice, amount, method and day", async () => {
  await signIn()
  stubFetch({ id: "pay1", payment_number: "PAY-1", amount: 500, payment_method: "cash", status: "completed" })

  const result = await makeParentPayment(SCHOOL, "invoice-1", 500)

  assert.equal(result.id, "pay1")
  const write = calls.find((call) => call.url.endsWith("/parent-portal/payments"))
  assert.ok(write)
  assert.equal(write.method, "POST")
  const body = JSON.parse(write.body ?? "{}") as Record<string, unknown>
  assert.equal(body.invoice_id, "invoice-1")
  assert.equal(body.amount, 500)
  assert.equal(body.payment_method, "cash")
  assert.equal(body.payment_date, new Date().toISOString().slice(0, 10))
})

test("a parent call without a session never reaches the network", async () => {
  stubFetch()
  await assert.rejects(() => fetchParentInvoices(SCHOOL), /Session expired/)
  assert.equal(calls.length, 0)
})
