/**
 * Render tests for the staff sign-in screen.
 *
 * Staff sign in against the Control Center, not a school server — the same
 * form a school user might reach for. The three paths these tests pin:
 *
 *   - the sign-in itself: the credentials go to the CC, the busy state is
 *     honest, and the hand-over (and the token persist) only happens on a
 *     real success;
 *   - a wrong password: the CC's 401 is reported, nothing is signed in, and
 *     the form survives for a retry;
 *   - a school mismatch: a school account is not a CC account. The CC answers
 *     401 for it, the staff portal never opens, no staff token is minted,
 *     and — the property worth pinning — the per-school session is untouched.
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
  installBackendStub,
  resetMobileStore,
  signInForTest,
  type BackendStub,
} from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { setControlCenterUrlOverride } from "../config/app.ts"
import { getStoredStaffToken } from "../services/staff.ts"
import { getStoredToken } from "../services/storage.ts"
import StaffLoginScreen from "./StaffLoginScreen.tsx"

const CC = "https://cc.test"
const STAFF_EMAIL = "ops@zenova.app"
const STAFF_PASSWORD = "CorrectHorseBattery"
const TOKEN = "cc-staff-token-1"

let stub: BackendStub
let mounted: ScreenHarness | null = null
/**
 * Full request URLs, in order. The stub records only the path below `/api/v1`,
 * which cannot tell the Control Center apart from a school server — and for
 * these tests that difference is the point.
 */
let requestedUrls: string[] = []

beforeEach(async () => {
  resetMobileStore()
  // A school session exists before the staff sign-in: the mismatch test
  // asserts the staff flow leaves it alone.
  await signInForTest()
  setControlCenterUrlOverride(CC)
  requestedUrls = []
  stub = installBackendStub({
    "POST /auth/login": () => ({ body: { access_token: TOKEN } }),
  })
  // Wrap the installed stub to capture full URLs. `stub.restore()` reinstates
  // the pre-install fetch, so this wrapper is dropped with it.
  const stubFetch = globalThis.fetch
  globalThis.fetch = (async (input: unknown, init?: unknown) => {
    requestedUrls.push(String(input))
    return stubFetch(String(input), init as RequestInit | undefined)
  }) as typeof fetch
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
  setControlCenterUrlOverride("")
})

function screen(props: Partial<Parameters<typeof StaffLoginScreen>[0]> = {}) {
  return (
    <I18nProvider>
      <StaffLoginScreen onSignedIn={() => {}} onBack={() => {}} {...props} />
    </I18nProvider>
  )
}

function control(harness: ScreenHarness, label: string, index = 0) {
  const found = harness.findAll((node) => node.props.accessibilityLabel === label)
  if (!found[index]) throw new Error(`No control #${index} labelled "${label}" in the rendered screen`)
  return found[index]
}

function field(harness: ScreenHarness, label: string) {
  const [input] = harness.findAll(
    (node) => node.type === "TextInput" && node.props.accessibilityLabel === label,
  )
  if (!input) throw new Error(`No input field labelled "${label}" is rendered`)
  return input
}

async function type(harness: ScreenHarness, label: string, value: string): Promise<void> {
  const input = field(harness, label)
  await act(async () => {
    input.props.onChangeText(value)
  })
}

async function fillCredentials(
  harness: ScreenHarness,
  email = STAFF_EMAIL,
  password = STAFF_PASSWORD,
): Promise<void> {
  await type(harness, "Email Address", email)
  await type(harness, "Password", password)
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

test("signing in posts the credentials to the Control Center and hands over only on success", async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  stub.route("POST", "/auth/login", async () => {
    await gate
    return { body: { access_token: TOKEN } }
  })

  let signedIn = 0
  const harness = await render(screen({ onSignedIn: () => { signedIn += 1 } }))
  mounted = harness

  await fillCredentials(harness)

  // `press()` awaits the handler, and the handler is the thing under gate —
  // drive the submit directly so the in-flight state can be observed.
  let submitted!: Promise<void>
  await act(async () => {
    submitted = control(harness, "Sign In").props.onPress?.() as Promise<void>
  })

  assert.equal(harness.text().includes("Signing in..."), true, "the busy button says so")
  assert.equal(
    control(harness, "Sign In").props.disabled,
    true,
    "a second tap while the request is in flight does nothing",
  )
  assert.equal(signedIn, 0, "the hand-over waits for the server's answer")

  await act(async () => {
    release()
    await submitted
  })

  await waitFor(() => signedIn === 1, { label: "the signed-in hand-over" })

  const [request] = stub.requestsTo("POST", "/auth/login")
  assert.deepEqual(request.body, { email: STAFF_EMAIL, password: STAFF_PASSWORD })
  assert.deepEqual(
    requestedUrls,
    [`${CC}/api/v1/auth/login`],
    "staff sign-in talks to the Control Center, not a school server",
  )
  assert.equal(
    harness.text().includes("Invalid credentials"),
    false,
    "a successful sign-in claims no error",
  )
  assert.equal(await getStoredStaffToken(), TOKEN, "the CC token is kept for the staff dashboard")
})

test("sign-in cannot be submitted until both fields carry something", async () => {
  const harness = await render(screen())
  mounted = harness

  assert.equal(control(harness, "Sign In").props.disabled, true, "empty fields disable the button")
  await type(harness, "Email Address", STAFF_EMAIL)
  assert.equal(control(harness, "Sign In").props.disabled, true, "a password is still required")
  await type(harness, "Password", STAFF_PASSWORD)
  assert.equal(control(harness, "Sign In").props.disabled, false)
  assert.equal(
    stub.requestsTo("POST", "/auth/login").length,
    0,
    "typing alone sends nothing",
  )
})

test("an expired staff session is announced on arrival, and only then", async () => {
  const harness = await render(screen({ expiryNotice: true }))
  mounted = harness
  assert.ok(
    harness.text().includes("Your session has expired. Please sign in again."),
    "the expiry notice is shown",
  )

  await harness.update(screen())
  assert.equal(
    harness.text().includes("Your session has expired."),
    false,
    "a fresh arrival shows no expiry notice",
  )
})

// ---------------------------------------------------------------------------
// Wrong password
// ---------------------------------------------------------------------------

test("a wrong password is refused without a sign-in, and the form survives for a retry", async () => {
  stub.route("POST", "/auth/login", () => ({
    status: 401,
    body: { detail: "Invalid credentials" },
  }))

  let signedIn = 0
  const harness = await render(screen({ onSignedIn: () => { signedIn += 1 } }))
  mounted = harness

  await fillCredentials(harness)
  await press(harness, "Sign In")

  await waitFor(
    () => harness.text().includes("Invalid credentials. Please try again."),
    { label: "the refused sign-in" },
  )
  assert.equal(signedIn, 0, "a refused sign-in hands over to nobody")
  assert.equal(await getStoredStaffToken(), null, "a refused sign-in stores no token")
  assert.equal(control(harness, "Sign In").props.disabled, false, "the user can try again")
  assert.equal(harness.text().includes("Signing in..."), false, "the busy state is cleared")
  assert.equal(
    field(harness, "Email Address").props.value,
    STAFF_EMAIL,
    "the typed email survives the refusal",
  )

  stub.route("POST", "/auth/login", () => ({ body: { access_token: TOKEN } }))
  await press(harness, "Sign In")

  await waitFor(() => signedIn === 1, { label: "the retried sign-in" })
  assert.equal(await getStoredStaffToken(), TOKEN)
  assert.equal(
    harness.text().includes("Invalid credentials"),
    false,
    "the earlier refusal does not linger after success",
  )
})

// ---------------------------------------------------------------------------
// School mismatch
// ---------------------------------------------------------------------------

test("a school account is not a Control Center account", async () => {
  // The CC only knows its own admin (its login compares against
  // `super_admin_email`), so a school user's perfectly valid school
  // credentials are simply wrong there.
  stub.route("POST", "/auth/login", () => ({
    status: 401,
    body: { detail: "Invalid credentials" },
  }))

  let signedIn = 0
  const harness = await render(screen({ onSignedIn: () => { signedIn += 1 } }))
  mounted = harness

  await fillCredentials(harness, "teacher@school.test", "password123")
  await press(harness, "Sign In")

  await waitFor(
    () => harness.text().includes("Invalid credentials. Please try again."),
    { label: "the school mismatch" },
  )
  assert.equal(signedIn, 0, "a school identity must never open the staff portal")
  assert.equal(await getStoredStaffToken(), null, "no staff token is minted")
  assert.equal(
    await getStoredToken(),
    "access-test-1",
    "the per-school session is left untouched",
  )
  assert.deepEqual(
    requestedUrls,
    [`${CC}/api/v1/auth/login`],
    "the attempt went to the Control Center, never to a school server",
  )
})
