import { describe, it, expect, beforeEach } from "vitest"
import { THEMES, availableThemes, readStoredTheme, STORAGE_KEY, DEFAULT_THEME } from "@/lib/themes"

describe("Glass theme feature flag", () => {
  beforeEach(() => localStorage.clear())

  it("hides the Glass (frosted) theme from the picker when the flag is off", () => {
    const ids = availableThemes(false).map((t) => t.id)
    expect(ids).not.toContain("frosted")
    expect(ids).toEqual(expect.arrayContaining(["auto", "light", "dark"]))
  })

  it("offers Glass when the flag is on", () => {
    expect(availableThemes(true).map((t) => t.id)).toContain("frosted")
    expect(availableThemes(true)).toHaveLength(THEMES.length)
  })

  it("falls back to the default when a stored Glass choice meets the flag off", () => {
    localStorage.setItem(STORAGE_KEY, "frosted")
    expect(readStoredTheme(false)).toBe(DEFAULT_THEME)
  })

  it("keeps a stored Glass choice when the flag is on", () => {
    localStorage.setItem(STORAGE_KEY, "frosted")
    expect(readStoredTheme(true)).toBe("frosted")
  })

  it("keeps non-glass stored choices regardless of the flag", () => {
    localStorage.setItem(STORAGE_KEY, "dark")
    expect(readStoredTheme(false)).toBe("dark")
  })
})
