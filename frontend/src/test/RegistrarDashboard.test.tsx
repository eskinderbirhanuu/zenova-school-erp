import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import RegistrarDashboard from "@/app/(registrar)/registrar/dashboard/page"
import {
  useStudents, useParents, useClasses, useSections,
  useDashboardOverview, useDashboardTrends,
} from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return {
    ...actual,
    useStudents: vi.fn(),
    useParents: vi.fn(),
    useClasses: vi.fn(),
    useSections: vi.fn(),
    useDashboardOverview: vi.fn(),
    useDashboardTrends: vi.fn(),
  }
})

const mockedStudents = vi.mocked(useStudents)
const mockedParents = vi.mocked(useParents)
const mockedClasses = vi.mocked(useClasses)
const mockedSections = vi.mocked(useSections)
const mockedOverview = vi.mocked(useDashboardOverview)
const mockedTrends = vi.mocked(useDashboardTrends)

function query(data: unknown, isLoading = false) {
  return { data, isLoading } as never
}

// BarChartCard / AreaChartCard render through Recharts (SVG, no layout in
// jsdom) — fake both so tests can assert on the data they receive.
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
vi.mock("@/components/dashboard/area-chart-card", () => ({
  default: function FakeAreaChartCard({ title, description, data, xKey, emptyMessage }: { title: string; description?: string; data: Record<string, unknown>[]; xKey: string; emptyMessage?: string }) {
    return (
      <div data-testid={`area-chart-${title}`}>
        <span>{title}</span>
        {description && <span>{description}</span>}
        {data.length > 0
          ? data.map((d, i) => <span key={i}>{String(d[xKey])}</span>)
          : <span>{emptyMessage || "No data available yet"}</span>}
      </div>
    )
  },
}))

const STUDENTS = [
  { id: "st1", student_id: "STU-001", first_name: "Abebe", last_name: "Kebede", gender: "male", status: "active", grade_name: "Grade 5", section_id: "sec1" },
  { id: "st2", student_id: "STU-002", first_name: "Sara", last_name: "Alemu", gender: "female", status: "active", grade_name: "Grade 5", section_id: "sec1" },
  { id: "st3", student_id: "STU-003", first_name: "Liu", last_name: "Wei", gender: "male", status: "active", grade_name: "Grade 7" },
  { id: "st4", student_id: "STU-004", first_name: "No", last_name: "Grade", gender: "male", status: "active" },
]

const PARENTS = [
  { id: "p1", full_name: "Parent One" },
  { id: "p2", full_name: "Parent Two" },
]

const OVERVIEW = {
  totals: { students: 4, staff: 10, teachers: 8, branches: 1 },
  finance: { revenue: 0 },
  academic_year: { name: "2025/2026" },
  recent_activity: [
    { action: "student.create", table_name: "students", created_at: "2026-10-10T08:00:00Z" },
    { action: "nfc.card_assigned", table_name: "nfc_cards", created_at: "2026-10-09T08:00:00Z" },
  ],
}

const TRENDS = {
  enrollment_trend: [
    { month: "Sep", students: 3 },
    { month: "Oct", students: 4 },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  mockedStudents.mockReturnValue(query(STUDENTS))
  mockedParents.mockReturnValue(query(PARENTS))
  mockedClasses.mockReturnValue(query([{ id: "c1", name: "Grade 5" }, { id: "c2", name: "Grade 7" }]))
  mockedSections.mockReturnValue(query([{ id: "sec1", name: "A", class_id: "c1" }]))
  mockedOverview.mockReturnValue(query(OVERVIEW))
  mockedTrends.mockReturnValue(query(TRENDS))
})

describe("RegistrarDashboard", () => {
  it("shows real KPI counts from students, parents, classes, and sections", () => {
    render(<RegistrarDashboard />)
    expect(screen.getByText("Students")).toBeInTheDocument()
    expect(screen.getByText("Parents")).toBeInTheDocument()
    expect(screen.getByText("Academic Year")).toBeInTheDocument()
    expect(screen.getByText("2025/2026")).toBeInTheDocument()
    expect(screen.getByText("Classes / Sections")).toBeInTheDocument()
    expect(screen.getByText("2 / 1")).toBeInTheDocument()
  })

  it("renders the real enrollment trend from /dashboard/trends, not synthesized months", () => {
    render(<RegistrarDashboard />)
    expect(screen.getByTestId("area-chart-Enrollment Trend")).toBeInTheDocument()
    expect(screen.getByText("Sep")).toBeInTheDocument()
    expect(screen.getByText("Oct")).toBeInTheDocument()
    // Fake months from the old mock data must never appear
    expect(screen.queryByText("Nov")).not.toBeInTheDocument()
    expect(screen.queryByText("Jan")).not.toBeInTheDocument()
  })

  it("groups students by their recorded grade, with an Ungraded fallback", () => {
    render(<RegistrarDashboard />)
    expect(screen.getByTestId("bar-chart-Students by Grade")).toBeInTheDocument()
    expect(screen.getByText("Grade 5")).toBeInTheDocument()
    expect(screen.getByText("Grade 7")).toBeInTheDocument()
    expect(screen.getByText("Ungraded")).toBeInTheDocument()
  })

  it("renders the real audit log as recent activity with humanized actions", () => {
    render(<RegistrarDashboard />)
    expect(screen.getByText("Student create")).toBeInTheDocument()
    expect(screen.getByText("Nfc card assigned")).toBeInTheDocument()
  })

  it("does not render a fabricated admissions funnel", () => {
    render(<RegistrarDashboard />)
    expect(screen.queryByText("Admissions Pipeline")).not.toBeInTheDocument()
    expect(screen.queryByText("Inquiry")).not.toBeInTheDocument()
  })

  it("labels the data scope", () => {
    render(<RegistrarDashboard />)
    expect(screen.getAllByText(/Most recent 200 student and parent records/i).length).toBeGreaterThanOrEqual(1)
  })

  it("shows empty states when there is no data", () => {
    mockedStudents.mockReturnValue(query([]))
    mockedParents.mockReturnValue(query([]))
    mockedTrends.mockReturnValue(query({}))
    mockedOverview.mockReturnValue(query({ totals: { students: 0, staff: 0, teachers: 0, branches: 0 }, finance: { revenue: 0 } }))
    render(<RegistrarDashboard />)
    expect(screen.getByText("No enrollment data recorded yet")).toBeInTheDocument()
    expect(screen.getByText("No students recorded yet")).toBeInTheDocument()
    expect(screen.getByText("No activity recorded yet")).toBeInTheDocument()
  })
})
