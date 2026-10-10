import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, act } from "@testing-library/react"
import { usePlatformHealth } from "@/hooks/queries"
import { platformService } from "@/services/api"

// Real hook + real QueryClient — only the network layer is mocked, so the
// polling configuration is asserted against actual TanStack Query behavior.
vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>()
  return {
    ...actual,
    platformService: {
      ...actual.platformService,
      platformHealth: vi.fn(() => Promise.resolve({ data: { status: "ok" } })),
    },
  }
})

const mockedHealth = vi.mocked(platformService.platformHealth)

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("usePlatformHealth auto-refresh", () => {
  it("is configured to poll every 30s by default", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderHook(() => usePlatformHealth(), { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> })
    const query = queryClient.getQueryCache().find({ queryKey: ["platform", "health"] })
    // find() returns the internal Query whose options type does not expose
    // refetchInterval in this TanStack version — read it as a plain record.
    expect((query?.options as unknown as { refetchInterval?: number }).refetchInterval).toBe(30 * 1000)
  })

  it("accepts a custom interval override", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderHook(() => usePlatformHealth(10 * 1000), { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> })
    const query = queryClient.getQueryCache().find({ queryKey: ["platform", "health"] })
    expect((query?.options as unknown as { refetchInterval?: number }).refetchInterval).toBe(10 * 1000)
  })

  it("refetches without a page reload after the interval elapses", async () => {
    vi.useFakeTimers()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderHook(() => usePlatformHealth(), { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> })

    // Initial fetch
    expect(mockedHealth).toHaveBeenCalledTimes(1)

    // Before the interval: no extra fetch
    await act(async () => { await vi.advanceTimersByTimeAsync(20 * 1000) })
    expect(mockedHealth).toHaveBeenCalledTimes(1)

    // After the interval: automatic refetch — no page reload involved
    await act(async () => { await vi.advanceTimersByTimeAsync(15 * 1000) })
    expect(mockedHealth).toHaveBeenCalledTimes(2)
  })
})
