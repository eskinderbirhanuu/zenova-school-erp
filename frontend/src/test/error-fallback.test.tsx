import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { ErrorFallback, ERROR_FALLBACK_COPY } from "@/components/ui/error-fallback"
import GlobalError from "@/app/global-error"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("ErrorFallback (segment error state)", () => {
  it("shows the title, body and a retry button that calls reset", () => {
    const reset = vi.fn()
    render(<ErrorFallback error={new Error("boom")} reset={reset} />)
    expect(screen.getByRole("heading", { name: ERROR_FALLBACK_COPY.en.title })).toBeTruthy()
    expect(screen.getByText(ERROR_FALLBACK_COPY.en.body)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: ERROR_FALLBACK_COPY.en.retry }))
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it("shows the error ID only when the error has a digest", () => {
    const { rerender } = render(<ErrorFallback error={new Error("x")} reset={() => {}} />)
    expect(screen.queryByText(/Error ID/)).toBeNull()
    rerender(<ErrorFallback error={Object.assign(new Error("x"), { digest: "ABC-123" })} reset={() => {}} />)
    expect(screen.getByText(/ABC-123/)).toBeTruthy()
  })

  it("renders a div, not a second main landmark, inside the layout's main", () => {
    const { container } = render(<ErrorFallback error={new Error("x")} reset={() => {}} />)
    expect(container.querySelector("main")).toBeNull()
    expect(container.firstElementChild?.tagName).toBe("DIV")
  })

  it("keeps the Amharic copy in the same object for the later language switch", () => {
    expect(ERROR_FALLBACK_COPY.am.title.length).toBeGreaterThan(0)
    expect(ERROR_FALLBACK_COPY.am.retry).toBe("እንደገና ሞክር")
  })
})

describe("GlobalError (last-resort page)", () => {
  it("logs the error, shows the retry button and calls reset", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const reset = vi.fn()
    const error = new Error("fatal")
    render(<GlobalError error={error} reset={reset} />)
    expect(errSpy).toHaveBeenCalledWith("Global error:", error)
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(reset).toHaveBeenCalledTimes(1)
  })
})
