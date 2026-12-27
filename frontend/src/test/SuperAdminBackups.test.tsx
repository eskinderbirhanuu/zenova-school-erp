import { describe, it, expect, vi, beforeEach } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import api from "@/services/api"
import SuperAdminBackups from "@/app/(super-admin)/super-admin/backups/page"

// Only the network layer and the toast are mocked; the page, the query hooks
// and the real ConfirmDialog render, so the confirmation behaviour is asserted
// against actual UI behaviour rather than a stubbed dialog.
vi.mock("@/services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api")>()
  return {
    ...actual,
    default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), put: vi.fn(), patch: vi.fn() },
  }
})

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}))

const BACKUP = {
  filename: "zenova-2026-10-27.sql.gz",
  size_display: "1.2 MB",
  created_at: "2026-10-27T08:00:00Z",
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <SuperAdminBackups />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(api.get).mockResolvedValue({ data: { backups: [BACKUP] }, status: 200 } as never)
  vi.mocked(api.delete).mockResolvedValue({ data: { message: "deleted" }, status: 200 } as never)
})

describe("SuperAdminBackups deletion (ZEN-012)", () => {
  it("asks for confirmation naming the file instead of deleting on one click", async () => {
    const user = userEvent.setup()
    renderPage()

    const deleteButton = await screen.findByRole("button", { name: `Delete ${BACKUP.filename}` }, { timeout: 5000 })
    await user.click(deleteButton)

    const dialog = await screen.findByRole("dialog", undefined, { timeout: 5000 })
    expect(dialog.textContent).toContain(BACKUP.filename)
    expect(dialog.textContent).toMatch(/permanently deletes/i)
    // Opening the dialog alone must not touch the server.
    expect(api.delete).not.toHaveBeenCalled()
  })

  it("cancelling issues no DELETE", async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole("button", { name: `Delete ${BACKUP.filename}` }, { timeout: 5000 }))
    await screen.findByRole("dialog", undefined, { timeout: 5000 })
    await user.click(screen.getByRole("button", { name: "Cancel" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 5000 })
    expect(api.delete).not.toHaveBeenCalled()
  })

  it("confirming issues exactly one DELETE for that file", async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole("button", { name: `Delete ${BACKUP.filename}` }, { timeout: 5000 }))
    await screen.findByRole("dialog", undefined, { timeout: 5000 })
    await user.click(screen.getByRole("button", { name: "Delete backup" }))

    await waitFor(() => expect(api.delete).toHaveBeenCalledTimes(1), { timeout: 5000 })
    expect(vi.mocked(api.delete)).toHaveBeenCalledWith(`/backups/${BACKUP.filename}`)
  })
})
