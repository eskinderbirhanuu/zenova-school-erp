import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { MfaFlow } from "@/components/auth/mfa-flow"

const auth = vi.hoisted(() => ({
  mfaBootstrapSetup: vi.fn(),
  mfaBootstrapVerify: vi.fn(),
  mfaLogin: vi.fn(),
}))

vi.mock("@/services/auth-context", () => ({ useAuth: () => auth }))
vi.mock("qrcode.react", () => ({ QRCodeCanvas: () => <div>QR code</div> }))

describe("MfaFlow", () => {
  beforeEach(() => vi.resetAllMocks())

  it("shows setup failure and allows retry or returning to login", async () => {
    auth.mfaBootstrapSetup.mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce({ secret: "test-secret", qr_code_url: "test-qr" })
    const onBack = vi.fn()
    render(<MfaFlow mfaToken="pending" setupRequired onComplete={vi.fn()} onBack={onBack} />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not start MFA setup")
    fireEvent.click(screen.getByRole("button", { name: "Back to login" }))
    expect(onBack).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("test-secret")).toBeInTheDocument()
    expect(auth.mfaBootstrapSetup).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("shows a failed sign-in after setup without hiding the backup codes", async () => {
    auth.mfaBootstrapSetup.mockResolvedValue({ secret: "test-secret", qr_code_url: "test-qr" })
    auth.mfaBootstrapVerify.mockResolvedValue(["backup-code"])
    auth.mfaLogin.mockRejectedValue(new Error("Expired"))
    const onComplete = vi.fn()
    render(<MfaFlow mfaToken="pending" setupRequired onComplete={onComplete} onBack={vi.fn()} />)
    const input = await screen.findByPlaceholderText("000000")
    fireEvent.change(input, { target: { value: "123456" } })
    fireEvent.click(screen.getByRole("button", { name: "Verify" }))
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("MFA enabled, but sign-in failed")
    expect(screen.getByText("backup-code")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Back to login" })).toBeEnabled()
    expect(onComplete).not.toHaveBeenCalled()
  })

  it("completes an existing MFA login without bootstrap setup", async () => {
    auth.mfaLogin.mockResolvedValue(undefined)
    const onComplete = vi.fn()
    render(<MfaFlow mfaToken="pending" setupRequired={false} onComplete={onComplete} />)
    fireEvent.change(screen.getByPlaceholderText("000000"), { target: { value: "123456" } })
    fireEvent.click(screen.getByRole("button", { name: "Verify" }))
    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce())
    expect(auth.mfaBootstrapSetup).not.toHaveBeenCalled()
    expect(auth.mfaLogin).toHaveBeenCalledWith("pending", "123456")
  })
})
