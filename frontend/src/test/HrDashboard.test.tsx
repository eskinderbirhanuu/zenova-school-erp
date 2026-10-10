import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import HrDashboard from "@/app/(hr)/hr/dashboard/page"
import { useStaff, useContracts, useAttendance } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return { ...actual, useStaff: vi.fn(), useContracts: vi.fn(), useAttendance: vi.fn() }
})

// BarChartCard renders through Recharts (SVG, no layout in jsdom) — fake it so
// tests can assert on the data it receives.
vi.mock("@/components/dashboard/bar-chart-card", () => ({
  default: function FakeBarChartCard({ title, description, data, xKey }: { title: string; description?: string; data: Record<string, unknown>[]; xKey: string }) {
    return (
      <div data-testid={`bar-chart-${title}`}>
        <span>{title}</span>
        {description && <span>{description}</span>}
        {data.map((d, i) => (
          <span key={i}>{String(d[xKey])}</span>
        ))}
      </div>
    )
  },
}))

const mockedStaff = vi.mocked(useStaff)
const mockedContracts = vi.mocked(useContracts)
const mockedAttendance = vi.mocked(useAttendance)

function query(data: unknown, isLoading = false) {
  return { data, isLoading } as never
}

const STAFF = [
  { id: "s1", first_name: "Abebe", last_name: "Kebede", department: "Teaching", created_at: "2026-10-01T08:00:00Z" },
  { id: "s2", first_name: "Sara", last_name: "Alemu", department: "Teaching", created_at: "2026-09-15T08:00:00Z" },
  { id: "s3", first_name: "Liu", last_name: "Wei", department: "Finance", created_at: "2026-09-10T08:00:00Z" },
  { id: "s4", first_name: "No", last_name: "Dept" },
]

const CONTRACTS = [
  { id: "c1", employee_id: "s1", type: "permanent", status: "active", start_date: "2026-09-01" },
  { id: "c2", employee_id: "s3", type: "fixed_term", status: "active", start_date: "2026-10-01", end_date: "2027-10-01" },
]

const TODAY = new Date().toISOString().slice(0, 10)
const ATTENDANCE = [
  { id: "a1", entity_type: "staff", entity_id: "s1", date: TODAY, status: "present" },
  { id: "a2", entity_type: "staff", entity_id: "s2", date: TODAY, status: "present" },
  { id: "a3", entity_type: "staff", entity_id: "s3", date: TODAY, status: "absent" },
  { id: "a4", entity_type: "staff", entity_id: "s4", date: TODAY, status: "late" },
]

beforeEach(() => {
  vi.clearAllMocks()
  mockedStaff.mockReturnValue(query(STAFF))
  mockedContracts.mockReturnValue(query(CONTRACTS))
  mockedAttendance.mockReturnValue(query(ATTENDANCE))
})

describe("HrDashboard", () => {
  it("groups headcount by real department from staff records", () => {
    render(<HrDashboard />)
    expect(screen.getByText("Teaching")).toBeInTheDocument()
    expect(screen.getByText("Finance")).toBeInTheDocument()
    // "4" renders in both the Employees and Today's Attendance KPIs
    expect(screen.getAllByText("4").length).toBe(2)
  })

  it("classifies staff with no department under Unassigned instead of dropping them", () => {
    render(<HrDashboard />)
    expect(screen.getByText("Unassigned")).toBeInTheDocument()
  })

  it("builds the HR feed from real hires and contracts, newest first", () => {
    render(<HrDashboard />)
    expect(screen.getAllByText("New staff onboarded").length).toBe(3)
    // detail and time are separate text nodes ("Abebe Kebede — Teaching — Oct 1")
    expect(screen.getByText(/Abebe Kebede — Teaching/)).toBeInTheDocument()
    expect(screen.getByText("Contract registered")).toBeInTheDocument()
    // Newest event first: s1 hire (Oct 1 08:00) above the c2 contract (Oct 1 00:00)
    const firstHire = screen.getAllByText("New staff onboarded")[0]
    const c2 = screen.getByText("Contract registered")
    expect(firstHire.compareDocumentPosition(c2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("shows the attendance KPI with a real present/total breakdown", () => {
    render(<HrDashboard />)
    expect(screen.getByText("2 present of 4 recorded")).toBeInTheDocument()
  })

  it("shows an empty attendance state when nothing is recorded today", () => {
    mockedAttendance.mockReturnValue(query([]))
    render(<HrDashboard />)
    // Empty-state message is the fake BarChartCard's description prop
    expect(screen.getByText(`No attendance recorded for ${TODAY}`)).toBeInTheDocument()
  })

  it("labels the data scope on real-data widgets", () => {
    render(<HrDashboard />)
    expect(screen.getAllByText(/Most recent 200 records per source/i).length).toBeGreaterThanOrEqual(1)
  })
})
