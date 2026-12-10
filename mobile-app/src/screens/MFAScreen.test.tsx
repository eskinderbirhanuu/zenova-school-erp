/**
 * Render tests for the two-factor screens.
 *
 * `MFAScreen` has two jobs: finish a normal MFA login, and bootstrap MFA for a
 * fresh privileged account that has no session yet. The tests below drive both
 * phases through the real service calls against a fake backend, and check the
 * things a teacher would notice if they broke: the code requirement, what a
 * wrong code says, that the QR/secret come from the server, that the backup
 * codes appear exactly once, and that a completed login actually stores a
 * session (an "onVerified" that fires without one would strand the user).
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
  type BackendStub,
} from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { themeFromBranding } from "../theme/colors.ts"
import { getSessionSnapshot, setStoredSchoolUrl } from "../services/storage.ts"
import MFAScreen from "./MFAScreen.tsx"

const theme = themeFromBranding({ primary_color: "#0B3D91" })
const MFA_TOKEN = "mfa-token-1"
const OTPAUTH_URL =
  "otpauth://totp/ZENOVA:abel@school.test?secret=JBSWY3DPEHPK3PXP&issuer=ZENOVA"
const SECRET = "JBSWY3DPEHPK3PXP"
const BACKUP_CODES = [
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

/** A successful two-factor login: role in the body, session in the cookie. */
const LOGIN_SUCCESS = {
  body: { role_name: "TEACHER" },
  headers: { "set-cookie": "access_token=access-mfa-1; Path=/" },
}

let stub: BackendStub
let mounted: ScreenHarness | null = null

beforeEach(async () => {
  resetMobileStore()
  // The school is chosen before signing in; the session key alone is not enough
  // for the stored-session snapshot to resolve.
  await setStoredSchoolUrl(TEST_SCHOOL)
  stub = installBackendStub({
    "GET /auth/me": () => ({ body: { id: "user-1", role_name: "TEACHER" } }),
    "POST /auth/mfa/login": () => LOGIN_SUCCESS,
    "POST /auth/mfa/bootstrap/setup": () => ({
      body: { secret: SECRET, qr_code_url: OTPAUTH_URL },
    }),
    "POST /auth/mfa/bootstrap/verify": () => ({ body: { backup_codes: BACKUP_CODES } }),
  })
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
})

function screen(
  props: Partial<Parameters<typeof MFAScreen>[0]> = {},
) {
  return (
    <I18nProvider>
      <MFAScreen
        schoolUrl={TEST_SCHOOL}
        schoolName="Test Academy"
        mfaToken={MFA_TOKEN}
        setupRequired={false}
        theme={theme}
        onVerified={() => {}}
        onBack={() => {}}
        {...props}
      />
    </I18nProvider>
  )
}

/** The rendered code field (both phases label it the same way). */
function codeInput(harness: ScreenHarness) {
  const [input] = harness.findAll(
    (node) => node.type === "TextInput" && node.props.accessibilityLabel === "Verification code",
  )
  if (!input) throw new Error("no verification-code field is rendered")
  return input
}

/** Type into the code field the way a keypad would: one change event. */
async function enterCode(harness: ScreenHarness, value: string): Promise<void> {
  const input = codeInput(harness)
  await act(async () => {
    input.props.onChangeText(value)
  })
}

function control(harness: ScreenHarness, label: string) {
  const [found] = harness.findAll((node) => node.props.accessibilityLabel === label)
  if (!found) throw new Error(`No control labelled "${label}" in the rendered screen`)
  return found
}

// ---------------------------------------------------------------------------
// Verifying an existing second factor
// ---------------------------------------------------------------------------

test("the code screen explains where the code comes from", async () => {
  const harness = await render(screen())
  mounted = harness

  const text = harness.text()
  assert.ok(text.includes("ZENOVA"), "the brand is shown")
  assert.ok(text.includes("Test Academy"), "so is the school being signed in to")
  assert.ok(text.includes("Verification code"), text)
  assert.ok(text.includes("Enter the 6-digit code from your authenticator app."), text)
  assert.equal(text.includes("Set up two-factor authentication"), false, "no setup is offered")

  assert.equal(codeInput(harness).props.maxLength, 6)
  assert.equal(codeInput(harness).props.keyboardType, "number-pad")
})

test("a short code cannot be submitted", async () => {
  const harness = await render(screen())
  mounted = harness

  await enterCode(harness, "123")

  assert.equal(control(harness, "Verify").props.disabled, true, "the button is visibly disabled")

  await press(harness, "Verify")

  assert.equal(stub.requestsTo("POST", "/auth/mfa/login").length, 0, "nothing is sent for 3 digits")
  assert.equal(harness.text().includes("Invalid code. Please try again."), false)
})

test("the right code finishes the login and stores a session", async () => {
  const verified: (string | null)[] = []
  const harness = await render(screen({ onVerified: (role) => { verified.push(role) } }))
  mounted = harness

  await enterCode(harness, "123456")
  assert.equal(control(harness, "Verify").props.disabled, false, "6 digits enable the button")

  await press(harness, "Verify")

  await waitFor(() => verified.length === 1, { label: "the verified callback" })
  const [request] = stub.requestsTo("POST", "/auth/mfa/login")
  assert.deepEqual(request.body, { mfa_token: MFA_TOKEN, mfa_code: "123456" })
  assert.deepEqual(verified, ["TEACHER"], "the role comes back to the app")

  const session = await getSessionSnapshot(TEST_SCHOOL)
  assert.equal(session?.accessToken, "access-mfa-1", "the cookie token is stored")
  assert.equal(session?.scope?.roleName, "TEACHER")
})

test("a wrong code is explained and nothing is signed in", async () => {
  stub.route("POST", "/auth/mfa/login", () => ({
    status: 401,
    body: { detail: "Invalid MFA code" },
  }))

  let verified = 0
  const harness = await render(screen({ onVerified: () => { verified += 1 } }))
  mounted = harness

  await enterCode(harness, "000000")
  await press(harness, "Verify")

  await waitFor(() => harness.text().includes("Invalid code. Please try again."), {
    label: "the error message",
  })
  assert.equal(verified, 0, "a refused code does not complete the login")
  assert.equal(await getSessionSnapshot(TEST_SCHOOL), null, "and stores no session")
  assert.equal((await getSessionSnapshot(TEST_SCHOOL))?.accessToken, undefined)
})

test("the code field keeps only digits and caps at six", async () => {
  const harness = await render(screen())
  mounted = harness

  await enterCode(harness, "12a34b5678")

  assert.equal(codeInput(harness).props.value, "123456", "letters are dropped and the extras ignored")

  await press(harness, "Verify")
  await waitFor(() => stub.requestsTo("POST", "/auth/mfa/login").length === 1, {
    label: "the sanitised code",
  })
  const [request] = stub.requestsTo("POST", "/auth/mfa/login")
  assert.deepEqual(request.body, { mfa_token: MFA_TOKEN, mfa_code: "123456" })
})

test("back to sign in leaves the pending login untouched", async () => {
  let back = 0
  const harness = await render(screen({ onBack: () => { back += 1 } }))
  mounted = harness

  await enterCode(harness, "123456")
  await press(harness, "Back to sign in")

  assert.equal(back, 1)
  assert.equal(stub.requestsTo("POST", "/auth/mfa/login").length, 0)
})

// ---------------------------------------------------------------------------
// Bootstrapping MFA for a fresh account
// ---------------------------------------------------------------------------

test("setup explains itself before it asks for anything", async () => {
  const harness = await render(screen({ setupRequired: true }))
  mounted = harness

  const text = harness.text()
  assert.ok(text.includes("Set up two-factor authentication"), text)
  assert.ok(text.includes("Scan this code with your authenticator app"), text)

  const [qr] = harness.findAll((node) => node.type === "QRCode")
  assert.equal(qr, undefined, "no QR code until the server issues a secret")
  assert.equal(stub.requestsTo("POST", "/auth/mfa/bootstrap/setup").length, 0)
})

test("starting setup shows the QR code and the manual secret", async () => {
  const harness = await render(screen({ setupRequired: true }))
  mounted = harness

  await press(harness, "Scan QR code")

  await waitFor(() => harness.findAll((node) => node.type === "QRCode").length === 1, {
    label: "the provisioning QR code",
  })
  const [qr] = harness.findAll((node) => node.type === "QRCode")
  assert.equal(qr.props.value, OTPAUTH_URL, "the QR encodes the server's provisioning URI")
  assert.equal(qr.props.size, 176)

  const text = harness.text()
  assert.ok(text.includes("or enter this secret manually"), text)
  assert.ok(text.includes(SECRET), "the secret is readable for manual entry")
  assert.equal(control(harness, "Finish setup").props.disabled, true, "a code is still required")

  const [request] = stub.requestsTo("POST", "/auth/mfa/bootstrap/setup")
  assert.deepEqual(request.body, { mfa_token: MFA_TOKEN })
})

test("a refused setup shows the server's reason and stays on the first step", async () => {
  stub.route("POST", "/auth/mfa/bootstrap/setup", () => ({
    status: 400,
    body: { detail: "Two-factor is already enabled for this account" },
  }))

  const harness = await render(screen({ setupRequired: true }))
  mounted = harness

  await press(harness, "Scan QR code")

  await waitFor(
    () => harness.text().includes("Two-factor is already enabled for this account"),
    { label: "the refusal" },
  )
  assert.equal(harness.findAll((node) => node.type === "QRCode").length, 0)
})

test("a confirmed code reveals the backup codes exactly as issued", async () => {
  const harness = await render(screen({ setupRequired: true }))
  mounted = harness

  await press(harness, "Scan QR code")
  await waitFor(() => harness.text().includes(SECRET), { label: "the secret" })

  await enterCode(harness, "123456")
  await press(harness, "Finish setup")

  await waitFor(() => harness.text().includes("Save your backup codes"), {
    label: "the backup codes",
  })
  const text = harness.text()
  for (const code of BACKUP_CODES) {
    assert.ok(text.includes(code), `backup code ${code} is shown:\n${text}`)
  }
  assert.equal(text.includes("Finish setup"), false, "the setup steps are gone")

  const [request] = stub.requestsTo("POST", "/auth/mfa/bootstrap/verify")
  assert.deepEqual(request.body, { mfa_token: MFA_TOKEN, code: "123456" })
  assert.equal(stub.requestsTo("POST", "/auth/mfa/login").length, 0, "setup alone signs nobody in")
})

test("a wrong confirmation code keeps the setup step open", async () => {
  stub.route("POST", "/auth/mfa/bootstrap/verify", () => ({
    status: 401,
    body: { detail: "Invalid code" },
  }))

  const harness = await render(screen({ setupRequired: true }))
  mounted = harness

  await press(harness, "Scan QR code")
  await waitFor(() => harness.text().includes(SECRET), { label: "the secret" })

  await enterCode(harness, "999999")
  await press(harness, "Finish setup")

  await waitFor(() => harness.text().includes("Invalid code. Please try again."), {
    label: "the error message",
  })
  assert.equal(harness.text().includes("Save your backup codes"), false, "no codes are revealed")
  assert.ok(harness.text().includes(SECRET), "the secret stays visible so setup can be retried")
})

test("Done completes the login with the confirmed code", async () => {
  const verified: (string | null)[] = []
  const harness = await render(
    screen({ setupRequired: true, onVerified: (role) => { verified.push(role) } }),
  )
  mounted = harness

  await press(harness, "Scan QR code")
  await waitFor(() => harness.text().includes(SECRET), { label: "the secret" })
  await enterCode(harness, "123456")
  await press(harness, "Finish setup")
  await waitFor(() => harness.text().includes("Save your backup codes"), {
    label: "the backup codes",
  })

  await press(harness, "Done")

  await waitFor(() => verified.length === 1, { label: "the verified callback" })
  const [request] = stub.requestsTo("POST", "/auth/mfa/login")
  assert.deepEqual(request.body, { mfa_token: MFA_TOKEN, mfa_code: "123456" }, "the confirmed code signs in")
  assert.deepEqual(verified, ["TEACHER"])
  assert.equal((await getSessionSnapshot(TEST_SCHOOL))?.accessToken, "access-mfa-1")
})
