/**
 * Render tests for the QR card scanner.
 *
 * These drive the real screen against a fake backend: the permission prompt,
 * the camera callback, the two-step card verification (`/qr/{uuid}` then
 * `/students/{id}`) and every outcome the teacher can be shown. What matters
 * most here is honesty — a card that could not be verified must never look
 * verified, and a mark that failed must never look marked.
 *
 * The camera is the `expo-camera` stub: `CameraView` renders a host element, so
 * a test reads its `onBarcodeScanned` prop and calls it with a payload. The
 * permission state is driven through `__zenovaCameraTest` (see the stub).
 */
import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import {
  act,
  press,
  render,
  waitFor,
  type ScreenHarness,
} from "../../scripts/test/react-harness.ts"
import {
  TEST_SCHOOL,
  installBackendStub,
  resetMobileStore,
  signInForTest,
  type BackendStub,
} from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { themeFromBranding } from "../theme/colors.ts"
import QrScanScreen from "./QrScanScreen.tsx"
import type { ScannedStudent } from "../services/qr.ts"

const theme = themeFromBranding({ primary_color: "#0B3D91" })

/** A payload the parser accepts verbatim (a bare card uuid). */
const UUID = "0f8fad5b-d9cb-469f-a165-70867728950e"
const QR_PATH = `/qr/${UUID}`

const STUDENT = {
  id: "stu-1",
  student_id: "STU-1",
  first_name: "Abel",
  last_name: "Tesfaye",
  grade_name: "Grade 10",
  section_name: "A",
  status: "active",
}

const VALID_CARD = {
  valid: true,
  reference_type: "student",
  reference_id: "stu-1",
  message: "Card is valid",
}

interface CameraControls {
  pending: boolean
  granted: boolean
  canAskAgain: boolean
  requestCalls: number
  reset: () => void
  resolve: () => void
}

/** The camera stub's shared controls (see `scripts/test/stubs/expo-camera.mjs`). */
function camera(): CameraControls {
  return (globalThis as unknown as { __zenovaCameraTest: CameraControls }).__zenovaCameraTest
}

/** The React Native stub's shared controls (deep-link calls land here). */
function rn(): { openedSettings?: number } {
  return (globalThis as unknown as { __zenovaRnTest: { openedSettings?: number } }).__zenovaRnTest
}

let stub: BackendStub
let mounted: ScreenHarness | null = null

beforeEach(async () => {
  resetMobileStore()
  camera().reset()
  await signInForTest()
  stub = installBackendStub({
    [`GET ${QR_PATH}`]: () => ({ body: VALID_CARD }),
    "GET /students/stu-1": () => ({ body: STUDENT }),
  })
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen(props: Partial<Parameters<typeof QrScanScreen>[0]> = {}) {
  return (
    <I18nProvider>
      <QrScanScreen
        baseUrl={TEST_SCHOOL}
        theme={theme}
        onBack={() => {}}
        {...props}
      />
    </I18nProvider>
  )
}

/** The scanning camera's barcode callback (throws when the camera is not scanning). */
function barcodeHandler(harness: ScreenHarness): (payload: { data: string }) => Promise<void> {
  const [view] = harness.findAll((node) => node.type === "CameraView")
  if (!view) throw new Error("the camera view is not mounted")
  const handler = view.props.onBarcodeScanned as
    | ((payload: { data: string }) => Promise<void>)
    | undefined
  if (!handler) throw new Error("the camera is not scanning right now")
  return handler
}

/** Read a card and wait for the result to be rendered. */
async function scan(harness: ScreenHarness, data: string): Promise<void> {
  const handler = barcodeHandler(harness)
  await act(async () => {
    await handler({ data })
  })
}

// ---------------------------------------------------------------------------
// Camera permission
// ---------------------------------------------------------------------------

test("while the OS has not answered, the screen shows a spinner and no prompt", async () => {
  camera().pending = true

  const harness = await render(screen())
  mounted = harness

  assert.equal(harness.text(), "", "nothing is promised before the permission is known")
  assert.equal(
    harness.findAll((node) => node.type === "ActivityIndicator").length,
    1,
    "a single spinner stands in for the unknown permission",
  )

  await act(async () => {
    camera().resolve()
  })

  await waitFor(() => harness.text().includes("Scan QR code"), { label: "the granted camera" })
  assert.equal(camera().requestCalls, 0, "reading the permission does not prompt by itself")
})

test("a refused camera explains why and asks only when the teacher taps", async () => {
  camera().granted = false

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Camera access needed"), { label: "the prompt" })
  assert.ok(
    harness.text().includes("Scanning a student card uses the camera"),
    "the reason is shown before the system prompt",
  )
  assert.equal(camera().requestCalls, 0, "opening the screen must not trigger the OS prompt")

  await press(harness, "Allow camera")

  await waitFor(() => harness.text().includes("Point the camera at a student card"), {
    label: "the camera after granting",
  })
  assert.equal(camera().requestCalls, 1)
})

test("a permanently blocked camera sends the teacher to system settings", async () => {
  camera().granted = false
  camera().canAskAgain = false

  const harness = await render(screen())
  mounted = harness

  await waitFor(() => harness.text().includes("Camera is blocked"), { label: "the blocked notice" })
  assert.ok(
    harness.text().includes("Camera access was permanently denied"),
    "the teacher is told the prompt will not appear again",
  )
  assert.equal(harness.text().includes("Allow camera"), false, "asking again would do nothing")

  await press(harness, "Open settings")

  await waitFor(() => (rn().openedSettings ?? 0) === 1, { label: "the settings deep link" })
})

// ---------------------------------------------------------------------------
// Scanning
// ---------------------------------------------------------------------------

test("the frame carries the lesson context and the camera stops after a read", async () => {
  const harness = await render(screen({ contextLabel: "Grade 10 A · Mathematics" }))
  mounted = harness

  const text = harness.text()
  assert.ok(text.includes("Grade 10 A · Mathematics"), text)
  assert.ok(text.includes("Hold the student card inside the frame"), text)
  assert.ok(text.includes("Point the camera at a student card"), text)

  await scan(harness, UUID)
  await waitFor(() => harness.text().includes("Verified card"), { label: "the result" })

  const [view] = harness.findAll((node) => node.type === "CameraView")
  assert.equal(
    view.props.onBarcodeScanned,
    undefined,
    "the camera stops scanning once a card has been read",
  )
})

test("the torch toggles without leaving the scanner", async () => {
  const harness = await render(screen())
  mounted = harness

  const cameraProps = () => harness.findAll((node) => node.type === "CameraView")[0].props
  assert.equal(cameraProps().enableTorch, false)

  await press(harness, "Light on")

  assert.equal(cameraProps().enableTorch, true, "the camera is told to light the card")
  assert.ok(harness.text().includes("Light off"), "and the control offers to switch it back")
})

test("a verified card names the student and can be marked present", async () => {
  const marked: ScannedStudent[] = []
  const harness = await render(
    screen({
      onMarkPresent: async (student) => {
        marked.push(student)
        return "marked"
      },
    }),
  )
  mounted = harness

  await scan(harness, UUID)

  await waitFor(() => harness.text().includes("Verified card"), { label: "the verified card" })
  const text = harness.text()
  assert.ok(text.includes("Abel Tesfaye"), text)
  assert.ok(text.includes("STU-1"), text)
  assert.ok(text.includes("Grade 10 · A"), "grade and section are joined")
  assert.equal(stub.requestsTo("GET", "/students/stu-1").length, 1, "the card resolves to a student")

  await press(harness, "Mark present")

  await waitFor(() => harness.text().includes("Marked present"), { label: "the mark confirmation" })
  assert.deepEqual(marked.map((s) => s.id), ["stu-1"], "the resolved student is what gets marked")
  assert.equal(marked[0].fullName, "Abel Tesfaye")
})

test("a mark that is queued says it will sync instead of claiming success", async () => {
  const harness = await render(screen({ onMarkPresent: async () => "queued" }))
  mounted = harness

  await scan(harness, UUID)
  await waitFor(() => harness.text().includes("Mark present"), { label: "the mark control" })

  await press(harness, "Mark present")

  await waitFor(
    () => harness.text().includes("Attendance queued and will sync when you're back online."),
    { label: "the queued notice" },
  )
  assert.equal(
    harness.text().includes("Marked present"),
    false,
    "an offline mark is queued, not presented as recorded",
  )
})

test("a refused mark shows the server's reason and never a success", async () => {
  const harness = await render(
    screen({
      onMarkPresent: async () => {
        throw new Error("Attendance can only be marked 08:00–10:00 Ethiopian time.")
      },
    }),
  )
  mounted = harness

  await scan(harness, UUID)
  await waitFor(() => harness.text().includes("Mark present"), { label: "the mark control" })

  await press(harness, "Mark present")

  await waitFor(
    () => harness.text().includes("Attendance can only be marked 08:00–10:00 Ethiopian time."),
    { label: "the refusal" },
  )
  assert.equal(harness.text().includes("Marked present"), false, "the refusal must not look like a mark")
})

test("no marking is offered when the scanner was not opened from attendance", async () => {
  const harness = await render(screen())
  mounted = harness

  await scan(harness, UUID)
  await waitFor(() => harness.text().includes("Verified card"), { label: "the verified card" })

  assert.equal(
    harness.findAll((node) => node.props.accessibilityLabel === "Mark present").length,
    0,
    "without a marking context the card is only identified",
  )
})

test("a card is verified once even when the camera reads it twice", async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  stub.route("GET", QR_PATH, async () => {
    await gate
    return { body: VALID_CARD }
  })

  const harness = await render(screen())
  mounted = harness

  const handler = barcodeHandler(harness)
  await act(async () => {
    // Two reads in the same burst, before the screen re-renders without the
    // callback: the second must not start a second verification.
    void handler({ data: UUID })
    void handler({ data: UUID })
  })

  assert.ok(harness.text().includes("Verifying…"), "the teacher sees the card being checked")

  await act(async () => {
    release()
  })
  await waitFor(() => harness.text().includes("Verified card"), { label: "the result" })

  assert.equal(stub.requestsTo("GET", QR_PATH).length, 1, "a duplicate read is not verified twice")
})

test("scanning another card verifies again and clears the old result", async () => {
  const harness = await render(screen())
  mounted = harness

  await scan(harness, UUID)
  await waitFor(() => harness.text().includes("Verified card"), { label: "the first result" })

  await press(harness, "Scan another")

  assert.ok(harness.text().includes("Point the camera at a student card"), "the scanner is idle again")
  assert.equal(harness.text().includes("Verified card"), false, "the previous card is cleared")

  await scan(harness, UUID)
  await waitFor(() => stub.requestsTo("GET", QR_PATH).length === 2, {
    label: "the second verification",
  })
})

// ---------------------------------------------------------------------------
// Refusals and failures
// ---------------------------------------------------------------------------

test("an expired card is explained and cannot mark anyone", async () => {
  stub.route("GET", QR_PATH, () => ({
    body: { valid: false, message: "QR code expired" },
  }))

  const harness = await render(screen({ onMarkPresent: async () => "marked" }))
  mounted = harness

  await scan(harness, UUID)

  await waitFor(() => harness.text().includes("This card has expired."), { label: "the refusal" })
  assert.ok(harness.text().includes("Card rejected"), "the outcome is labelled as a rejection")
  assert.equal(
    harness.findAll((node) => node.props.accessibilityLabel === "Mark present").length,
    0,
    "a rejected card identifies nobody, so it cannot be marked",
  )
})

test("a card that is not registered is explained", async () => {
  stub.route("GET", QR_PATH, () => ({
    body: { valid: false, message: "QR code not found" },
  }))

  const harness = await render(screen())
  mounted = harness

  await scan(harness, UUID)

  await waitFor(() => harness.text().includes("This card is not registered."), {
    label: "the not-found notice",
  })
})

test("a refused card can be retried", async () => {
  stub.route("GET", QR_PATH, () => ({ body: { valid: false, message: "QR code expired" } }))

  const harness = await render(screen())
  mounted = harness

  await scan(harness, UUID)
  await waitFor(() => harness.text().includes("Try again"), { label: "the retry control" })

  await press(harness, "Try again")

  assert.ok(
    harness.text().includes("Point the camera at a student card"),
    "retrying returns to a live camera",
  )
})

test("a card that belongs to another school is named as such", async () => {
  stub.route("GET", "/students/stu-1", () => ({ status: 404, body: { detail: "not found" } }))

  const harness = await render(screen())
  mounted = harness

  await scan(harness, UUID)

  await waitFor(() => harness.text().includes("This card belongs to another school."), {
    label: "the wrong-school notice",
  })
})

test("a card for something other than a student is refused", async () => {
  stub.route("GET", QR_PATH, () => ({
    body: { valid: true, reference_type: "staff", reference_id: "emp-1", message: "ok" },
  }))

  const harness = await render(screen())
  mounted = harness

  await scan(harness, UUID)

  await waitFor(() => harness.text().includes("This card is not a student card."), {
    label: "the wrong-type notice",
  })
  assert.equal(stub.requestsTo("GET", "/students/").length, 0, "nothing is resolved for a staff card")
})

test("a payload that is not a ZENOVA card never reaches the server", async () => {
  const harness = await render(screen())
  mounted = harness

  await scan(harness, "STU-2026-00001")

  await waitFor(() => harness.text().includes("This is not a ZENOVA student card."), {
    label: "the malformed notice",
  })
  assert.equal(stub.requestsTo("GET", "/qr/").length, 0, "an unknown payload is not forwarded")
})

test("an unreachable server says the card could not be verified", async () => {
  stub.route("GET", QR_PATH, () => {
    // fetch() rejects with a TypeError when the host is unreachable.
    throw new TypeError("Failed to fetch")
  })

  const harness = await render(screen({ onMarkPresent: async () => "marked" }))
  mounted = harness

  await scan(harness, UUID)

  await waitFor(
    () => harness.text().includes("Can't verify a card without a connection."),
    { label: "the offline notice" },
  )
  assert.ok(
    harness.text().includes("Nothing was accepted."),
    "the teacher is told how to record attendance anyway",
  )
  assert.equal(
    harness.findAll((node) => node.props.accessibilityLabel === "Mark present").length,
    0,
    "an offline card must not be marked as verified",
  )
})

test("a server error is reported as a failure, not as a verdict on the card", async () => {
  stub.route("GET", QR_PATH, () => ({ status: 500, body: { detail: "boom" } }))

  const harness = await render(screen())
  mounted = harness

  await scan(harness, UUID)

  await waitFor(
    () => harness.text().includes("The school server could not check this card."),
    { label: "the server-error notice" },
  )
})

test("an expired session hands control back to the app instead of showing a card", async () => {
  stub.route("GET", QR_PATH, () => ({ status: 401, body: { detail: "expired" } }))
  // No /auth/refresh route: the refresh fails, so the session is gone.

  let expired = 0
  const harness = await render(screen({ onSessionExpired: () => { expired += 1 } }))
  mounted = harness

  await scan(harness, UUID)

  await waitFor(() => expired === 1, { label: "the session-expired callback" })
  assert.equal(stub.requestsTo("POST", "/auth/refresh").length, 1, "the tokens are refreshed once")
  assert.equal(harness.text().includes("Verified card"), false, "no card is claimed from a failed check")
  assert.equal(harness.text().includes("Card rejected"), false, "an expiry is not a card verdict")
})
