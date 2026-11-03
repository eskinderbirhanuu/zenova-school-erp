import { describe, it, expect, vi, beforeEach } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { UpdateBanner } from "@/components/system/update-banner"
import { systemService } from "@/services/api"

// Only the network layer is mocked; the component and the query hook are real,
// so the rendering rules are asserted against actual behaviour.
vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>()
  return {
    ...actual,
    systemService: { updateStatus: vi.fn() },
  }
})

const mockedStatus = vi.mocked(systemService.updateStatus)

function renderBanner() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <UpdateBanner />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("UpdateBanner", () => {
  it("renders nothing when the server is up to date", async () => {
    mockedStatus.mockResolvedValue({
      data: { configured: true, current_version: "2.1.0", update_available: false },
      status: 200,
    } as never)

    const { container } = renderBanner()
    await vi.waitFor(() => expect(mockedStatus).toHaveBeenCalled())
    expect(container.textContent).toBe("")
  })

  it("renders nothing when no Control Center is configured", async () => {
    mockedStatus.mockResolvedValue({
      data: {
        configured: false,
        current_version: "2.1.0",
        update_available: false,
        message: "Control Center is not configured for this server",
      },
      status: 200,
    } as never)

    const { container } = renderBanner()
    await vi.waitFor(() => expect(mockedStatus).toHaveBeenCalled())
    expect(container.textContent).toBe("")
  })

  it("announces an available update with the running version", async () => {
    mockedStatus.mockResolvedValue({
      data: {
        configured: true,
        current_version: "2.1.0",
        latest_version: "2.2.0",
        update_available: true,
        changelog: "Fix fee collection rounding",
        file_size: 5 * 1024 * 1024,
      },
      status: 200,
    } as never)

    renderBanner()
    expect(await screen.findByText(/2\.2\.0 is available/)).toBeTruthy()
    expect(screen.getByText(/Fix fee collection rounding/)).toBeTruthy()
    expect(screen.getByText(/5\.0 MB/)).toBeTruthy()
    // The copy must state that installation is deliberate, not automatic.
    expect(screen.getByText(/installed by your IT operator/i)).toBeTruthy()
  })

  it("marks a mandatory update as required", async () => {
    mockedStatus.mockResolvedValue({
      data: {
        configured: true,
        current_version: "2.1.0",
        latest_version: "3.0.0",
        update_available: true,
        is_mandatory: true,
      },
      status: 200,
    } as never)

    renderBanner()
    expect(await screen.findByText(/required/)).toBeTruthy()
  })

  it("reports an unreachable Control Center without claiming an update", async () => {
    mockedStatus.mockResolvedValue({
      data: {
        configured: true,
        current_version: "2.1.0",
        update_available: false,
        message: "Control Center unreachable (ConnectError)",
      },
      status: 200,
    } as never)

    renderBanner()
    expect(await screen.findByText(/Could not check for updates/)).toBeTruthy()
    expect(screen.queryByText(/is available/)).toBeNull()
  })

  it("stays silent when the request fails outright", async () => {
    mockedStatus.mockRejectedValue(new Error("502"))
    const { container } = renderBanner()
    await vi.waitFor(() => expect(mockedStatus).toHaveBeenCalled())
    expect(container.textContent).toBe("")
  })
})
