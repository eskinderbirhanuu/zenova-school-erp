/**
 * Render tests for the security screen (voluntary two-factor auth).
 *
 * The screen has three phases — the status panel, the setup card, and the
 * backup codes — and every one of them can end in a refusal from the server, so
 * the tests below check both the happy path and that a failure never looks like
 * success. They also pin the one thing that is easy to break silently: after
 * enabling or regenerating, the new codes and their confirmation must actually
 * be on screen, not merely set in state.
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
import SecurityScreen from "./SecurityScreen.tsx"

const theme = themeFromBranding({ primary_color: "#0B3D91" })
const OTPAUTH_URL =
  "otpauth://totp/ZENOVA:abel@school.test?secret=JBSWY3DPEHPK3PXP&issuer=ZENOVA"
const SECRET = "JBSWY3DPEHPK3PXP"
const CODES = [
  "AAAA-1111",
  "BBBB-2222",
  "CCCC-3333",
  "DDDD-4444",
  "EEEE-5555",
  "FFFF-6666",
  "GGGG-7777",
  "HHHH-8888",
  "IIII-9999",
  "JJJJ-0000",
]
const NEW_CODES = ["NEW1-0001", "NEW2-0002", "NEW3-0003"]

let stub: BackendStub
let mounted: ScreenHarness | null = null
/** What `/auth/me` reports; a test flips it to model the server's new state. */
let mfaEnabled = false

beforeEach(async () => {
  resetMobileStore()
  mfaEnabled = false
  await signInForTest()
  stub = installBackendStub({
    "GET /auth/me": () => ({
      body: { id: "user-1", role_name: "TEACHER", mfa_enabled: mfaEnabled },
    }),
    "POST /auth/mfa/setup": () => ({ body: { secret: SECRET, qr_code_url: OTPAUTH_URL } }),
    "POST /auth/mfa/verify": () => ({ body: { backup_codes: CODES } }),
    "POST /auth/mfa/disable": () => ({ body: { message: "MFA disabled" } }),
    "POST /auth/mfa/backup-codes": () => ({ body: { backup_codes: NEW_CODES } }),
  })
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen(props: Partial<Parameters<typeof SecurityScreen>[0]> = {}) {
  return (
    <I18nProvider>
      <SecurityScreen
        schoolUrl={TEST_SCHOOL}
        theme={theme}
        onBack={() => {}}
        onSessionExpired={() => {}}
        {...props}
      />
    </I18nProvider>
  )
}

function control(harness: ScreenHarness, label: string, index = 0) {
  const found = harness.findAll((node) => node.props.accessibilityLabel === label)
  if (!found[index]) throw new Error(`No control #${index} labelled "${label}" in the rendered screen`)
  return found[index]
}

function codeField(harness: ScreenHarness) {
  const [input] = harness.findAll(
    (node) => node.type === "TextInput" && node.props.accessibilityLabel === "6-digit code",
  )
  if (!input) throw new Error("no verification-code field is rendered")
  return input
}

function passwordField(harness: ScreenHarness) {
  const [input] = harness.findAll(
    (node) => node.type === "TextInput" && node.props.accessibilityLabel === "Enter your password",
  )
  if (!input) throw new Error("no password field is rendered")
  return input
}

async function enterCode(harness: ScreenHarness, value: string): Promise<void> {
  const input = codeField(harness)
  await act(async () => {
    input.props.onChangeText(value)
  })
}

/** Drive the screen to the setup card and return the harness. */
async function openSetup(): Promise<ScreenHarness> {
  const harness = await render(screen())
  mounted = harness
  await waitFor(() => harness.text().includes("Enable two-factor authentication"), {
    label: "the disabled status",
  })
  await press(harness, "Enable two-factor authentication")
  await waitFor(() => harness.text().includes(SECRET), { label: "the setup card" })
  return harness
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

test("the screen reads the account's current second-factor state", async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  stub.route("GET", "/auth/me", async () => {
    await gate
    return { body: { id: "user-1", role_name: "TEACHER", mfa_enabled: false } }
  })

  const harness = await render(screen())
  mounted = harness

  assert.ok(harness.text().includes("Security"), "the screen names itself")
  assert.equal(
    harness.findAll((node) => node.props.accessibilityRole === "progressbar").length,
    1,
    "nothing is claimed about the account while it is still loading",
  )

  await act(async () => {
    release()
  })

  await waitFor(
    () => harness.text().includes("Two-factor authentication is not enabled"),
    { label: "the loaded status" },
  )
  const text = harness.text()
  assert.ok(text.includes("Two-factor authentication"), text)
  assert.ok(text.includes("Add an extra layer of protection"), "the setting is explained")
  assert.ok(text.includes("Language"), "the screen also carries the language setting")
  assert.equal(stub.requestsTo("GET", "/auth/me").length, 1)
})

test("a status that cannot be loaded says so and can be retried", async () => {
  stub.route("GET", "/auth/me", () => ({ status: 500, body: { detail: "boom" } }))

  const harness = await render(screen())
  mounted = harness

  await waitFor(
    () => harness.text().includes("Could not load data. Check your connection."),
    { label: "the load failure" },
  )
  assert.equal(
    harness.findAll((node) => node.props.accessibilityLabel === "Enable two-factor authentication")
      .length,
    0,
    "without a status the screen offers nothing to toggle",
  )

  stub.route("GET", "/auth/me", () => ({
    body: { id: "user-1", role_name: "TEACHER", mfa_enabled: false },
  }))
  await press(harness, "Retry")

  await waitFor(
    () => harness.text().includes("Two-factor authentication is not enabled"),
    { label: "the status after retrying" },
  )
  assert.equal(harness.text().includes("Could not load data. Check your connection."), false)
})

test("an expired session leaves the screen instead of showing a stale status", async () => {
  stub.route("GET", "/auth/me", () => ({ status: 401, body: { detail: "expired" } }))
  // No /auth/refresh route: the refresh fails, so the session is gone.

  let expired = 0
  const harness = await render(screen({ onSessionExpired: () => { expired += 1 } }))
  mounted = harness

  await waitFor(() => expired === 1, { label: "the session-expired callback" })
  assert.equal(
    harness.text().includes("Two-factor authentication is not enabled"),
    false,
    "an unauthenticated read must not be reported as the account's state",
  )
})

// ---------------------------------------------------------------------------
// Enabling
// ---------------------------------------------------------------------------

test("enabling asks the server for a secret and shows the QR code with it", async () => {
  const harness = await openSetup()

  const [qr] = harness.findAll((node) => node.type === "QRCode")
  assert.equal(qr.props.value, OTPAUTH_URL, "the QR encodes the server's provisioning URI")

  const text = harness.text()
  assert.ok(text.includes("Set up two-factor authentication"), text)
  assert.ok(text.includes("or enter this secret manually"), text)
  assert.ok(text.includes(SECRET), "the secret can be typed in by hand")
  assert.equal(control(harness, "Finish setup").props.disabled, true, "a code is still required")

  const [request] = stub.requestsTo("POST", "/auth/mfa/setup")
  assert.deepEqual(request.body, {}, "setup needs nothing from the client")
})

test("a refused setup shows the server's reason and invents no secret", async () => {
  stub.route("POST", "/auth/mfa/setup", () => ({
    status: 409,
    body: { detail: "MFA is already enabled" },
  }))

  const harness = await render(screen())
  mounted = harness
  await waitFor(() => harness.text().includes("Enable two-factor authentication"), {
    label: "the disabled status",
  })

  await press(harness, "Enable two-factor authentication")

  await waitFor(() => harness.text().includes("MFA is already enabled"), { label: "the refusal" })
  assert.equal(harness.findAll((node) => node.type === "QRCode").length, 0, "no secret is invented")
  assert.ok(
    harness.text().includes("Two-factor authentication is not enabled"),
    "the status panel is still there to try again",
  )
})

test("a six-digit code enables the second factor and reveals the backup codes", async () => {
  const harness = await openSetup()

  await enterCode(harness, "123456")
  assert.equal(control(harness, "Finish setup").props.disabled, false)

  await press(harness, "Finish setup")

  await waitFor(() => harness.text().includes("Save your backup codes"), {
    label: "the backup codes",
  })
  const text = harness.text()
  assert.ok(text.includes("Two-factor authentication enabled."), `the confirmation is shown:\n${text}`)
  for (const code of CODES) assert.ok(text.includes(code), `backup code ${code} is shown`)

  const [request] = stub.requestsTo("POST", "/auth/mfa/verify")
  assert.deepEqual(request.body, { code: "123456" })
})

test("a wrong code keeps the setup card open and reveals no codes", async () => {
  stub.route("POST", "/auth/mfa/verify", () => ({ status: 400, body: { detail: "Invalid code" } }))

  const harness = await openSetup()

  await enterCode(harness, "999999")
  await press(harness, "Finish setup")

  await waitFor(() => harness.text().includes("Invalid code. Please try again."), {
    label: "the error message",
  })
  assert.equal(harness.text().includes("Save your backup codes"), false)
  assert.ok(harness.text().includes(SECRET), "the secret stays so setup can be retried")
  assert.equal(harness.text().includes("Two-factor authentication enabled."), false)
})

test("the code field takes digits only and will not submit a short code", async () => {
  const harness = await openSetup()

  await enterCode(harness, "12a34b")
  assert.equal(codeField(harness).props.value, "1234")
  assert.equal(control(harness, "Finish setup").props.disabled, true)

  await press(harness, "Finish setup")
  assert.equal(stub.requestsTo("POST", "/auth/mfa/verify").length, 0, "1234 is not a code")
})

test("Done returns to the status panel and re-reads the server's state", async () => {
  const harness = await openSetup()

  await enterCode(harness, "123456")
  await press(harness, "Finish setup")
  await waitFor(() => harness.text().includes("Save your backup codes"), {
    label: "the backup codes",
  })

  // The server now reports MFA as enabled.
  mfaEnabled = true
  await press(harness, "Done")

  await waitFor(
    () => harness.text().includes("Two-factor authentication is enabled"),
    { label: "the enabled status" },
  )
  const text = harness.text()
  assert.equal(text.includes("AAAA-1111"), false, "the codes are no longer on screen")
  assert.equal(text.includes("Finish setup"), false)
  assert.equal(stub.requestsTo("GET", "/auth/me").length, 2, "the status is re-read, not assumed")
})

test("leaving setup keeps the second factor off", async () => {
  const harness = await openSetup()

  // The card's own "Back" sits below the header's; either returns to the panel,
  // so the last one is pressed to prove the card's link is wired.
  const backs = harness.findAll((node) => node.props.accessibilityLabel === "Back")
  assert.equal(backs.length, 2, "the header and the setup card both offer a way back")
  await act(async () => {
    await backs[1].props.onPress()
  })

  await waitFor(
    () => harness.text().includes("Two-factor authentication is not enabled"),
    { label: "the status panel" },
  )
  assert.equal(harness.findAll((node) => node.type === "QRCode").length, 0)
  assert.equal(stub.requestsTo("POST", "/auth/mfa/verify").length, 0)
})

// ---------------------------------------------------------------------------
// Disabling and regenerating
// ---------------------------------------------------------------------------

test("disabling needs a password and sends nothing without one", async () => {
  mfaEnabled = true

  const harness = await render(screen())
  mounted = harness
  await waitFor(
    () => harness.text().includes("Two-factor authentication is enabled"),
    { label: "the enabled status" },
  )

  assert.ok(harness.text().includes("Enter your password to turn off"), "the requirement is stated")
  assert.equal(control(harness, "Disable two-factor authentication").props.disabled, true)

  await press(harness, "Disable two-factor authentication")
  assert.equal(stub.requestsTo("POST", "/auth/mfa/disable").length, 0)
})

test("disabling with the password turns it off and clears the field", async () => {
  mfaEnabled = true

  const harness = await render(screen())
  mounted = harness
  await waitFor(
    () => harness.text().includes("Two-factor authentication is enabled"),
    { label: "the enabled status" },
  )

  await act(async () => {
    passwordField(harness).props.onChangeText("secret-123")
  })
  mfaEnabled = false
  await press(harness, "Disable two-factor authentication")

  await waitFor(
    () => harness.text().includes("Two-factor authentication is not enabled"),
    { label: "the disabled status" },
  )
  assert.ok(harness.text().includes("Two-factor authentication disabled."), "the change is confirmed")
  assert.deepEqual(stub.requestsTo("POST", "/auth/mfa/disable")[0].body, { password: "secret-123" })
  assert.equal(
    harness.findAll((node) => node.props.accessibilityLabel === "Enter your password").length,
    0,
    "the password field is gone with the control that needed it",
  )
})

test("a refused disable keeps the second factor on", async () => {
  mfaEnabled = true
  stub.route("POST", "/auth/mfa/disable", () => ({
    status: 403,
    body: { detail: "Invalid password" },
  }))

  const harness = await render(screen())
  mounted = harness
  await waitFor(
    () => harness.text().includes("Two-factor authentication is enabled"),
    { label: "the enabled status" },
  )

  await act(async () => {
    passwordField(harness).props.onChangeText("wrong-password")
  })
  await press(harness, "Disable two-factor authentication")

  await waitFor(() => harness.text().includes("Invalid password"), { label: "the failure" })
  assert.ok(
    harness.text().includes("Two-factor authentication is enabled"),
    "a refused disable cannot claim MFA is off",
  )
  assert.equal(harness.text().includes("Two-factor authentication disabled."), false)
})

test("regenerating shows the new codes with the confirmation", async () => {
  mfaEnabled = true

  const harness = await render(screen())
  mounted = harness
  await waitFor(
    () => harness.text().includes("Two-factor authentication is enabled"),
    { label: "the enabled status" },
  )

  await press(harness, "Regenerate backup codes")

  await waitFor(() => harness.text().includes("Save your backup codes"), {
    label: "the new codes",
  })
  const text = harness.text()
  assert.ok(
    text.includes("Backup codes regenerated. Save them somewhere safe."),
    `the regeneration is confirmed:\n${text}`,
  )
  for (const code of NEW_CODES) assert.ok(text.includes(code), `new code ${code} is shown`)
  assert.equal(text.includes("AAAA-1111"), false, "the old codes are not shown")

  assert.equal(stub.requestsTo("POST", "/auth/mfa/backup-codes").length, 1)
  assert.equal(stub.requestsTo("PUT", "/auth/mfa/backup-codes").length, 0, "regeneration is a POST")
})
