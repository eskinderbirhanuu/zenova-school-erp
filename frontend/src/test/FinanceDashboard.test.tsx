import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import FinanceDashboard from "@/app/(finance)/finance/dashboard/page"
import { useTrialBalance, useInvoices, usePayments, useInvoiceAging } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return { ...actual, useTrialBalance: vi.fn(), useInvoices: vi.fn(), usePayments: vi.fn(), useInvoiceAging: vi.fn() }
})

// The revenue chart fetches on its own; these tests are about the dashboard's
// derived numbers, so the widget is replaced with a stub.
vi.mock("@/components/dashboard/widgets/revenue-chart-widget", () => ({
  default: function FakeRevenueChart({ widgetId }: { widgetId: string }) {
    return <div data-testid={`widget-${widgetId}`} />
  },
}))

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
  { id: "p1", amount: 300, status: "completed", payment_date: "2026-10-02T10:00:00Z", payer_name: "Abebe" },
  { id: "p2", amount: 150, status: "pending", payment_date: "2026-10-04T10:00:00Z", payer_name: "Kebede" },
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
  it("shows the trial-balance KPIs and the real record counts", () => {
    render(<FinanceDashboard />)
    expect(screen.getByText("Total Debit")).toBeInTheDocument()
    expect(screen.getByText("Total Credit")).toBeInTheDocument()
    expect(screen.getByText("Invoices")).toBeInTheDocument()
    expect(screen.getByText("Payments")).toBeInTheDocument()
    expect(screen.getByText("Balance")).toBeInTheDocument()
    expect(screen.getByText("Balanced")).toBeInTheDocument()
  })

  it("derives the fee pipeline from the invoices it was given", () => {
    render(<FinanceDashboard />)
    expect(screen.getByText("Fee Pipeline")).toBeInTheDocument()
    expect(screen.getByText("Invoiced")).toBeInTheDocument()
    expect(screen.getByText("Collected")).toBeInTheDocument()
    expect(screen.getByText("Outstanding")).toBeInTheDocument()
    // 2,800 invoiced / 1,400 collected / 1,400 outstanding
    expect(screen.getByText("2,800")).toBeInTheDocument()
    expect(screen.getAllByText("1,400").length).toBe(2)
  })

  it("builds the transaction feed from the payments, newest first", () => {
    render(<FinanceDashboard />)
    expect(screen.getByText("Recent Transactions")).toBeInTheDocument()
    const newest = screen.getByText("Kebede")
    const older = screen.getByText("Abebe")
    expect(newest.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText("Pending")).toBeInTheDocument()
    expect(screen.getByText("Completed")).toBeInTheDocument()
  })

  it("derives alerts from the invoices instead of a constant", () => {
    render(<FinanceDashboard />)
    expect(screen.getByText("Action Alerts")).toBeInTheDocument()
    // two invoices are not fully paid (partial + pending)
    expect(screen.getByText("Pending invoices: 2")).toBeInTheDocument()
    expect(screen.getByText(/Outstanding receivables:/)).toBeInTheDocument()
  })

  it("renders the aging card with the outstanding amounts and the total", () => {
    render(<FinanceDashboard />)
    expect(screen.getByText("Outstanding Receivables")).toBeInTheDocument()
    expect(screen.getByText("Total Outstanding")).toBeInTheDocument()
    // The bucket labels depend on today's date, so assert one is rendered.
    expect(screen.getAllByText(/^\d+–\d+ days$|^90\+ days$/).length).toBeGreaterThan(0)
  })

  it("shows the settled state when nothing is outstanding", () => {
    mockedInvoices.mockReturnValue(query([
      { id: "i9", invoice_number: "INV-9", total_amount: 100, paid_amount: 100, status: "paid", created_at: "2026-10-01T09:00:00Z" },
    ]))
    mockedPayments.mockReturnValue(query([]))
    render(<FinanceDashboard />)
    expect(screen.getByText("No outstanding receivables — every invoice is settled.")).toBeInTheDocument()
    expect(screen.getByText("No recent activity")).toBeInTheDocument()
  })
})
