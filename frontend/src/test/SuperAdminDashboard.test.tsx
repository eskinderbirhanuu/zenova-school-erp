import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import SuperAdminDashboard from "@/app/(super-admin)/super-admin/dashboard/page"
import { usePlatformAdminDashboard, usePlatformHealth } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return {
    ...actual,
    usePlatformAdminDashboard: vi.fn(),
    usePlatformHealth: vi.fn(),
  }
})

const mockedPlatform = vi.mocked(usePlatformAdminDashboard)
const mockedHealth = vi.mocked(usePlatformHealth)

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
  school_rankings: [
    { school_id: "s1", school_name: "Alpha Academy", transactions: 30, revenue: 700 },
    { school_id: "s2", school_name: "Beta School", transactions: 12, revenue: 300 },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  mockedPlatform.mockReturnValue(q(PLATFORM))
  mockedHealth.mockReturnValue(q(undefined))
})

describe("SuperAdminDashboard", () => {
  it("shows real KPI counts from the platform dashboard payload", () => {
    render(<SuperAdminDashboard />)
    expect(screen.getByText("Schools This Month")).toBeInTheDocument()
    expect(screen.getByText("2")).toBeInTheDocument()
    expect(screen.getByText("Transactions")).toBeInTheDocument()
    expect(screen.getByText("42")).toBeInTheDocument()
    expect(screen.getByText("Revenue MTD")).toBeInTheDocument()
  })

  it("renders the real school revenue rankings, not a fabricated monthly growth series", () => {
    render(<SuperAdminDashboard />)
    expect(screen.getByTestId("bar-chart-School Revenue Rankings")).toBeInTheDocument()
    expect(screen.getByText("Alpha Academy")).toBeInTheDocument()
    expect(screen.getByText("Beta School")).toBeInTheDocument()
    // The old fake monthlySchools mock must never appear
    expect(screen.queryByText("Jan")).not.toBeInTheDocument()
    expect(screen.queryByText("School Growth")).not.toBeInTheDocument()
  })

  it("renders the real fee-status breakdown (pending / invoiced / paid)", () => {
    render(<SuperAdminDashboard />)
    expect(screen.getByTestId("bar-chart-Platform Fees by Status")).toBeInTheDocument()
    expect(screen.getByText("Pending")).toBeInTheDocument()
    expect(screen.getByText("Invoiced")).toBeInTheDocument()
    expect(screen.getByText("Paid")).toBeInTheDocument()
  })

  it("does not render fabricated health, alert, or metric-badge widgets", () => {
    render(<SuperAdminDashboard />)
    // Old mock-only widgets
    expect(screen.queryByText("Active Users Today")).not.toBeInTheDocument()
    expect(screen.queryByText("API Calls Today")).not.toBeInTheDocument()
    expect(screen.queryByText("Alert Center")).not.toBeInTheDocument()
    // Fabricated "Active Schools 42" KPI is gone
    expect(screen.queryByText("Active Schools")).not.toBeInTheDocument()
  })

  it("does not render fabricated KPI trends", () => {
    render(<SuperAdminDashboard />)
    expect(screen.queryByText("+6 this month")).not.toBeInTheDocument()
    expect(screen.queryByText("+2.4%")).not.toBeInTheDocument()
    expect(screen.queryByText("+342")).not.toBeInTheDocument()
  })

  it("shows honest empty states when there is no platform data", () => {
    mockedPlatform.mockReturnValue(q({}))
    render(<SuperAdminDashboard />)
    expect(screen.getByText("No school revenue recorded yet")).toBeInTheDocument()
    expect(screen.getByText("No fees recorded yet")).toBeInTheDocument()
  })

  it("renders the real system health services from /platform/health", () => {
    mockedHealth.mockReturnValue(q({
      status: "ok",
      services: [
        { name: "Database", status: "operational", detail: "1.2ms" },
        { name: "Redis", status: "operational", detail: null },
        { name: "License Server", status: "degraded", detail: "HTTP 503" },
      ],
      alerts: [{ severity: "warning", message: "License server is degraded", source: "license_server" }],
    }))
    render(<SuperAdminDashboard />)
    expect(screen.getByText("System Health")).toBeInTheDocument()
    expect(screen.getByText("Database")).toBeInTheDocument()
    expect(screen.getByText("Redis")).toBeInTheDocument()
    expect(screen.getByText("License Server")).toBeInTheDocument()
    expect(screen.getByText("License server is degraded")).toBeInTheDocument()
    // Fabricated service names from the old mock must never appear
    expect(screen.queryByText("Authentication Service")).not.toBeInTheDocument()
  })

  it("shows the all-clear state when there are no alerts", () => {
    mockedHealth.mockReturnValue(q({ status: "ok", services: [{ name: "Database", status: "operational" }], alerts: [] }))
    render(<SuperAdminDashboard />)
    expect(screen.getByText("No active alerts")).toBeInTheDocument()
  })

  it("omits the health section entirely when /platform/health has no data", () => {
    mockedHealth.mockReturnValue(q(undefined))
    render(<SuperAdminDashboard />)
    expect(screen.queryByText("System Health")).not.toBeInTheDocument()
  })
})
