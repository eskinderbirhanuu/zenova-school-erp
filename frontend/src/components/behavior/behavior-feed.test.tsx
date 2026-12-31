import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { BehaviorList } from "./behavior-feed"
import type { BehaviorRecord } from "@/services/spine"

const LABELS = {
  positive: "Positive",
  neutral: "Neutral",
  warning: "Warning",
  negative: "Negative",
  points: "{points} pts",
  empty: "No behaviour points yet",
  emptyHint: "Notes appear here as teachers record them.",
}

const RECORDS: BehaviorRecord[] = [
  {
    id: "b1",
    student_id: "s1",
    student_name: "Hanna Bekele",
    section_id: "sec1",
    category: "positive",
    points: 1,
    note: "Helped a classmate",
    created_at: "2026-12-31T08:00:00",
  },
  {
    id: "b2",
    student_id: "s2",
    student_name: "Abel Tesfaye",
    section_id: "sec1",
    category: "negative",
    points: -3,
    note: "",
    created_at: "2026-12-31T09:00:00",
  },
]

describe("BehaviorList", () => {
  it("explains an empty log", () => {
    render(<BehaviorList records={[]} labels={LABELS} />)
    expect(screen.getByText("No behaviour points yet")).toBeDefined()
  })

  it("shows the student, the category label, the points and the note", () => {
    render(<BehaviorList records={RECORDS} labels={LABELS} />)
    expect(screen.getByText("Hanna Bekele")).toBeDefined()
    expect(screen.getByText("Positive")).toBeDefined()
    expect(screen.getByText("1 pts")).toBeDefined()
    expect(screen.getByText("Helped a classmate")).toBeDefined()
    expect(screen.getByText("Negative")).toBeDefined()
    expect(screen.getByText("-3 pts")).toBeDefined()
  })
})
