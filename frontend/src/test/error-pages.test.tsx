import { describe, it, expect } from "vitest"
import Link from "next/link"
import { render, screen, within } from "@testing-library/react"
import NotFound from "@/app/not-found"
import { ErrorPage } from "@/components/ui/error-page"

describe("ErrorPage", () => {
  it("renders the title, body and actions in a main landmark", () => {
    render(
      <ErrorPage title="Nothing here" body="Try another link.">
        <Link href="/">Home</Link>
      </ErrorPage>,
    )
    const main = screen.getByRole("main")
    expect(within(main).getByRole("heading", { name: "Nothing here" })).toBeTruthy()
    expect(within(main).getByText("Try another link.")).toBeTruthy()
    expect(within(main).getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/")
  })

  it("hides the decorative code from screen readers", () => {
    const { container } = render(<ErrorPage code="404" title="x" body="y" />)
    const code = container.querySelector('[aria-hidden="true"]')
    expect(code?.textContent).toBe("404")
  })

  it("shows a status line only when one is given", () => {
    const { rerender } = render(<ErrorPage title="x" body="y" />)
    expect(screen.queryByRole("status")).toBeNull()
    rerender(<ErrorPage title="x" body="y" status="Still offline." />)
    expect(screen.getByRole("status").textContent).toBe("Still offline.")
  })
})

describe("404 page", () => {
  it("says the data is fine and links back to home", () => {
    render(<NotFound />)
    expect(screen.getByRole("heading", { name: "We could not find that page" })).toBeTruthy()
    expect(screen.getByText(/Nothing is wrong with your data/)).toBeTruthy()
    expect(screen.getByRole("link", { name: /Go to home/ }).getAttribute("href")).toBe("/")
  })

  it("does not send signed-in users to the login page", () => {
    const { container } = render(<NotFound />)
    expect(container.querySelector('a[href="/login"]')).toBeNull()
  })
})
