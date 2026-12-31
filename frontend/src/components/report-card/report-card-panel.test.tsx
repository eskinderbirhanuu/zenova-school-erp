import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ReportCardList, ReportCardSheet } from "./report-card-panel"
import type { ReportCardDetail, ReportCardSummary } from "@/services/spine"

const LIST_LABELS = {
  unnamed: "Report card",
  generated: "Generated {date}",
  empty: "No report cards yet",
  emptyHint: "A report card appears here once the school generates one.",
}

const SHEET_LABELS = {
  overall: "Overall",
  subject: "Subject",
  average: "Average",
  percentage: "Percentage",
  grade: "Grade",
  semester: "Semester",
}

const CARDS: ReportCardSummary[] = [
  {
    id: "c1",
    student_id: "s1",
    semester_id: "sem1",
    academic_year_id: "ay1",
    pdf_url: null,
    generated_at: "2026-12-20T10:00:00",
  },
]

const DETAIL: ReportCardDetail = {
  id: "c1",
  student_name: "Hanna Bekele",
  student_id: "STU-1",
  class_name: "Grade 8",
  semester_name: "Semester 1",
  overall_percentage: 82.5,
  overall_grade: "A",
  subject_grades: [
    { subject: "Maths", average: 88, max: 100, percentage: 88, grade: "A" },
    { subject: "English", average: 77, max: 100, percentage: 77, grade: "B" },
  ],
  generated_at: "2026-12-20T10:00:00",
}

describe("ReportCardList", () => {
  it("explains an empty semester list", () => {
    render(<ReportCardList cards={[]} labels={LIST_LABELS} onSelect={() => {}} />)
    expect(screen.getByText("No report cards yet")).toBeDefined()
  })

  it("reports the picked card", () => {
    const onSelect = vi.fn()
    render(<ReportCardList cards={CARDS} labels={LIST_LABELS} onSelect={onSelect} />)
    fireEvent.click(screen.getByText("Report card"))
    expect(onSelect).toHaveBeenCalledWith("c1")
  })
})

describe("ReportCardSheet", () => {
  it("prints the overall grade and every subject row", () => {
    render(<ReportCardSheet card={DETAIL} labels={SHEET_LABELS} />)
    expect(screen.getByText("Hanna Bekele")).toBeDefined()
    expect(screen.getByText("Grade 8 · Semester 1")).toBeDefined()
    expect(screen.getByText("Overall: 82.5% · A")).toBeDefined()
    expect(screen.getByText("Maths")).toBeDefined()
    expect(screen.getByText("88 / 100")).toBeDefined()
    expect(screen.getByText("77%")).toBeDefined()
  })
})
