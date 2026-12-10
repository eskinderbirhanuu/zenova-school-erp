/**
 * Theme system QA (Stage 7 of the ERP UI/UX arc):
 *  - use-theme unit tests: OS fallback, legacy migration, per-browser
 *    persistence, per-user namespacing, browser-global migration on first load.
 *  - AppearanceSettings interaction: 8 theme + 5 surface radios, click applies
 *    classes + persists.
 *  - ThemePicker: trigger aria-label reflects the current theme.
 *  - Form-input-preserved-during-theme-switch: switching themes only toggles
 *    classes on <html> — controlled input state must survive.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, renderHook, act } from "@testing-library/react"
import { useState } from "react"
import { AppearanceSettings } from "@/components/settings/appearance-settings"
import { ThemePicker } from "@/components/layout/theme-picker"
import { useTheme } from "@/hooks/use-theme"
import { useOptionalAuth } from "@/services/auth-context"

vi.mock("@/services/auth-context", () => ({
  useOptionalAuth: vi.fn(() => undefined),
}))

const mockedUseOptionalAuth = vi.mocked(useOptionalAuth)

const mockMatchMedia = (dark: boolean) => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("dark") ? dark : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

function cleanRootClasses() {
  const root = document.documentElement
  root.className = ""
}

const THEME_IDS = ["day", "night", "sky", "ocean", "mint", "forest", "glass", "aurora"]
const SURFACE_IDS = ["flat", "glass", "clay", "neumorph", "skeuo"]

describe("useTheme (Stage 7 unit tests)", () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    cleanRootClasses()
    mockedUseOptionalAuth.mockReturnValue(undefined)
  })

  afterEach(() => {
    cleanRootClasses()
    vi.restoreAllMocks()
  })

  it("defaults to Day when nothing is stored and OS prefers light", () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe("day")
    expect(document.documentElement.classList.contains("theme-day")).toBe(true)
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })

  it("falls back to the OS dark preference (night) when nothing is stored", () => {
    mockMatchMedia(true)
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe("night")
    expect(document.documentElement.classList.contains("theme-night")).toBe(true)
    expect(document.documentElement.classList.contains("dark")).toBe(true)
  })

  it("persists a chosen theme per browser when signed out", () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme("mint"))
    expect(result.current.theme).toBe("mint")
    expect(localStorage.getItem("erp_theme")).toBe("mint")
    expect(document.documentElement.classList.contains("theme-mint")).toBe(true)
  })

  it("stores a chosen surface and applies its class when signed out", () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setSurface("clay"))
    expect(result.current.surface).toBe("clay")
    expect(localStorage.getItem("erp_surface")).toBe("clay")
    expect(document.documentElement.classList.contains("surface-clay")).toBe(true)
  })

  it("rejects invalid theme/surface ids", () => {
    const { result } = renderHook(() => useTheme())
    act(() => (result.current.setTheme as (id: string) => void)("bogus"))
    act(() => (result.current.setSurface as (id: string) => void)("bogus"))
    expect(localStorage.getItem("erp_theme")).toBeNull()
    expect(localStorage.getItem("erp_surface")).toBeNull()
    expect(result.current.theme).toBe("day")
    expect(result.current.surface).toBe("flat")
  })

  it("normalizes legacy light/dark values", () => {
    localStorage.setItem("erp_theme", "light")
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe("day")
  })

  it("namespaces persistence per user when signed in (erp_theme:<user_id>)", () => {
    mockedUseOptionalAuth.mockReturnValue({ user: { id: "u1" } } as never)
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme("ocean"))
    expect(localStorage.getItem("erp_theme:u1")).toBe("ocean")
    // The browser-global key must NOT be written for a signed-in choice
    expect(localStorage.getItem("erp_theme")).toBeNull()
    expect(document.documentElement.classList.contains("theme-ocean")).toBe(true)
    expect(document.documentElement.classList.contains("dark")).toBe(true)
  })

  it("migrates an existing browser-global choice into the user's namespace on first load", () => {
    localStorage.setItem("erp_theme", "sky")
    mockedUseOptionalAuth.mockReturnValue({ user: { id: "u1" } } as never)
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe("sky")
    expect(localStorage.getItem("erp_theme:u1")).toBe("sky")
  })

  it("keeps users' themes separate on a shared machine", () => {
    mockedUseOptionalAuth.mockReturnValue({ user: { id: "u1" } } as never)
    const first = renderHook(() => useTheme())
    act(() => first.result.current.setTheme("forest"))
    first.unmount()

    // A different account on the same machine gets its own namespace
    mockedUseOptionalAuth.mockReturnValue({ user: { id: "u2" } } as never)
    const second = renderHook(() => useTheme())
    expect(second.result.current.theme).toBe("day") // u2 never chose → OS default
    expect(localStorage.getItem("erp_theme:u1")).toBe("forest") // u1's choice intact
  })
})

describe("AppearanceSettings (Stage 7 interaction)", () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    cleanRootClasses()
    mockedUseOptionalAuth.mockReturnValue(undefined)
  })

  afterEach(() => {
    cleanRootClasses()
  })

  it("renders 8 color-theme radios and 5 surface radios", () => {
    render(<AppearanceSettings />)
    expect(document.querySelectorAll('[role="radiogroup"][aria-label="Color theme"] [role="radio"]')).toHaveLength(8)
    expect(document.querySelectorAll('[role="radiogroup"][aria-label="Surface style"] [role="radio"]')).toHaveLength(5)
  })

  it("clicking a theme card applies its class and persists the choice", () => {
    render(<AppearanceSettings />)
    const mint = screen.getByRole("radio", { name: /Mint/ })
    expect(mint.getAttribute("aria-checked")).toBe("false")
    fireEvent.click(mint)
    expect(mint.getAttribute("aria-checked")).toBe("true")
    expect(document.documentElement.classList.contains("theme-mint")).toBe(true)
    expect(localStorage.getItem("erp_theme")).toBe("mint")
  })

  it("clicking a surface card applies its class and persists the choice", () => {
    render(<AppearanceSettings />)
    const clay = screen.getByRole("radio", { name: /Clay/ })
    fireEvent.click(clay)
    expect(clay.getAttribute("aria-checked")).toBe("true")
    expect(document.documentElement.classList.contains("surface-clay")).toBe(true)
    expect(localStorage.getItem("erp_surface")).toBe("clay")
  })

  it("switching theme + surface composes (both classes coexist)", () => {
    render(<AppearanceSettings />)
    fireEvent.click(screen.getByRole("radio", { name: /Ocean/ }))
    fireEvent.click(screen.getByRole("radio", { name: /Neumorph/ }))
    const root = document.documentElement
    expect(root.classList.contains("theme-ocean")).toBe(true)
    expect(root.classList.contains("surface-neumorph")).toBe(true)
    expect(root.classList.contains("dark")).toBe(true)
  })
})

describe("ThemePicker (Stage 7)", () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    cleanRootClasses()
    mockedUseOptionalAuth.mockReturnValue(undefined)
  })

  afterEach(() => {
    cleanRootClasses()
  })

  it("trigger aria-label reflects the current theme", () => {
    render(<ThemePicker />)
    expect(screen.getByRole("button", { name: "Theme: Day. Change theme" })).toBeInTheDocument()
  })

  it("aria-label updates after the theme changes", () => {
    localStorage.setItem("erp_theme", "forest")
    render(<ThemePicker />)
    expect(screen.getByRole("button", { name: "Theme: Forest. Change theme" })).toBeInTheDocument()
  })
})

describe("Form inputs survive theme switches (Stage 7)", () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    cleanRootClasses()
    mockedUseOptionalAuth.mockReturnValue(undefined)
  })

  afterEach(() => {
    cleanRootClasses()
  })

  it("controlled input value survives a theme + surface switch (no remount)", () => {
    function Probe() {
      const { setTheme, setSurface } = useTheme()
      const [value, setValue] = useState("")
      return (
        <div>
          <input aria-label="probe" value={value} onChange={(e) => setValue(e.target.value)} />
          <button type="button" aria-label="switch" onClick={() => { setTheme("forest"); setSurface("glass") }}>
            Switch
          </button>
        </div>
      )
    }
    render(<Probe />)
    const input = screen.getByLabelText("probe") as HTMLInputElement
    fireEvent.change(input, { target: { value: "half-typed note" } })
    expect(input.value).toBe("half-typed note")

    fireEvent.click(screen.getByLabelText("switch"))
    // Same DOM node, value intact, theme applied
    expect(screen.getByLabelText("probe")).toBe(input)
    expect(input.value).toBe("half-typed note")
    expect(document.documentElement.classList.contains("theme-forest")).toBe(true)
    expect(document.documentElement.classList.contains("surface-glass")).toBe(true)
  })
})
