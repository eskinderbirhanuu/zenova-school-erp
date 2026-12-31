import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { TodayPeriodsCard } from "./today-periods-card"
import type { PeriodRow } from "@/services/spine"

const PERIODS: PeriodRow[] = [
  {
    entry_id: "e1",
    period_number: 1,
    start_time: "08:00",
    end_time: "08:45",
    status: "past",
    subject_id: "s1",
    subject: "Civics",
    teacher_id: "t1",
    teacher_name: "Mr. Alemu",
    section_id: "sec1",
    section_name: "A",
    class_name: "Grade 9",
    room: "Room 1",
  },
  {
    entry_id: "e2",
    period_number: 2,
    start_time: "09:00",
    end_time: "09:45",
    status: "current",
    subject_id: "s2",
    subject: "Maths",
    teacher_id: "t2",
    teacher_name: "Ms. Bekele",
    section_id: "sec1",
    section_name: "A",
    class_name: "Grade 9",
    room: "Room 2",
  },
  {
    entry_id: "e3",
    period_number: 3,
    start_time: "10:00",
    end_time: "10:45",
    status: "next",
    subject_id: "s3",
    subject: "English",
    teacher_id: "t3",
    teacher_name: "Mr. Tadesse",
    section_id: "sec1",
    section_name: "A",
    class_name: "Grade 9",
    room: "Room 3",
  },
]

describe("TodayPeriodsCard", () => {
  it("lists the day's periods with the running one marked", () => {
    const { container } = render(
      <TodayPeriodsCard
        periods={PERIODS}
        summary={{ total: 3, past: 1, current: PERIODS[1], next: PERIODS[2] }}
      />,
    )

    expect(screen.getByText("Maths")).toBeInTheDocument()
    expect(screen.getByText("English")).toBeInTheDocument()
    expect(screen.getByText("Civics")).toBeInTheDocument()

    const rows = container.querySelectorAll("li[data-status]")
    expect(rows).toHaveLength(3)
    expect(container.querySelector('li[data-status="current"]')?.textContent).toContain("Maths")
    expect(container.querySelector('li[data-status="next"]')?.textContent).toContain("English")
  })

  it("shows the empty state when the day has no periods", () => {
    render(<TodayPeriodsCard periods={[]} />)
    expect(screen.getByText("No periods scheduled for today.")).toBeInTheDocument()
  })

  it("shows the loading state while the day is loading", () => {
    render(<TodayPeriodsCard periods={[]} isLoading />)
    expect(screen.getByText("Loading today's periods…")).toBeInTheDocument()
  })
})
