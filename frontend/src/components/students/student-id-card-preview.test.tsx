import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useApiQuery } from "@/hooks/use-api"
import type { Student } from "@/types/api"
import { StudentIdCardPreview } from "./student-id-card-preview"

vi.mock("@/hooks/use-api", () => ({
  useApiQuery: vi.fn(),
}))

let mockAuthUser: Record<string, unknown> | undefined = {
  role: "ZENOVA_PRINTING",
  roles: ["ZENOVA_PRINTING"],
  is_superuser: false,
}
vi.mock("@/services/auth-context", () => ({
  useOptionalAuth: () => (mockAuthUser ? { user: mockAuthUser } : undefined),
}))

const student: Student = {
  id: "student-uuid-1",
  student_id: "STU-2026-001",
  first_name: "Abebe",
  middle_name: "Kebede",
  last_name: "Demo",
  gender: "male",
  status: "active",
  grade_name: "Grade 8",
  section_name: "B",
  admission_date: "2026-09-01",
  photo_url: "/uploads/abebe.jpg",
  emergency_contact: "+251911000000",
  academic_year_id: "year-2026",
}

describe("StudentIdCardPreview", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthUser = { role: "ZENOVA_PRINTING", roles: ["ZENOVA_PRINTING"], is_superuser: false }
    vi.mocked(useApiQuery).mockImplementation((queryKey) => ({
      data: queryKey[0] === "academic-years"
        ? [{ id: "year-2026", name: "2026/27" }]
        : {
            name: "Demo School",
            logo_url: "/uploads/school.png",
            address: "Addis Ababa",
            phone: "+251911111111",
            website: "school.example",
          },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useApiQuery>))
  })

  it("previews the selected student's real details and available school branding", async () => {
    render(<StudentIdCardPreview student={student} qrUuid="qr-student-1" editHref="/registrar/students/student-uuid-1/edit" />)
    fireEvent.click(screen.getByRole("button", { name: /preview id card/i }))

    expect(await screen.findByRole("dialog")).toBeInTheDocument()
    expect(screen.getByText("Abebe Kebede Demo")).toBeInTheDocument()
    expect(screen.getByText("STU-2026-001")).toBeInTheDocument()
    expect(screen.getByText("Grade 8")).toBeInTheDocument()
    expect(screen.getByText("Section B")).toBeInTheDocument()
    expect(screen.getByText("2026/27")).toBeInTheDocument()
    expect(screen.getByText("Valid while enrolled")).toBeInTheDocument()
    expect(screen.getAllByText("Demo School")).toHaveLength(2)
    expect(screen.getByAltText("Abebe Kebede Demo student photo")).toHaveAttribute("src", "/uploads/abebe.jpg")
    expect(screen.getByLabelText("Student QR code").querySelector("svg")).not.toBeNull()
    expect(screen.getByRole("link", { name: "Edit student details" })).toHaveAttribute(
      "href",
      "/registrar/students/student-uuid-1/edit",
    )
  })

  it("does not invent a photo or QR code when those records are unavailable", async () => {
    render(<StudentIdCardPreview student={{ ...student, photo_url: undefined }} />)
    fireEvent.click(screen.getByRole("button", { name: /preview id card/i }))

    expect(await screen.findByText("Photo not available")).toBeInTheDocument()
    expect(screen.getByText("No QR code is assigned to this student.")).toBeInTheDocument()
  })

  it("prints both sides at card size and restores the page after printing", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {})
    render(<StudentIdCardPreview student={student} qrUuid="qr-student-1" />)
    fireEvent.click(screen.getByRole("button", { name: /preview id card/i }))
    await screen.findByRole("dialog")
    fireEvent.click(screen.getByRole("button", { name: /print \/ save as pdf/i }))

    expect(print).toHaveBeenCalledOnce()
    expect(document.body).toHaveClass("student-id-card-printing")
    window.dispatchEvent(new Event("afterprint"))
    await waitFor(() => expect(document.body).not.toHaveClass("student-id-card-printing"))
    print.mockRestore()
  })

  it("hides the card preview from school users (registrar/admin)", () => {
    mockAuthUser = { role: "REGISTRAR", roles: ["REGISTRAR"], is_superuser: false }
    const { container } = render(<StudentIdCardPreview student={student} qrUuid="qr-student-1" />)
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole("button", { name: /preview id card/i })).toBeNull()
  })
})
