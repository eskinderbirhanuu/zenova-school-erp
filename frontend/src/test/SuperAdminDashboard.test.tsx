import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import SuperAdminDashboard from "@/app/(super-admin)/super-admin/dashboard/page"
import { usePlatformAdminDashboard, usePlatformHealth, useAuditLogs } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return {
    ...actual,
    usePlatformAdminDashboard: vi.fn(),
    usePlatformHealth: vi.fn(),
    // The page also lists the platform audit trail; these tests do not exercise
    // it, and an un-mocked hook would need a QueryClientProvider around render.
    useAuditLogs: vi.fn(),
  }
})

const mockedPlatform = vi.mocked(usePlatformAdminDashboard)
const mockedHealth = vi.mocked(usePlatformHealth)
const mockedLogs = vi.mocked(useAuditLogs)

const q = (data: unknown, isLoading = false) => ({ data, isLoading }) as never

// BarChartCard renders through Recharts (SVG, no layout in jsdom) — fake it so
// tests can assert on the data it receives.
vi.mock("@/components/dashboard/bar-chart-card", () => ({
  default: function FakeBarChartCard({ title, description, data, xKey, emptyMessage }: { title: string; description?: string; data: Record<string, unknown>[]; xKey: string; emptyMessage?: string }) {
    return (
      <div data-testid={`bar-chart-${title}`}>
        <span>{title}</span>
        {description && <span>{description}</span>}
        {data.length > 0
          ? data.map((d, i) => <span key={i}>{String(d[xKey])}</span>)
          : <span>{emptyMessage || "No data available yet"}</span>}
      </div>
    )
  },
}))

const PLATFORM = {
  month: 10,
  year: 2026,
  total_transactions: 42,
  pending_fees: 100,
  invoiced_fees: 200,
  paid_fees: 700,
  total_revenue: 1000,
  totals: {
    schools_total: 12,
    schools_active: 9,
    licenses_total: 20,
    licenses_active: 15,
    users_total: 345,
  },
  schools_growth: [
    { month: "Sep", schools: 3 },
    { month: "Oct", schools: 5 },
  ],
  revenue_trend: [
    { month: "Sep", revenue: 400 },
    { month: "Oct", revenue: 600 },
  ],
  heartbeat_alerts: [
    { message: "Beta School has been silent for 30 hours", severity: "warning" },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  mockedPlatform.mockReturnValue(q(PLATFORM))
  mockedHealth.mockReturnValue(q(undefined))
  mockedLogs.mockReturnValue(q([]))
})

describe("SuperAdminDashboard", () => {
  it("shows the real KPI counts from the platform dashboard payload", () => {
    render(<SuperAdminDashboard />)
    expect(screen.getByText("Total Schools")).toBeInTheDocument()
    expect(screen.getByText("12")).toBeInTheDocument()
    expect(screen.getByText("Active Schools")).toBeInTheDocument()
    expect(screen.getByText("9")).toBeInTheDocument()
    expect(screen.getByText("Licenses")).toBeInTheDocument()
    expect(screen.getByText("Platform Users")).toBeInTheDocument()
    expect(screen.getByText("345")).toBeInTheDocument()
    expect(screen.getByText("Transactions MTD")).toBeInTheDocument()
    expect(screen.getByText("42")).toBeInTheDocument()
  })

  it("renders the school growth series from the payload, not a constant", () => {
    render(<SuperAdminDashboard />)
    const chart = screen.getByTestId("bar-chart-School Growth")
    expect(chart).toBeInTheDocument()
    expect(chart).toHaveTextContent("Sep")
    expect(chart).toHaveTextContent("Oct")
  })

  it("renders the fee pipeline by state (paid / invoiced / pending)", () => {
    render(<SuperAdminDashboard />)
    expect(screen.getByText("Platform Fee Pipeline")).toBeInTheDocument()
    expect(screen.getByText("Paid")).toBeInTheDocument()
    expect(screen.getByText("Invoiced")).toBeInTheDocument()
    expect(screen.getByText("Pending")).toBeInTheDocument()
    expect(screen.getByText(/across 42 transactions/)).toBeInTheDocument()
  })

  it("raises alerts only from the heartbeat alerts the API returned", () => {
    render(<SuperAdminDashboard />)
    expect(screen.getByText("Alert Center")).toBeInTheDocument()
    expect(screen.getByText("Beta School has been silent for 30 hours")).toBeInTheDocument()
  })

  it("shows the all-clear state when no school is silent", () => {
    mockedPlatform.mockReturnValue(q({ ...PLATFORM, heartbeat_alerts: [] }))
    render(<SuperAdminDashboard />)
    expect(screen.getByText("All schools reporting on schedule")).toBeInTheDocument()
  })

  it("does not invent KPI trends or placeholder numbers", () => {
    render(<SuperAdminDashboard />)
    expect(screen.queryByText("+6 this month")).not.toBeInTheDocument()
    expect(screen.queryByText("+2.4%")).not.toBeInTheDocument()
    expect(screen.queryByText("+342")).not.toBeInTheDocument()
    expect(screen.queryByText("Active Users Today")).not.toBeInTheDocument()
    expect(screen.queryByText("API Calls Today")).not.toBeInTheDocument()
  })

  it("shows an em dash instead of a zero when the payload carries no totals", () => {
    mockedPlatform.mockReturnValue(q({}))
    render(<SuperAdminDashboard />)
    expect(screen.getAllByText("—").length).toBeGreaterThan(0)
  })

  it("renders the audit trail rows returned by the API", () => {
    mockedLogs.mockReturnValue(q([
      { id: "log-1", action: "license.created", resource: "licenses", created_at: "2026-10-20T10:00:00Z", user: "admin@zenova.app" },
    ]))
    render(<SuperAdminDashboard />)
    expect(screen.getByText("Recent Activity")).toBeInTheDocument()
    expect(screen.getByText("license.created")).toBeInTheDocument()
    expect(screen.getByText("admin@zenova.app")).toBeInTheDocument()
  })
})
