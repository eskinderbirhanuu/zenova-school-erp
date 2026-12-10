import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import FinanceDashboard from "@/app/(finance)/finance/dashboard/page"
import { useTrialBalance, useInvoices, usePayments, useInvoiceAging } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return { ...actual, useTrialBalance: vi.fn(), useInvoices: vi.fn(), usePayments: vi.fn(), useInvoiceAging: vi.fn() }
})

const mockedTrialBalance = vi.mocked(useTrialBalance)
const mockedInvoices = vi.mocked(useInvoices)
const mockedPayments = vi.mocked(usePayments)
const mockedAging = vi.mocked(useInvoiceAging)

function query(data: unknown, isLoading = false) {
  return { data, isLoading } as never
}

const INVOICES = [
  { id: "i1", invoice_number: "INV-1", total_amount: 1500, paid_amount: 900, status: "partial", created_at: "2026-10-01T09:00:00Z" },
  { id: "i2", invoice_number: "INV-2", total_amount: 500, paid_amount: 500, status: "paid", created_at: "2026-09-20T09:00:00Z" },
  { id: "i3", invoice_number: "INV-3", total_amount: 800, paid_amount: 0, status: "pending", created_at: "2026-10-05T09:00:00Z" },
]

const PAYMENTS = [
  { id: "p1", amount: 300, status: "completed", payment_date: "2026-10-02T10:00:00Z" },
  { id: "p2", amount: 150, status: "pending", payment_date: "2026-10-04T10:00:00Z" },
]

const AGING = { buckets: { current: 1, "1_30": 1, "31_60": 0, "61_90": 0, "90_plus": 1 }, total_overdue: 1234.5 }

beforeEach(() => {
  vi.clearAllMocks()
  mockedTrialBalance.mockReturnValue(query({ rows: [], total_debit: 6000, total_credit: 6000 }))
  mockedInvoices.mockReturnValue(query(INVOICES))
  mockedPayments.mockReturnValue(query(PAYMENTS))
  mockedAging.mockReturnValue(query(AGING))
})

describe("FinanceDashboard", () => {
  it("builds the activity feed from real invoices and payments, newest first", () => {
    render(<FinanceDashboard />)
    expect(screen.getAllByText("Payment received").length).toBe(2)
    expect(screen.getByText("Invoice INV-1 issued")).toBeInTheDocument()
    // Newest record first: INV-3 (Oct 5) above INV-2 (Sep 20)
    const inv3 = screen.getByText("Invoice INV-3 issued")
    const inv2 = screen.getByText("Invoice INV-2 issued")
    expect(inv3.compareDocumentPosition(inv2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("derives the collections funnel from real invoice sums", () => {
    render(<FinanceDashboard />)
    expect(screen.getByText("Invoiced")).toBeInTheDocument()
    expect(screen.getByText("Collected")).toBeInTheDocument()
    expect(screen.getByText("Outstanding")).toBeInTheDocument()
    // 2800 invoiced, 1400 collected, 1400 outstanding (FunnelCard renders toLocaleString)
    expect(screen.getByText("2,800")).toBeInTheDocument()
    expect(screen.getAllByText("1,400").length).toBe(2)
  })

  it("derives alerts from real open and overdue counts, not constants", () => {
    render(<FinanceDashboard />)
    // 2 open invoices (partial + pending); 2 overdue buckets (1_30 + 90_plus)
    expect(screen.getByText("Open invoices: 2 awaiting full payment")).toBeInTheDocument()
    expect(screen.getByText("Overdue invoices: 2 past due date")).toBeInTheDocument()
  })

  it("renders the aging card with per-bucket counts and the API's total overdue amount", () => {
    render(<FinanceDashboard />)
    expect(screen.getByText("Receivables by Age")).toBeInTheDocument()
    expect(screen.getAllByText("1 invoice").length).toBe(3)
    expect(screen.getByText("Total overdue amount")).toBeInTheDocument()
    expect(screen.getByText("Br 1,234.50")).toBeInTheDocument()
  })

  it("labels the data scope instead of pretending client-side totals are institution-wide", () => {
    render(<FinanceDashboard />)
    expect(screen.getAllByText(/Most recent 200 invoices and 200 payments/i).length).toBeGreaterThanOrEqual(1)
  })

  it("shows empty states when there is no data", () => {
    mockedInvoices.mockReturnValue(query([]))
    mockedPayments.mockReturnValue(query([]))
    mockedAging.mockReturnValue(query({ buckets: {}, total_overdue: 0 }))
    render(<FinanceDashboard />)
    expect(screen.getByText("No invoices or payments yet")).toBeInTheDocument()
    expect(screen.getByText("No alerts — nothing open or overdue")).toBeInTheDocument()
    expect(screen.getByText("No open invoices — receivables are clear")).toBeInTheDocument()
  })
})
