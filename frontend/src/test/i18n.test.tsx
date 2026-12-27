import { describe, it, expect, afterEach, vi } from "vitest"
import { render, screen, fireEvent, act } from "@testing-library/react"
import { readStoredLang, writeStoredLang, isLang, pick, LANG_KEY, DEFAULT_LANG } from "@/lib/i18n"
import { LanguageSwitch } from "@/components/layout/language-switch"
import NotFound from "@/app/not-found"
import { ErrorFallback } from "@/components/ui/error-fallback"

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe("language store", () => {
  it("defaults to English when nothing is stored", () => {
    expect(DEFAULT_LANG).toBe("en")
    expect(readStoredLang()).toBe("en")
  })

  it("ignores an unknown stored value", () => {
    localStorage.setItem(LANG_KEY, "fr")
    expect(readStoredLang()).toBe("en")
    expect(isLang("fr")).toBe(false)
    expect(isLang("am")).toBe(true)
  })

  it("stores and reads back the chosen language", () => {
    writeStoredLang("am")
    expect(localStorage.getItem(LANG_KEY)).toBe("am")
    expect(readStoredLang()).toBe("am")
  })

  it("pick() returns the copy for the given language", () => {
    const copy = { en: { t: "Hello" }, am: { t: "ሰላም" } }
    expect(pick(copy, "en").t).toBe("Hello")
    expect(pick(copy, "am").t).toBe("ሰላም")
  })
})

describe("LanguageSwitch", () => {
  it("marks the current language and switches on click", () => {
    render(<LanguageSwitch />)
    const en = screen.getByRole("button", { name: "English" })
    const am = screen.getByRole("button", { name: "Amharic" })
    expect(en.getAttribute("aria-pressed")).toBe("true")
    expect(am.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(am)
    expect(am.getAttribute("aria-pressed")).toBe("true")
    expect(en.getAttribute("aria-pressed")).toBe("false")
    expect(localStorage.getItem(LANG_KEY)).toBe("am")
  })
})

describe("pages follow the language choice", () => {
  it("404 page switches to Amharic when the stored language changes", () => {
    render(<NotFound />)
    expect(screen.getByRole("heading", { name: "We could not find that page" })).toBeTruthy()
    act(() => writeStoredLang("am"))
    expect(screen.getByRole("heading", { name: "ያ ገጽ አልተገኘም" })).toBeTruthy()
    expect(screen.getByRole("main").getAttribute("lang")).toBe("am")
  })

  it("segment error state renders in Amharic when stored as am", () => {
    localStorage.setItem(LANG_KEY, "am")
    render(<ErrorFallback error={new Error("x")} reset={() => {}} />)
    expect(screen.getByRole("heading", { name: "የሆነ ችግር ተፈጥሯል" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "እንደገና ሞክር" })).toBeTruthy()
  })
})
