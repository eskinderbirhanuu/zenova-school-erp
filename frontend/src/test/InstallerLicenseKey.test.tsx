import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

// The licence keys issued by the licence server are mixed case
// (ZNV-M-<base58>-<CRC32>). The installer key inputs used to upper-case every
// keystroke, so a real key could never verify from the UI ("License key not
// found"). The fields must keep the key exactly as typed; only the school code
// is upper-cased.
const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  initMain: vi.fn(),
  initBranch: vi.fn(),
  initSuperAdmin: vi.fn(),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

vi.mock("@/services/api", () => ({
  setupService: {
    installerVerifyLicense: mocks.verify,
    installerInitMain: mocks.initMain,
    installerInitBranch: mocks.initBranch,
    installerInitSuperAdmin: mocks.initSuperAdmin,
  },
}))

import MainSchoolInstallerPage from "@/app/(installer)/installer/main/page"
import BranchInstallerPage from "@/app/(installer)/installer/branch/page"
import SuperAdminInstallerPage from "@/app/(installer)/installer/super-admin/page"

const MIXED_KEY = "ZNV-M-abcDEF1234567890abcDEF1234567890abcDEF12-1A2B3C4D"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("installer licence key inputs", () => {
  it("main school: keeps the mixed-case key and sends it unchanged", async () => {
    mocks.verify.mockResolvedValue({
      data: {
        valid: true,
        school_name: "High School 1",
        school_code: "HS1-001",
        license_type: "main",
        max_users: 50,
      },
    })
    render(<MainSchoolInstallerPage />)

    fireEvent.change(screen.getByPlaceholderText("SCH-0001"), { target: { value: "hs1-001" } })
    const keyInput = screen.getByPlaceholderText("ZNV-ABC-123-XYZ") as HTMLInputElement
    fireEvent.change(keyInput, { target: { value: MIXED_KEY } })

    expect(keyInput.value).toBe(MIXED_KEY)
    expect((screen.getByPlaceholderText("SCH-0001") as HTMLInputElement).value).toBe("HS1-001")

    fireEvent.click(screen.getByRole("button", { name: /verify license/i }))

    await waitFor(() => expect(mocks.verify).toHaveBeenCalledTimes(1))
    expect(mocks.verify).toHaveBeenCalledWith({ license_key: MIXED_KEY, school_id: "HS1-001" })
    // A valid key moves the wizard to the admin details step.
    await screen.findByRole("heading", { name: /activate main school server/i })
  })

  it("super admin: keeps the mixed-case key", () => {
    render(<SuperAdminInstallerPage />)
    const keyInput = screen.getByPlaceholderText("SAL-XXXX-XXXX-XXXX") as HTMLInputElement
    fireEvent.change(keyInput, { target: { value: "SAL-aaaa-BBBB-cccc" } })
    expect(keyInput.value).toBe("SAL-aaaa-BBBB-cccc")
  })

  it("branch: keeps the mixed-case key", () => {
    const { container } = render(<BranchInstallerPage />)
    const inputs = Array.from(container.querySelectorAll("input")) as HTMLInputElement[]
    // The branch licence field is the only empty text input after the two ids.
    const target = inputs.find(
      (el) => el.placeholder !== "SCH-0001" && el.placeholder !== "BR-001" && el.type === "text",
    )!
    fireEvent.change(target, { target: { value: "ZNV-B-MixedCase-00000000" } })
    expect(target.value).toBe("ZNV-B-MixedCase-00000000")
  })
})
