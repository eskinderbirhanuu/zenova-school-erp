import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import TrialBalancePage from "@/app/(finance)/finance/trial-balance/page"
import EnrollmentChartWidget from "@/components/dashboard/widgets/enrollment-chart-widget"
import RevenueChartWidget from "@/components/dashboard/widgets/revenue-chart-widget"
import { useTrialBalance } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return { ...actual, useTrialBalance: vi.fn() }
})

const mockedTrialBalance = vi.mocked(useTrialBalance)

function query(data: unknown, isLoading = false) {
  return { data, isLoading } as never
}

const ROWS = [
  { account_id: "a1", account_number: "1000", account_name: "Cash", total_debit: 5000, total_credit: 1000, balance: 4000 },
  { account_id: "a2", account_number: "4000", account_name: "Fee Income", total_debit: 1000, total_credit: 5000, balance: 4000 },
]

beforeEach(() => {
  vi.clearAllMocks()
  mockedTrialBalance.mockReturnValue(query({ rows: ROWS, total_debit: 6000, total_credit: 6000 }))
})

describe("TrialBalancePage", () => {
  it("renders every real account row from the ledger", () => {
    render(<TrialBalancePage />)
    expect(screen.getByText("Cash")).toBeInTheDocument()
    expect(screen.getByText("Fee Income")).toBeInTheDocument()
    expect(screen.getByText("1000")).toBeInTheDocument()
    expect(screen.getByText("4000")).toBeInTheDocument()
  })

  it("reports the books as balanced when debits equal credits", () => {
    render(<TrialBalancePage />)
    expect(screen.getAllByText("Balanced").length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText("Out of balance")).not.toBeInTheDocument()
  })

  it("surfaces an out-of-balance ledger instead of hiding the difference", () => {
    mockedTrialBalance.mockReturnValue(query({ rows: ROWS, total_debit: 6000, total_credit: 5500 }))
    render(<TrialBalancePage />)
    expect(screen.getByText("Out of balance")).toBeInTheDocument()
    expect(screen.queryByText("Balanced")).not.toBeInTheDocument()
  })

  it("shows an empty state when no journal lines have been posted", () => {
    mockedTrialBalance.mockReturnValue(query({ rows: [], total_debit: 0, total_credit: 0 }))
    render(<TrialBalancePage />)
    expect(
      screen.getByText("No journal activity yet — this report fills in as entries are posted."),
    ).toBeInTheDocument()
  })

  it("filters accounts by name", () => {
    render(<TrialBalancePage />)
    fireEvent.change(screen.getByLabelText("Filter accounts"), { target: { value: "cash" } })
    expect(screen.getByText("Cash")).toBeInTheDocument()
    expect(screen.queryByText("Fee Income")).not.toBeInTheDocument()
  })

  it("shows an empty filter result without claiming there are no accounts", () => {
    render(<TrialBalancePage />)
    fireEvent.change(screen.getByLabelText("Filter accounts"), { target: { value: "zzz" } })
    expect(screen.getByText("No accounts match your filter.")).toBeInTheDocument()
    expect(
      screen.queryByText("No journal activity yet — this report fills in as entries are posted."),
    ).not.toBeInTheDocument()
  })
})

describe("chart widgets without real data", () => {
  it("EnrollmentChartWidget renders an empty state instead of mock data", () => {
    render(<EnrollmentChartWidget widgetId="enrollment" />)
    expect(screen.getByText("No enrollment data yet")).toBeInTheDocument()
  })

  it("EnrollmentChartWidget renders provided real data", () => {
    render(<EnrollmentChartWidget widgetId="enrollment" data={[{ month: "Sep", students: 42 }]} />)
    expect(screen.queryByText("No enrollment data yet")).not.toBeInTheDocument()
  })

  it("RevenueChartWidget renders an empty state instead of mock data", () => {
    render(<RevenueChartWidget widgetId="revenue" />)
    expect(screen.getByText("No revenue data yet")).toBeInTheDocument()
  })

  it("RevenueChartWidget renders provided real data", () => {
    render(
      <RevenueChartWidget widgetId="revenue" data={[{ month: "Sep", revenue: 100, expenses: 40 }]} />,
    )
    expect(screen.queryByText("No revenue data yet")).not.toBeInTheDocument()
  })
})
