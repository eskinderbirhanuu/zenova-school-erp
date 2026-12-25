import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import api from "@/services/api"
import { StudentImportWorkflow } from "./student-import-workflow"

vi.mock("@/services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

vi.mock("@/hooks/use-toast", () => ({
  toast: vi.fn(),
}))

const preview = (overrides: Partial<{
  total_rows: number
  valid_count: number
  failed_count: number
  duplicate_count: number
  rows: Array<{ row_number: number; data: Record<string, string>; errors: string[] }>
}> = {}) => ({
  total_rows: 1,
  valid_count: 0,
  failed_count: 1,
  duplicate_count: 0,
  rows: [{
    row_number: 2,
    data: {
      first_name: "Abebe",
      middle_name: "",
      last_name: "Kebede",
      gender: "",
      date_of_birth: "2010-01-15",
      student_id: "STU-1",
    },
    errors: ["gender: Field required"],
  }],
  ...overrides,
})

describe("StudentImportWorkflow", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("previews CSV rows before saving and displays row-level validation errors", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: preview() })
    render(<StudentImportWorkflow />)

    const file = new File(["first_name,last_name,gender,date_of_birth\nAbebe,Kebede,,2010-01-15"], "students.csv", {
      type: "text/csv",
    })
    fireEvent.change(screen.getByLabelText("Choose student import file"), { target: { files: [file] } })

    expect(await screen.findByText("Source row 2")).toBeInTheDocument()
    expect(screen.getByText("gender: Field required")).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith(
      "/students/import-preview-file",
      expect.any(FormData),
    )
    expect(screen.getByRole("button", { name: /review and import valid rows/i })).toBeDisabled()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it("allows correcting and revalidating a row, then requires explicit confirmation", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: preview() })
      .mockResolvedValueOnce({
        data: preview({
          valid_count: 1,
          failed_count: 0,
          rows: [{
            row_number: 2,
            data: {
              first_name: "Abebe",
              last_name: "Kebede",
              gender: "male",
              date_of_birth: "2010-01-15",
              student_id: "STU-1",
            },
            errors: [],
          }],
        }),
      })
      .mockResolvedValueOnce({
        data: {
          message: "1 students imported",
          total_rows: 1,
          imported_count: 1,
          failed_count: 0,
          duplicate_count: 0,
          skipped_count: 0,
          row_errors: [],
        },
      })
    render(<StudentImportWorkflow />)

    const file = new File(["csv"], "students.csv", { type: "text/csv" })
    fireEvent.change(screen.getByLabelText("Choose student import file"), { target: { files: [file] } })
    await screen.findByText("gender: Field required")
    fireEvent.change(screen.getByLabelText("Row 2 gender"), { target: { value: "male" } })
    fireEvent.click(screen.getByRole("button", { name: /revalidate edits/i }))

    await waitFor(() => expect(screen.getByRole("button", { name: /review and import valid rows/i })).toBeEnabled())
    fireEvent.click(screen.getByRole("button", { name: /review and import valid rows/i }))
    expect(await screen.findByText("Create 1 new student record? Existing records will not be overwritten. The server will validate all rows again before saving.")).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledTimes(2)

    fireEvent.click(screen.getByRole("button", { name: "Confirm import" }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(3))
    expect(await screen.findByText("Import summary")).toBeInTheDocument()
    expect(screen.getByText("1 students imported; 0 row(s) need attention.")).toBeInTheDocument()
  })

  it("rejects unsupported and oversized files without sending them to the API", () => {
    render(<StudentImportWorkflow />)
    const input = screen.getByLabelText("Choose student import file")

    fireEvent.change(input, {
      target: { files: [new File(["xls"], "students.xls", { type: "application/vnd.ms-excel" })] },
    })
    expect(screen.getByRole("alert")).toHaveTextContent("Legacy .xls files are not supported")

    const oversized = new File(["x"], "large.csv", { type: "text/csv" })
    Object.defineProperty(oversized, "size", { value: 10 * 1024 * 1024 + 1 })
    fireEvent.change(input, { target: { files: [oversized] } })
    expect(screen.getByRole("alert")).toHaveTextContent("Maximum size is 10 MB")
    expect(api.post).not.toHaveBeenCalled()
  })
})
