import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, act } from "@testing-library/react"

vi.mock("next/navigation", () => ({
  usePathname: () => "/parent/dashboard",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
vi.mock("@/services/auth-context", () => ({
  useAuth: () => ({ user: { full_name: "Test Parent", role: "PARENT" }, logout: vi.fn() }),
}))
vi.mock("@/components/layout/notification-bell", () => ({ NotificationBell: () => null }))
vi.mock("@/components/layout/theme-toggle", () => ({ ThemeToggle: () => null }))

import { RoleLayout } from "@/components/layout/role-layout"
import { writeStoredLang, LANG_KEY } from "@/lib/i18n"

const NAV = [{ section: "Home", items: [{ href: "/parent/dashboard", label: "Dashboard", icon: () => null as any }] }]

afterEach(() => {
  localStorage.clear()
})

describe("RoleLayout shell", () => {
  it("renders page content and English chrome labels by default", () => {
    render(
      <RoleLayout role="PARENT" navItems={NAV as any}>
        <p>Page body</p>
      </RoleLayout>,
    )
    expect(screen.getByText("Page body")).toBeTruthy()
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeTruthy()
    expect(screen.getAllByRole("button", { name: "Sign Out" }).length).toBeGreaterThan(0)
  })

  it("switches the chrome labels to Amharic when the stored language changes", () => {
    render(
      <RoleLayout role="PARENT" navItems={NAV as any}>
        <p>Page body</p>
      </RoleLayout>,
    )
    act(() => writeStoredLang("am"))
    expect(localStorage.getItem(LANG_KEY)).toBe("am")
    expect(screen.getByRole("navigation", { name: "ዋና ምናሌ" })).toBeTruthy()
    expect(screen.getAllByRole("button", { name: "ውጣ" }).length).toBeGreaterThan(0)
    expect(screen.getByText("Page body")).toBeTruthy()
  })
})
