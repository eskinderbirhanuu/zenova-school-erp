import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import AuditorDashboard from "@/app/(auditor)/audit/dashboard/page"
import { useAuditLogs } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return {
    ...actual,
    useAuditLogs: vi.fn(),
  }
})

const mockedAuditLogs = vi.mocked(useAuditLogs)

const q = (data: unknown, isLoading = false) => ({ data, isLoading }) as never

// FeedCard uses animation/framer internals — fake it so tests can assert on
// the items it receives.
vi.mock("@/components/dashboard/feed-card", () => ({
  default: function FakeFeedCard({ title, items, emptyMessage }: { title: string; items?: unknown[]; emptyMessage?: string }) {
    return (
      <div data-testid={`feed-${title}`}>
        <span>{title}</span>
        {items && items.length > 0
          ? items.map((it, i) => <span key={i}>{JSON.stringify(it)}</span>)
          : <span>{emptyMessage || "No data available yet"}</span>}
      </div>
    )
  },
}))

const LOGS = [
  {
    id: 1,
    user_id: 11,
    table_name: "payments",
    action: "create",
    timestamp: "2026-10-10T09:15:00Z",
  },
  {
    id: 2,
    user_id: 12,
    table_name: "students",
    action: "update",
    timestamp: "2026-10-10T08:40:00Z",
  },
  {
    id: 3,
    user_id: 11,
    table_name: "payments",
    action: "delete",
    timestamp: "2026-10-10T07:05:00Z",
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  mockedAuditLogs.mockReturnValue(q(LOGS))
})

describe("AuditorDashboard", () => {
  it("computes KPI counts from real audit logs, not fabricated trends", () => {
    render(<AuditorDashboard />)
    // KPICard shows real counts; fabricated "+12" trend must never appear
    expect(screen.getByText("Audit Logs")).toBeInTheDocument()
    expect(screen.getByText("3")).toBeInTheDocument()
    expect(screen.queryByText("+12")).not.toBeInTheDocument()
    expect(screen.queryByText("▲")).not.toBeInTheDocument()
  })

  it("renders the real audit log feed", () => {
    render(<AuditorDashboard />)
    const feed = screen.getByTestId("feed-Recent Activity")
    expect(feed).toBeInTheDocument()
    // The AuditLog type has table_name/user_id — old fake user/resource fields must be gone
    expect(feed.textContent).toContain("payments")
    expect(feed.textContent).toContain("students")
  })

  it("uses the raw logs array from useAuditLogs (plain array, not {logs})", () => {
    // Regression: page used to read `rawLogsData.logs`, which never exists —
    // KPIs always showed 0. With a plain array the KPIs must count entries.
    render(<AuditorDashboard />)
    expect(screen.getByText("3")).toBeInTheDocument()
  })

  it("shows honest empty states when there are no logs", () => {
    mockedAuditLogs.mockReturnValue(q([]))
    render(<AuditorDashboard />)
    // KPIs zero out and chart/feed cards show their empty message
    expect(screen.getAllByText("No data available yet").length).toBeGreaterThan(0)
  })

  it("renders quick links to real auditor pages, not hardcoded placeholder cards", () => {
    render(<AuditorDashboard />)
    // Real links to the existing auditor pages
    const logsLink = screen.getByRole("link", { name: /View Logs/i })
    expect(logsLink).toHaveAttribute("href", "/audit/logs")
    const reportsLink = screen.getByRole("link", { name: /Generate Report/i })
    expect(reportsLink).toHaveAttribute("href", "/audit/reports")
  })

  it("does not render hardcoded compliance card", () => {
    render(<AuditorDashboard />)
    expect(screen.queryByText("Compliance")).not.toBeInTheDocument()
  })
})
