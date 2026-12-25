import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useStudentPortalDashboard } from "@/hooks/queries"
import { StudentDashboardView } from "./student-dashboard-view"

vi.mock("@/hooks/queries", () => ({
  useStudentPortalDashboard: vi.fn(),
}))

const dashboard = {
  student_name: "Abebe Kebede",
  student_id: "STU-001",
  grade_name: "Grade 8",
  section_name: "B",
  admission_date: "2026-09-01",
  attendance_pct: 90,
  total_days: 10,
  present_days: 9,
  absent_days: 1,
  late_days: 0,
  subject_grades: [{ subject: "Mathematics", score: 82, max_score: 100, grade: "A" }],
  today_schedule: [{ time: "09:00", subject: "Mathematics", room: "Room 2" }],
  upcoming_assignments: [{ title: "Algebra worksheet", subject: "Mathematics", due_date: "2026-12-01" }],
  wallet_balance: 125,
}

describe("StudentDashboardView", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useStudentPortalDashboard).mockReturnValue({
      data: dashboard,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useStudentPortalDashboard>)
  })

  it("renders the backend dashboard contract without fabricated defaults", () => {
    render(<StudentDashboardView />)

    expect(screen.getByText("Welcome, Abebe Kebede")).toBeInTheDocument()
    expect(screen.getByText("STU-001")).toBeInTheDocument()
    expect(screen.getByText("90%")).toBeInTheDocument()
    expect(screen.getAllByText("Mathematics")).toHaveLength(3)
    expect(screen.getByText("Algebra worksheet")).toBeInTheDocument()
    expect(screen.getByText("Room 2")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /all assignments/i })).toHaveAttribute("href", "/student/assignments")
  })

  it("distinguishes missing attendance and wallet records from real zero values", () => {
    vi.mocked(useStudentPortalDashboard).mockReturnValue({
      data: {
        ...dashboard,
        total_days: 0,
        attendance_pct: 0,
        wallet_balance: null,
        subject_grades: [],
        today_schedule: [],
        upcoming_assignments: [],
      },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useStudentPortalDashboard>)

    render(<StudentDashboardView />)

    expect(screen.getByText("No attendance records yet")).toBeInTheDocument()
    expect(screen.getByText("No wallet account on record")).toBeInTheDocument()
    expect(screen.getByText("No exam results are available yet.")).toBeInTheDocument()
    expect(screen.getByText("No timetable entries are available for today.")).toBeInTheDocument()
  })

  it("shows a retry action when the student dashboard request fails", () => {
    const refetch = vi.fn()
    vi.mocked(useStudentPortalDashboard).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("Request failed"),
      refetch,
    } as unknown as ReturnType<typeof useStudentPortalDashboard>)

    render(<StudentDashboardView />)

    expect(screen.getByRole("alert")).toHaveTextContent("Request failed")
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(refetch).toHaveBeenCalledOnce()
  })
})
