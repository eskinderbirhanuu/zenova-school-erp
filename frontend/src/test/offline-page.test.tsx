import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { render, screen, act } from "@testing-library/react"
import OfflinePage from "@/app/offline/page"

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value })
}

describe("offline page", () => {
  beforeEach(() => setOnline(true))
  afterEach(() => setOnline(true))

  it("says it is offline and offers a retry", () => {
    setOnline(false)
    render(<OfflinePage />)
    expect(screen.getByRole("heading", { name: "You are offline" })).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain("Still offline")
  })

  it("keeps retry blocked while the browser reports offline", () => {
    setOnline(false)
    render(<OfflinePage />)
    const retry = screen.getByRole("link", { name: "Try again" })
    expect(retry.getAttribute("aria-disabled")).toBe("true")
    expect(retry.getAttribute("tabindex")).toBe("-1")
  })

  it("enables retry and says so when the connection returns", () => {
    setOnline(false)
    render(<OfflinePage />)
    setOnline(true)
    act(() => {
      window.dispatchEvent(new Event("online"))
    })
    const retry = screen.getByRole("link", { name: "Try again" })
    expect(retry.getAttribute("aria-disabled")).toBe("false")
    expect(retry.getAttribute("href")).toBe("/")
    expect(screen.getByRole("status").textContent).toBe("You are back online.")
  })

  it("does not show any saved-data count it cannot know", () => {
    setOnline(false)
    render(<OfflinePage />)
    expect(document.body.textContent).not.toMatch(/\bchanges?\b|\bpending\b|\bqueued\b/i)
  })

  it("does not follow the retry link while offline", () => {
    setOnline(false)
    render(<OfflinePage />)
    const event = new MouseEvent("click", { bubbles: true, cancelable: true })
    screen.getByRole("link", { name: "Try again" }).dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})
