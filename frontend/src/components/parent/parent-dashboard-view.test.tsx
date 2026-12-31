import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useParentDashboard } from "@/hooks/queries"
import { ParentDashboardView } from "./parent-dashboard-view"

vi.mock("@/hooks/queries", () => ({
  useParentDashboard: vi.fn(),
}))

vi.mock("@/hooks/spine", () => ({
  useTimetableToday: () => ({ data: undefined, isLoading: false }),
}))

const children = [
  {
    id: "student-1",
    full_name: "Abebe Kebede",
    student_id: "STU-001",
    class_name: "Grade 8",
    relationship: "Father",
    attendance_present: 8,
    attendance_total: 10,
    attendance_absent: 2,
    attendance_late: 0,
    grades: [{ subject: "Mathematics", exam: "Midterm", score: 82, max_score: 100, grade: "A" }],
    fees: [{ label: "Term 1", amount: "1000", paid: "400", status: "pending" }],
  },
  {
    id: "student-2",
    full_name: "Sara Kebede",
    student_id: "STU-002",
    class_name: "Grade 5",
    relationship: "Mother",
    attendance_present: 0,
    attendance_total: 0,
    attendance_absent: 0,
    attendance_late: 0,
    grades: [],
    fees: [],
  },
]

describe("ParentDashboardView", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useParentDashboard).mockReturnValue({
      data: { parent: { full_name: "Parent Kebede" }, children },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useParentDashboard>)
  })

  it("shows only linked children and updates the actual child's dashboard when selected", () => {
    render(<ParentDashboardView />)

    expect(screen.getByText("Welcome, Parent Kebede")).toBeInTheDocument()
    expect(screen.getAllByText("Abebe Kebede")).toHaveLength(2)
    expect(screen.getByText("80%")).toBeInTheDocument()
    expect(screen.getByText("Mathematics")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /outstanding fees/i })).toHaveAttribute("href", "/parent/wallet")

    fireEvent.click(screen.getByText("Sara Kebede").closest("button")!)

    expect(screen.getByText("No attendance records yet")).toBeInTheDocument()
    expect(screen.getByText("No exam results are available yet.")).toBeInTheDocument()
    expect(screen.getByText("No invoices are available for this student.")).toBeInTheDocument()
  })

  it("shows a real empty state when the parent has no linked students", () => {
    vi.mocked(useParentDashboard).mockReturnValue({
      data: { parent: { full_name: "Parent Kebede" }, children: [] },
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useParentDashboard>)

    render(<ParentDashboardView />)

    expect(screen.getByText("No children are linked to this account")).toBeInTheDocument()
    expect(screen.getByText(/ask your school administrator/i)).toBeInTheDocument()
  })

  it("exposes a retry action when the dashboard request fails", () => {
    const refetch = vi.fn()
    vi.mocked(useParentDashboard).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("Request failed"),
      refetch,
    } as unknown as ReturnType<typeof useParentDashboard>)

    render(<ParentDashboardView />)

    expect(screen.getByRole("alert")).toHaveTextContent("Request failed")
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(refetch).toHaveBeenCalledOnce()
  })
})
