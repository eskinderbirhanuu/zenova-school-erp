import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen } from "@testing-library/react"
import ClassAttendanceCard from "@/components/dashboard/class-attendance-card"
import UpcomingExamsCard from "@/components/dashboard/upcoming-exams-card"
import MyRosterCard from "@/components/dashboard/my-roster-card"
import SchoolYearProgressCard from "@/components/dashboard/school-year-progress-card"
import { useAcademicYears, useSemesters, useAttendance, useMyTimetable, useExams, useMyStudents } from "@/hooks/queries"

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return {
    ...actual,
    useAcademicYears: vi.fn(),
    useSemesters: vi.fn(),
    useAttendance: vi.fn(),
    useMyTimetable: vi.fn(),
    useExams: vi.fn(),
    useMyStudents: vi.fn(),
  }
})

const mocked = {
  useAcademicYears: vi.mocked(useAcademicYears),
  useSemesters: vi.mocked(useSemesters),
  useAttendance: vi.mocked(useAttendance),
  useMyTimetable: vi.mocked(useMyTimetable),
  useExams: vi.mocked(useExams),
  useMyStudents: vi.mocked(useMyStudents),
}

function query(data: unknown, isLoading = false) {
  return { data, isLoading } as never
}

const DAY_MS = 86_400_000
// Frozen clock: the widgets derive progress/countdowns from the current date,
// so a real clock makes day-boundary assertions flaky.
const NOW = new Date("2026-10-10T09:00:00.000Z")
const isoDaysFromNow = (days: number) => new Date(NOW.getTime() + days * DAY_MS).toISOString().slice(0, 10)

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  vi.clearAllMocks()
  mocked.useAcademicYears.mockReturnValue(query([]))
  mocked.useSemesters.mockReturnValue(query([]))
  mocked.useAttendance.mockReturnValue(query([]))
  mocked.useMyTimetable.mockReturnValue(query([]))
  mocked.useExams.mockReturnValue(query([]))
  mocked.useMyStudents.mockReturnValue(query([]))
})

afterEach(() => {
  vi.useRealTimers()
})

describe("ClassAttendanceCard", () => {
  it("shows an honest empty state with a link to mark attendance when nothing is marked", () => {
    render(<ClassAttendanceCard />)
    expect(screen.getByText("No attendance marked yet today")).toBeInTheDocument()
    expect(screen.getByText("Mark attendance").closest("a")).toHaveAttribute("href", "/teacher/attendance/mark")
  })

  it("does not invent counts when there is no data", () => {
    render(<ClassAttendanceCard />)
    expect(screen.queryByText(/records marked today/)).not.toBeInTheDocument()
  })

  it("summarises real attendance rows by status", () => {
    mocked.useAttendance.mockReturnValue(
      query([
        { id: "1", status: "present" },
        { id: "2", status: "present" },
        { id: "3", status: "absent" },
        { id: "4", status: "late" },
      ]),
    )
    render(<ClassAttendanceCard />)
    expect(screen.getByText("4 records marked today")).toBeInTheDocument()
    expect(screen.queryByText("No attendance marked yet today")).not.toBeInTheDocument()
    expect(screen.getByText("Present")).toBeInTheDocument()
    expect(screen.getByText("Absent")).toBeInTheDocument()
  })

  it("renders the day's classes from the teacher's own timetable", () => {
    mocked.useAttendance.mockReturnValue(query([]))
    mocked.useMyTimetable.mockReturnValue(
      query([
        { id: "t1", day_of_week: new Date().getDay(), class_name: "Grade 10A" },
        { id: "t2", day_of_week: (new Date().getDay() + 1) % 7, class_name: "Grade 11B" },
      ]),
    )
    render(<ClassAttendanceCard />)
    expect(screen.getByText("Grade 10A")).toBeInTheDocument()
    expect(screen.queryByText("Grade 11B")).not.toBeInTheDocument()
  })
})

describe("UpcomingExamsCard", () => {
  it("shows an empty state when no exams are upcoming", () => {
    mocked.useExams.mockReturnValue(query([{ id: "e1", exam_date: isoDaysFromNow(-5), subject_name: "Maths" }]))
    render(<UpcomingExamsCard />)
    expect(screen.getByText("No upcoming exams scheduled.")).toBeInTheDocument()
  })

  it("lists future exams only, with a countdown badge", () => {
    mocked.useExams.mockReturnValue(
      query([
        { id: "past", exam_date: isoDaysFromNow(-3), subject_name: "Old Exam" },
        { id: "today", exam_date: isoDaysFromNow(0), subject_name: "Biology", exam_type_name: "Mid-Term", class_name: "Grade 9A" },
        { id: "soon", exam_date: isoDaysFromNow(3), subject_name: "Chemistry" },
      ]),
    )
    render(<UpcomingExamsCard />)
    expect(screen.getByText("Biology")).toBeInTheDocument()
    expect(screen.getByText("Today")).toBeInTheDocument()
    expect(screen.getByText("in 3 days")).toBeInTheDocument()
    expect(screen.queryByText("Old Exam")).not.toBeInTheDocument()
  })

  it("ignores exams with no date instead of guessing", () => {
    mocked.useExams.mockReturnValue(query([{ id: "nodate", subject_name: "Undated" }]))
    render(<UpcomingExamsCard />)
    expect(screen.getByText("No upcoming exams scheduled.")).toBeInTheDocument()
  })
})

describe("MyRosterCard", () => {
  it("shows the empty state when the teacher has no assigned students", () => {
    render(<MyRosterCard />)
    expect(screen.getByText("No students assigned to your grades yet.")).toBeInTheDocument()
  })

  it("renders real students grouped by section", () => {
    mocked.useMyStudents.mockReturnValue(
      query([
        { id: "s1", first_name: "Abebe", last_name: "Kebede", student_id: "STU-1", section_name: "9A" },
        { id: "s2", first_name: "Sara", last_name: "Tesfaye", student_id: "STU-2", section_name: "9A" },
      ]),
    )
    render(<MyRosterCard />)
    expect(screen.getByText("2 students across 1 group")).toBeInTheDocument()
    expect(screen.getByText("Abebe Kebede")).toBeInTheDocument()
    expect(screen.getByText("Sara Tesfaye")).toBeInTheDocument()
    expect(screen.getByText("9A · 2")).toBeInTheDocument()
  })
})

describe("SchoolYearProgressCard", () => {
  it("explains when no academic year is configured", () => {
    render(<SchoolYearProgressCard />)
    expect(screen.getByText("No academic year has been set up for this school yet.")).toBeInTheDocument()
  })

  it("computes term progress from real semester dates", () => {
    mocked.useAcademicYears.mockReturnValue(query([{ id: "y1", name: "2026/27", is_current: true }]))
    mocked.useSemesters.mockReturnValue(
      query([
        {
          id: "s1",
          name: "Semester 1",
          academic_year_id: "y1",
          start_date: new Date(NOW.getTime() - 30 * DAY_MS).toISOString(),
          end_date: new Date(NOW.getTime() + 30 * DAY_MS).toISOString(),
        },
      ]),
    )
    render(<SchoolYearProgressCard />)
    expect(screen.getByText("2026/27 — Semester 1")).toBeInTheDocument()
    expect(screen.getByText("50%")).toBeInTheDocument()
    expect(screen.getByText("days remaining")).toBeInTheDocument()
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50")
  })

  it("falls back to the current year when no semester covers today", () => {
    mocked.useAcademicYears.mockReturnValue(query([{ id: "y1", name: "2026/27", is_current: true }]))
    mocked.useSemesters.mockReturnValue(query([]))
    render(<SchoolYearProgressCard />)
    expect(screen.getByText("2026/27")).toBeInTheDocument()
    expect(screen.queryByText(/days remaining/)).not.toBeInTheDocument()
  })
})
