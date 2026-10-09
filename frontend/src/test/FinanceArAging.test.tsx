import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import ArAgingPage from "@/app/(finance)/finance/ar-aging/page"
import { useInvoiceAging } from "@/hooks/queries"

vi.mock("@/hooks/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/queries")>()
  return { ...actual, useInvoiceAging: vi.fn() }
})

const mockedAging = vi.mocked(useInvoiceAging)

function query(data: unknown, isLoading = false) {
  return { data, isLoading } as never
}

const AGING = {
  buckets: { current: 3, "1_30": 2, "31_60": 1, "61_90": 0, "90_plus": 4 },
  total_overdue: 12500,
}

beforeEach(() => {
  vi.clearAllMocks()
  mockedAging.mockReturnValue(query(AGING))
})

describe("ArAgingPage", () => {
  it("renders each real bucket count and the overdue amount from the API", () => {
    render(<ArAgingPage />)
    expect(screen.getByText("Not yet due")).toBeInTheDocument()
    expect(screen.getByText("1–30 days overdue")).toBeInTheDocument()
    expect(screen.getByText("90+ days overdue")).toBeInTheDocument()
    // 7 of 10 invoices are overdue → 3 current + 7 overdue
    expect(screen.getByText("Overdue Invoices")).toBeInTheDocument()
    expect(screen.getByText("7")).toBeInTheDocument()
    expect(screen.getByText("10")).toBeInTheDocument()
  })

  it("does not split the overdue amount across buckets (the API does not provide it)", () => {
    render(<ArAgingPage />)
    const meters = screen.getAllByRole("meter")
    expect(meters).toHaveLength(5)
    // Only the aggregate overdue amount is rendered, never per-bucket currency.
    expect(screen.getByText("Total overdue amount")).toBeInTheDocument()
  })

  it("shows an empty state when nothing is outstanding", () => {
    mockedAging.mockReturnValue(
      query({ buckets: { current: 0, "1_30": 0, "31_60": 0, "61_90": 0, "90_plus": 0 }, total_overdue: 0 }),
    )
    render(<ArAgingPage />)
    expect(screen.getByText("No outstanding invoices — nothing to age.")).toBeInTheDocument()
  })

  it("marks buckets with aria-valuenow so the profile is screen-reader legible", () => {
    render(<ArAgingPage />)
    const meters = screen.getAllByRole("meter")
    const values = meters.map((m) => m.getAttribute("aria-valuenow"))
    expect(values).toEqual(["3", "2", "1", "0", "4"])
  })
})
