import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"

import { PaymentResult } from "@/components/payments/payment-result"
import { usePaymentSession } from "@/hooks/queries"
import { retryUnlessClientError } from "@/hooks/use-api"

// The page's job is to render the *session's* outcome, so the data hook and
// the router/link surface are the only things stubbed.
vi.mock("@/hooks/queries", () => ({
  usePaymentSession: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("session=SESS-1"),
}))

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const mockedSession = vi.mocked(usePaymentSession)

function setSession(over: Record<string, unknown> = {}) {
  mockedSession.mockReturnValue({
    data: {
      session_id: "SESS-1",
      status: "pending",
      amount: 150,
      currency: "ETB",
      student_name: "Alice Smith",
      invoice_number: "INV-1",
      receipt_id: null,
      receipt_number: null,
      error_message: null,
      created_at: "2026-07-15T11:00:00Z",
      ...over,
    },
    isPending: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
  } as unknown as ReturnType<typeof usePaymentSession>)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("PaymentResult", () => {
  it("shows the recorded failure on the success page instead of claiming success", () => {
    setSession({ status: "failed", error_message: "Insufficient funds" })
    render(<PaymentResult expect="success" />)
    expect(screen.getByRole("heading", { name: /payment failed/i })).toBeInTheDocument()
    expect(screen.queryByText(/payment successful/i)).not.toBeInTheDocument()
    expect(screen.getByText("Insufficient funds")).toBeInTheDocument()
  })

  it("shows success on the failure page when the session actually completed", () => {
    setSession({ status: "completed", receipt_id: "rcpt-1", receipt_number: "RCP-0001" })
    render(<PaymentResult expect="failed" />)
    expect(screen.getByRole("heading", { name: /payment successful/i })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: /payment failed/i })).not.toBeInTheDocument()
  })

  it("explains an unexpected redirect when the URL disagrees with the result", () => {
    setSession({ status: "failed" })
    render(<PaymentResult expect="success" />)
    expect(screen.getByText(/you were sent to the success page/i)).toBeInTheDocument()
  })

  it("treats a still-pending session as confirming, not as success", () => {
    setSession({ status: "pending" })
    render(<PaymentResult expect="success" />)
    expect(screen.getByRole("heading", { name: /confirming your payment/i })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /check again/i })).toBeInTheDocument()
  })

  it("announces status changes to assistive tech", () => {
    setSession({ status: "pending" })
    const { container } = render(<PaymentResult expect="success" />)
    const live = container.querySelector('[role="status"][aria-live="polite"]')
    expect(live).not.toBeNull()
    expect(live?.textContent).toMatch(/confirming your payment/i)
  })

  it("renders without crashing when amount is a Decimal string or missing", () => {
    setSession({ amount: "1500.5", status: "completed" })
    render(<PaymentResult expect="success" />)
    expect(screen.getByText(/1,500\.50/)).toBeInTheDocument()

    setSession({ amount: null, status: "completed" })
    render(<PaymentResult expect="success" />)
    expect(screen.getAllByRole("heading", { name: /payment successful/i }).length).toBeGreaterThan(0)
  })

  it("reports a missing session as not found rather than a system error", () => {
    mockedSession.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { response: { status: 404 } },
      refetch: vi.fn(),
      isFetching: false,
    } as unknown as ReturnType<typeof usePaymentSession>)
    render(<PaymentResult expect="success" />)
    expect(screen.getByText(/couldn't find that payment/i)).toBeInTheDocument()
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument()
  })

  it("shows skeletons (not a bare spinner) while the session loads", () => {
    mockedSession.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
      isFetching: true,
    } as unknown as ReturnType<typeof usePaymentSession>)
    const { container } = render(<PaymentResult expect="success" />)
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThan(0)
  })

  it("keeps showing loading between retry attempts instead of blaming the server", () => {
    // Between retries TanStack Query is pending but not fetching — the page
    // must not flash "the server didn't answer" at the user.
    mockedSession.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      error: { response: { status: 500 } },
      refetch: vi.fn(),
      isFetching: false,
    } as unknown as ReturnType<typeof usePaymentSession>)
    const { container } = render(<PaymentResult expect="success" />)
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThan(0)
    expect(screen.queryByText(/couldn't check your payment/i)).not.toBeInTheDocument()
  })

  it("surfaces real server failures with a retry action", () => {
    mockedSession.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { response: { status: 503 } },
      refetch: vi.fn(),
      isFetching: false,
    } as unknown as ReturnType<typeof usePaymentSession>)
    const { container } = render(<PaymentResult expect="success" />)
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    expect(screen.getByText(/couldn't check your payment/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument()
  })
})

describe("retryUnlessClientError", () => {
  it("does not retry 4xx responses", () => {
    for (const status of [400, 403, 404, 422]) {
      expect(retryUnlessClientError(0, { response: { status } })).toBe(false)
    }
  })

  it("retries transport and 5xx failures twice", () => {
    expect(retryUnlessClientError(0, { response: { status: 500 } })).toBe(true)
    expect(retryUnlessClientError(1, new Error("network"))).toBe(true)
    expect(retryUnlessClientError(2, new Error("network"))).toBe(false)
  })
})
