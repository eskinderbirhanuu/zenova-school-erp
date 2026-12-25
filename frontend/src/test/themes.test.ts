import { describe, it, expect, beforeEach, vi } from "vitest"
import {
  THEMES, DEFAULT_THEME, isThemeId, readStoredTheme, writeStoredTheme,
  isDarkTheme, applyTheme,
} from "@/lib/themes"

describe("theme engine", () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute("data-theme")
    document.documentElement.classList.remove("dark")
  })

  it("has auto as the default theme", () => {
    expect(DEFAULT_THEME).toBe("auto")
    expect(readStoredTheme()).toBe("auto")
  })

  it("exposes at least the core themes", () => {
    const ids = THEMES.map(t => t.id)
    for (const id of ["auto", "light", "dark", "high-contrast", "frosted", "paper", "graphite", "carbon", "slate"]) {
      expect(ids).toContain(id)
    }
  })

  it("rejects unknown theme ids", () => {
    expect(isThemeId("rainbow")).toBe(false)
    expect(isThemeId(null)).toBe(false)
    expect(isThemeId("dark")).toBe(true)
  })

  it("persists and reads back a valid choice", () => {
    writeStoredTheme("carbon")
    expect(readStoredTheme()).toBe("carbon")
  })

  it("falls back to the default when storage holds garbage", () => {
    localStorage.setItem("zenova-theme", "hacker-theme")
    expect(readStoredTheme()).toBe("auto")
  })

  it("marks graphite and carbon as dark surfaces", () => {
    expect(isDarkTheme("graphite")).toBe(true)
    expect(isDarkTheme("carbon")).toBe(true)
    expect(isDarkTheme("dark")).toBe(true)
    expect(isDarkTheme("paper")).toBe(false)
    expect(isDarkTheme("frosted")).toBe(false)
    expect(isDarkTheme("auto")).toBe(false)
  })

  it("applyTheme sets data-theme and keeps .dark in sync", () => {
    applyTheme("paper")
    expect(document.documentElement.getAttribute("data-theme")).toBe("paper")
    expect(document.documentElement.classList.contains("dark")).toBe(false)

    applyTheme("carbon")
    expect(document.documentElement.getAttribute("data-theme")).toBe("carbon")
    expect(document.documentElement.classList.contains("dark")).toBe(true)

    applyTheme("light")
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })

  it("auto resolves with the device preference", () => {
    const mm = vi.fn()
    ;(window as any).matchMedia = mm
    mm.mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    applyTheme("auto")
    expect(document.documentElement.getAttribute("data-theme")).toBe("auto")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    mm.mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    applyTheme("auto")
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })
})
