import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

const loginMock = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/services/auth-context", () => ({
  useAuth: () => ({ login: loginMock, passkeyLogin: vi.fn() }),
}))
vi.mock("@/components/layout/theme-toggle", () => ({ ThemeToggle: () => null }))
vi.mock("@/components/auth/mfa-flow", () => ({ MfaFlow: () => null }))

import LoginPage from "@/app/(public)/login/page"
import { LANG_KEY } from "@/lib/i18n"

beforeEach(() => {
  loginMock.mockReset()
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: false, json: async () => null })))
})

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe("login page", () => {
  it("keeps the fields and the single submit button the end-to-end tests use", () => {
    const { container } = render(<LoginPage />)
    expect(container.querySelector('input[name="email"]')).toBeTruthy()
    expect(container.querySelector('input[name="password"]')).toBeTruthy()
    expect(container.querySelectorAll('button[type="submit"]').length).toBe(1)
  })

  it("shows English by default and Amharic after switching", () => {
    render(<LoginPage />)
    expect(screen.getByRole("button", { name: "Sign In" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Amharic" }))
    expect(screen.getByRole("button", { name: "ይግቡ" })).toBeTruthy()
    expect(localStorage.getItem(LANG_KEY)).toBe("am")
  })

  it("shows the server's message in an alert when sign-in fails", async () => {
    loginMock.mockRejectedValue({ response: { data: { detail: "Account is locked." } } })
    const { container } = render(<LoginPage />)
    fireEvent.change(container.querySelector('input[name="email"]') as HTMLInputElement, { target: { value: "a@b.co" } })
    fireEvent.change(container.querySelector('input[name="password"]') as HTMLInputElement, { target: { value: "pw" } })
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }))
    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toContain("Account is locked.")
    await waitFor(() => expect(loginMock).toHaveBeenCalledWith("a@b.co", "pw", undefined))
  })
})
