import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import {
  TEST_SCHOOL,
  installBackendStub,
  page,
  resetMobileStore,
  signInForTest,
  type BackendStub,
  type Reply,
} from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { themeFromBranding } from "../theme/colors.ts"
import NotificationsScreen from "./NotificationsScreen.tsx"
import type { Message, Notification } from "../services/notifications.ts"

const theme = themeFromBranding({ primary_color: "#0B3D91" })

const NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    user_id: "user-test-1",
    title: "Fees due",
    message: "Term two fees are due soon.",
    is_read: false,
    created_at: "2026-10-03T14:05:00Z",
  },
  {
    id: "n2",
    user_id: "user-test-1",
    title: "Report card ready",
    message: "The term report card is available.",
    is_read: true,
    created_at: "2026-10-01T09:00:00Z",
  },
]

const MESSAGES: Message[] = [
  {
    id: "m1",
    sender_id: "teacher-1",
    recipient_id: "user-test-1",
    subject: "About attendance",
    message: "Please send a note for Monday.",
    is_read: false,
    sender_name: "Ms. Bekele",
    created_at: "2026-10-04T11:30:00Z",
  },
]

let stub: BackendStub
let mounted: ScreenHarness | null = null
let backPresses = 0
let opened: Notification[] = []

beforeEach(async () => {
  resetMobileStore()
  await signInForTest()
  stub = installBackendStub({
    "GET /notifications": () => ({ body: page<Notification>([]) }),
    "GET /messages": () => ({ body: page<Message>([]) }),
  })
  backPresses = 0
  opened = []
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen(initialTab: "notifications" | "messages" = "notifications") {
  return (
    <I18nProvider>
      <NotificationsScreen
        schoolUrl={TEST_SCHOOL}
        theme={theme}
        initialTab={initialTab}
        onBack={() => {
          backPresses += 1
        }}
        onSessionExpired={() => {}}
        onOpenNotification={(notification) => {
          opened.push(notification)
        }}
      />
    </I18nProvider>
  )
}

async function press(harness: ScreenHarness, label: string): Promise<void> {
  const [control] = harness.findAll((node) => node.props.accessibilityLabel === label)
  assert.ok(control, `no control labelled "${label}"`)
  await act(async () => {
    await control.props.onPress?.()
  })
}

/** Is `value` set for `property` anywhere in this style (arrays included)? */
function hasStyle(element: unknown, property: string, value: unknown): boolean {
  if (!element) return false
  if (Array.isArray(element)) return element.some((entry) => hasStyle(entry, property, value))
  if (typeof element !== "object") return false
  return (element as Record<string, unknown>)[property] === value
}

/** The unread marker is an 8px dot painted on the school's brand colour. */
function unreadDots(harness: ScreenHarness): number {
  return harness.findAll(
    (node) =>
      node.type === "View" &&
      hasStyle(node.props.style, "width", 8) &&
      hasStyle(node.props.style, "backgroundColor", theme.primary),
  ).length
}

test("shows the loading state and both tabs until the school answers", async () => {
  stub.route("GET", "/notifications", () => new Promise<Reply>(() => {}))

  const harness = await render(screen())
  mounted = harness

  const text = harness.text()
  assert.match(text, /Loading\.\.\./)
  assert.match(text, /Notifications/)
  assert.match(text, /Messages/)
  assert.equal(text.includes("No notifications yet."), false)
})

test("an empty inbox says so and offers no bulk action", async () => {
  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("No notifications yet."), { label: "the empty state" })
  assert.equal(harness.text().includes("Mark all as read"), false, "nothing to mark when there is nothing")
  assert.equal(harness.text().includes("Loading..."), false)
})

test("each notification is listed with its message and date, and unread ones are marked", async () => {
  stub.route("GET", "/notifications", () => ({ body: page(NOTIFICATIONS) }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Fees due"), { label: "the inbox" })
  const text = harness.text()
  assert.ok(text.includes("Term two fees are due soon."), text)
  assert.ok(text.includes("2026-10-03"), "the date is trimmed from the timestamp")
  assert.ok(text.includes("Report card ready"), text)
  assert.ok(text.includes("Mark all as read"), "the bulk action appears once there is data")
  assert.equal(unreadDots(harness), 1, "only the unread notification carries a dot")
})

test("an already-read notification carries no unread marker", async () => {
  stub.route("GET", "/notifications", () => ({ body: page([NOTIFICATIONS[1]]) }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Report card ready"), { label: "the inbox" })
  assert.equal(unreadDots(harness), 0)
})

test("tapping an unread notification marks it read and hands it to the deep-link handler", async () => {
  stub.route("GET", "/notifications", () => ({ body: page(NOTIFICATIONS) }))

  const harness = await render(screen())
  mounted = harness
  await waitFor(() => harness.text().includes("Fees due"), { label: "the inbox" })

  await press(harness, "Fees due")

  const marks = stub.requestsTo("POST", "/notifications/n1/read")
  assert.equal(marks.length, 1, "the read state must reach the server, not just the screen")
  assert.equal(opened.length, 1)
  assert.equal(opened[0].id, "n1")
})

test("tapping a read notification opens it without another request", async () => {
  stub.route("GET", "/notifications", () => ({ body: page([NOTIFICATIONS[1]]) }))

  const harness = await render(screen())
  mounted = harness
  await waitFor(() => harness.text().includes("Report card ready"), { label: "the inbox" })

  await press(harness, "Report card ready")

  assert.equal(stub.requestsTo("POST", "/notifications").length, 0)
  assert.deepEqual(opened.map((item) => item.id), ["n2"])
})

test("mark all as read calls the bulk endpoint and refetches", async () => {
  stub.route("GET", "/notifications", () => ({ body: page(NOTIFICATIONS) }))

  const harness = await render(screen())
  mounted = harness
  await waitFor(() => harness.text().includes("Fees due"), { label: "the inbox" })

  stub.route("POST", "/notifications/read-all", () => ({ body: { message: "ok" } }))
  await press(harness, "Mark all as read")

  assert.equal(stub.requestsTo("POST", "/notifications/read-all").length, 1)
  await waitFor(() => stub.requestsTo("GET", "/notifications").length >= 2, {
    label: "the refetch after marking all read",
  })
})

test("the messages tab shows its own empty state", async () => {
  const harness = await render(screen())
  mounted = harness
  await waitFor(() => harness.text().includes("No notifications yet."), { label: "the inbox" })

  await press(harness, "Messages")

  await waitFor(() => harness.text().includes("No messages yet."), { label: "the messages tab" })
  assert.equal(harness.text().includes("No notifications yet."), false, "the tabs show one list each")
})

test("a deep link straight to messages lists them with the sender", async () => {
  stub.route("GET", "/messages", () => ({ body: page(MESSAGES) }))

  const harness = await render(screen("messages"))
  mounted = harness

  await waitFor(() => harness.text().includes("About attendance"), { label: "the messages tab" })
  const text = harness.text()
  assert.ok(text.includes("Please send a note for Monday."), text)
  assert.ok(text.includes("Ms. Bekele"), text)
  assert.equal(unreadDots(harness), 1, "an unread message is marked like an unread notification")

  await press(harness, "About attendance")
  assert.equal(stub.requestsTo("POST", "/messages/m1/read").length, 1)
})
