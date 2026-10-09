import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import FeeCollectionPage from "@/app/(finance)/finance/fee-collection/page"
import { useInvoices, useStudents } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return { ...actual, useInvoices: vi.fn(), useStudents: vi.fn() }
})

const mockedInvoices = vi.mocked(useInvoices)
const mockedStudents = vi.mocked(useStudents)

function query(data: unknown, isLoading = false) {
  return { data, isLoading } as never
}

const STUDENTS = [
  { id: "s1", first_name: "A", last_name: "One", grade_name: "Grade 9" },
  { id: "s2", first_name: "B", last_name: "Two", grade_name: "Grade 10" },
]

const INVOICES = [
  { id: "i1", invoice_number: "INV-1", student_id: "s1", total_amount: 1000, paid_amount: 600, status: "partial" },
  { id: "i2", invoice_number: "INV-2", student_id: "s2", total_amount: 500, paid_amount: 500, status: "paid" },
  { id: "i3", invoice_number: "INV-3", student_id: "s1", total_amount: 500, paid_amount: 0, status: "pending" },
]

beforeEach(() => {
  vi.clearAllMocks()
  mockedInvoices.mockReturnValue(query(INVOICES))
  mockedStudents.mockReturnValue(query(STUDENTS))
})

describe("FeeCollectionPage", () => {
  it("aggregates invoiced/collected per grade from real invoice rows", () => {
    render(<FeeCollectionPage />)
    expect(screen.getByText("Grade 9")).toBeInTheDocument()
    expect(screen.getByText("Grade 10")).toBeInTheDocument()
    // Grade 9: 1500 invoiced, 600 collected → 40%
    expect(screen.getByText("40.0%")).toBeInTheDocument()
    // Grade 10: 500 invoiced, 500 collected → 100%
    expect(screen.getByText("100.0%")).toBeInTheDocument()
  })

  it("computes the overall collection rate from the same rows", () => {
    render(<FeeCollectionPage />)
    // 1100 collected of 2000 invoiced → 55%
    expect(screen.getAllByText("55.0%").length).toBeGreaterThanOrEqual(1)
  })

  it("groups invoices with no matching student under Unassigned instead of dropping them", () => {
    mockedInvoices.mockReturnValue(
      query([{ id: "i9", invoice_number: "INV-9", student_id: "missing", total_amount: 100, paid_amount: 0, status: "pending" }]),
    )
    render(<FeeCollectionPage />)
    expect(screen.getByText("Unassigned")).toBeInTheDocument()
  })

  it("warns that figures may be partial when the fetch hits its limit", () => {
    const many = Array.from({ length: 200 }, (_, i) => ({
      id: `i${i}`, invoice_number: `INV-${i}`, student_id: "s1", total_amount: 10, paid_amount: 10, status: "paid",
    }))
    mockedInvoices.mockReturnValue(query(many))
    render(<FeeCollectionPage />)
    expect(screen.getByText(/figures may be partial/)).toBeInTheDocument()
  })

  it("shows an empty state when no invoices exist", () => {
    mockedInvoices.mockReturnValue(query([]))
    render(<FeeCollectionPage />)
    expect(screen.getByText("No invoices yet — collection figures appear once fees are billed.")).toBeInTheDocument()
  })
})
