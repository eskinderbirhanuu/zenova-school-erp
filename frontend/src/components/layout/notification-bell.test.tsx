import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useMe } from "@/hooks/queries"
import { NotificationBell } from "./notification-bell"

const { pushMock, toastMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  toastMock: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}))

vi.mock("@/hooks/queries", () => ({
  useMe: vi.fn(),
}))

vi.mock("@/hooks/use-toast", () => ({
  toast: toastMock,
}))

const response = (payload: unknown, ok = true) => ({
  ok,
  json: vi.fn().mockResolvedValue(payload),
}) as unknown as Response

describe("NotificationBell", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useMe).mockReturnValue({
      data: { role: "DIRECTOR" },
    } as ReturnType<typeof useMe>)
    vi.stubGlobal("fetch", vi.fn())
    vi.stubGlobal("WebSocket", class {
      onmessage: ((event: MessageEvent) => void) | null = null
      onclose: (() => void) | null = null
      close = vi.fn()
      constructor(url: string) { void url }
    })
  })

  it("opens a student record from the paginated notification payload and persists read state", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({
        items: [{
          id: "notification-1",
          title: "New Student: Abebe",
          message: "Student STU-1 has been enrolled.",
          notification_type: "student_enrolled",
          reference_type: "student",
          reference_id: "student-uuid-1",
          school_id: "school-1",
          is_read: false,
          created_at: "2026-11-14T09:00:00Z",
        }],
        total: 1,
        page: 1,
        page_size: 50,
        total_pages: 1,
      }))
      // The bell also reads school announcements for the same feed.
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response({ message: "Marked as read" }))

    render(<NotificationBell />)
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/notifications?page=1&page_size=50"),
      expect.any(Object),
    ))
    const trigger = screen.getByRole("button", { name: "Notifications" })
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" })
    fireEvent.click(trigger)
    const item = await screen.findByRole("menuitem", { name: /New Student: Abebe/ })
    fireEvent.click(item)

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/registrar/students/student-uuid-1"))
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringContaining("/notifications/notification-1/read"),
      expect.objectContaining({ method: "POST" }),
    )
    await waitFor(() => expect(screen.queryByText("1")).not.toBeInTheDocument())

    fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" })
    fireEvent.click(trigger)
    expect(await screen.findByRole("menuitem", { name: /New Student: Abebe/ })).toBeInTheDocument()
    expect(screen.getByLabelText("Read")).toBeInTheDocument()
  })

  it("shows a clear authorization message instead of opening a student record for a parent", async () => {
    vi.mocked(useMe).mockReturnValue({
      data: { role: "PARENT" },
    } as ReturnType<typeof useMe>)
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({
        items: [{
          id: "notification-2",
          title: "New Student",
          notification_type: "student_enrolled",
          reference_type: "student",
          reference_id: "student-uuid-2",
          is_read: true,
        }],
      }))
      .mockResolvedValueOnce(response([]))

    render(<NotificationBell />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    const trigger = screen.getByRole("button", { name: "Notifications" })
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" })
    fireEvent.click(trigger)
    fireEvent.click(await screen.findByRole("menuitem", { name: /New Student/ }))

    expect(pushMock).not.toHaveBeenCalled()
    expect(toastMock).toHaveBeenCalledWith(expect.objectContaining({
      title: "Notification can't be opened",
      description: "You don't have permission to view this student record.",
    }))
  })
})
