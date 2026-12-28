import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import {
  TEST_SCHOOL,
  installBackendStub,
  resetMobileStore,
  signInForTest,
  type BackendStub,
  type Reply,
} from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { themeFromBranding } from "../theme/colors.ts"
import AnnouncementsScreen from "./AnnouncementsScreen.tsx"

const theme = themeFromBranding({ primary_color: "#0B3D91" })

const ANNOUNCEMENTS = [
  {
    id: "a1",
    title: "Sports day",
    content: "Friday at 9am on the main field.",
    is_published: true,
    created_by: "u1",
    created_at: "2026-10-01T08:30:00Z",
  },
  {
    id: "a2",
    title: "Fees deadline",
    content: "Term two fees are due on 30 October.",
    is_published: true,
    created_by: "u1",
    created_at: "2026-10-02T10:00:00Z",
  },
]

let stub: BackendStub
let mounted: ScreenHarness | null = null
let backPresses = 0
let sessionExpiredCalls = 0

beforeEach(async () => {
  resetMobileStore()
  await signInForTest()
  stub = installBackendStub()
  backPresses = 0
  sessionExpiredCalls = 0
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen() {
  return (
    <I18nProvider>
      <AnnouncementsScreen
        schoolUrl={TEST_SCHOOL}
        theme={theme}
        onBack={() => {
          backPresses += 1
        }}
        onSessionExpired={() => {
          sessionExpiredCalls += 1
        }}
      />
    </I18nProvider>
  )
}

/** Press the control carrying `label` (TapPressable always sets one). */
async function press(harness: ScreenHarness, label: string): Promise<void> {
  const [control] = harness.findAll((node) => node.props.accessibilityLabel === label)
  assert.ok(control, `no control labelled "${label}"`)
  await act(async () => {
    await control.props.onPress?.()
  })
}

test("shows the loading state until the school answers", async () => {
  stub.route("GET", "/announcements", () => new Promise<Reply>(() => {}))

  const harness = await render(screen())
  mounted = harness

  assert.match(harness.text(), /Loading\.\.\./)
  assert.equal(harness.text().includes("No announcements yet."), false)
})

test("an empty list says there is nothing to read", async () => {
  stub.route("GET", "/announcements", () => ({ body: [] }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("No announcements yet."), {
    label: "the empty state",
  })
  assert.equal(harness.text().includes("Loading..."), false, "loading must not outlive the response")
})

test("each announcement is shown with its date", async () => {
  stub.route("GET", "/announcements", () => ({ body: ANNOUNCEMENTS }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Sports day"), { label: "the list" })
  const text = harness.text()
  assert.ok(text.includes("Friday at 9am on the main field."), text)
  assert.ok(text.includes("Fees deadline"), text)
  assert.ok(text.includes("2026-10-01"), "the date is trimmed from the timestamp")
  assert.ok(text.includes("2026-10-02"), text)
  assert.equal(text.includes("No announcements yet."), false)
})

test("a failed load offers a retry that refetches", async () => {
  stub.route("GET", "/announcements", () => ({ status: 503, body: { detail: "down" } }))

  const harness = await render(screen())
  mounted = harness

  // Failed GETs surface the backend's `detail`, not the bare status.
  await waitFor(() => harness.text().includes("down"), { label: "the error state" })
  assert.ok(harness.text().includes("Retry"), "the error state must offer a way out")

  // The school comes back; the retry must actually re-request.
  stub.route("GET", "/announcements", () => ({ body: ANNOUNCEMENTS }))
  await press(harness, "Retry")

  await waitFor(() => harness.text().includes("Sports day"), { label: "the list after retry" })
  assert.equal(stub.requestsTo("GET", "/announcements").length, 2)
})

test("the header names the screen and its back button leaves", async () => {
  stub.route("GET", "/announcements", () => ({ body: [] }))

  const harness = await render(screen())
  mounted = harness

  assert.match(harness.text(), /Announcements/)
  assert.match(harness.text(), /Back/)

  await press(harness, "Back")
  assert.equal(backPresses, 1)
})

test("an expired session is reported to the app instead of shown as a load error", async () => {
  resetMobileStore() // no session: the hook reports it before any request

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => sessionExpiredCalls >= 1, { label: "the session-expired callback" })
  assert.equal(stub.requestsTo("GET", "/announcements").length, 0, "no request without a session")
  assert.equal(harness.text().includes("Request failed"), false)
})
