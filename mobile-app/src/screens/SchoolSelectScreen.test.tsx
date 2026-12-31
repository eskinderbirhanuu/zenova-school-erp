/**
 * Render tests for the redesigned first screen.
 *
 * They pin the behaviour the screen must keep (resolve by ID, lock message,
 * inline errors, search, manual address, Control Center URL, staff entry) and
 * the presentation contract from the brief: one primary path, a language
 * switch, technical options behind "Advanced settings", a school QR scanner,
 * and the partner strip pinned at the bottom.
 */
import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, press, render, textOf, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { installBackendStub, resetMobileStore, type BackendStub } from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { setControlCenterUrlOverride } from "../config/app.ts"
import SchoolSelectScreen from "./SchoolSelectScreen.tsx"

const SCHOOL = {
  name: "Omega Academy",
  domain: "omega.zenova.et",
  code: "omega",
  api_url: "https://omega.zenova.et",
  branding: { primary_color: "#0B3D91" },
  features: {},
  license_status: "active",
  locked: false,
}

const cameraTest = (globalThis as unknown as { __zenovaCameraTest?: { reset(): void } }).__zenovaCameraTest

let stub: BackendStub
let mounted: ScreenHarness | null = null

beforeEach(() => {
  resetMobileStore()
  setControlCenterUrlOverride("https://cc.test")
  cameraTest?.reset?.()
  stub = installBackendStub({
    "GET /public/partners": () => ({
      body: { partners: [{ name: "Chapa", tagline: "Payment Gateway" }], show_to_students: false },
    }),
    "POST /public/schools/resolve": (request) => {
      const body = (request.body ?? {}) as { code?: string }
      const code = String(body.code ?? "").toLowerCase()
      if (code === "omega" || code === "omega.zenova.et") return { body: { found: true, school: SCHOOL } }
      if (code === "locked") {
        return {
          body: {
            found: true,
            school: { ...SCHOOL, code: "locked", locked: true, lock_message: "Licence suspended by the operator." },
          },
        }
      }
      return { body: { found: false, kind: "not_found" } }
    },
    "GET /public/schools": () => ({
      body: { schools: [{ name: "Omega Academy", domain: "omega.zenova.et", code: "omega" }] },
    }),
  })
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  stub.restore()
  setControlCenterUrlOverride("")
})

async function mount(
  props: Partial<Parameters<typeof SchoolSelectScreen>[0]> = {},
): Promise<ScreenHarness> {
  const harness = await render(
    <I18nProvider>
      <SchoolSelectScreen onSelect={() => {}} onSelectResolved={() => {}} onStaffSignIn={() => {}} {...props} />
    </I18nProvider>,
  )
  mounted = harness
  return harness
}

async function typeInto(harness: ScreenHarness, label: string, value: string): Promise<void> {
  const [input] = harness.findAll(
    (node) => node.type === "TextInput" && node.props.accessibilityLabel === label,
  )
  if (!input) throw new Error(`No TextInput labelled "${label}"`)
  await act(async () => {
    input.props.onChangeText(value)
  })
}

function continueButtons(harness: ScreenHarness) {
  return harness.findAll((node) => node.props.accessibilityLabel === "Continue")
}

test("first screen: one primary path, language switch, partner strip, no jargon on the main path", async () => {
  const harness = await mount()
  await waitFor(() => harness.text().includes("Chapa"), { label: "partner strip" })
  const text = harness.text()

  for (const copy of [
    "ZENOVA",
    "Find your school",
    "Enter the code your school gave you, or scan its QR code.",
    "School code",
    "Continue",
    "Scan QR code",
    "Search by school name",
    "Advanced settings",
    "ZENOVA Staff",
    "Partners",
  ]) {
    assert.ok(text.includes(copy), `missing "${copy}" in: ${text}`)
  }
  for (const hidden of ["Local server address", "Control Center URL", "or enter your school address manually", "Resolve school"]) {
    assert.equal(text.includes(hidden), false, `"${hidden}" must not sit on the main path`)
  }
  assert.equal(harness.findAll((node) => node.props.accessibilityLabel === "Language").length, 1)
})

test("Continue is disabled until a code is typed, then resolves through the existing flow", async () => {
  const resolved: Array<{ code: string }> = []
  const harness = await mount({ onSelectResolved: (school) => { resolved.push(school) } })

  assert.equal(continueButtons(harness)[0].props.accessibilityState?.disabled, true)
  await typeInto(harness, "School code", "omega")
  assert.notEqual(continueButtons(harness)[0].props.accessibilityState?.disabled, true)

  await press(harness, "Continue")
  await waitFor(() => resolved.length === 1, { label: "resolved school" })
  assert.equal(resolved[0].code, "omega")
  const call = stub.requests.find((r) => r.method === "POST" && r.path === "/public/schools/resolve")
  assert.deepEqual(call?.body, { code: "omega" })
})

test("a locked school shows the operator's message and does not continue", async () => {
  const resolved: unknown[] = []
  const harness = await mount({ onSelectResolved: (school) => { resolved.push(school) } })
  await typeInto(harness, "School code", "locked")
  await press(harness, "Continue")
  await waitFor(() => harness.text().includes("Licence suspended by the operator."), { label: "lock message" })
  assert.equal(resolved.length, 0)
})

test("an unknown code shows the plain error under the field and keeps the typed code", async () => {
  const harness = await mount()
  await typeInto(harness, "School code", "nope")
  await press(harness, "Continue")
  await waitFor(() => harness.findAll((node) => node.props.role === "alert").length > 0, { label: "error" })

  const [alert] = harness.findAll((node) => node.props.role === "alert")
  const alertText = textOf(alert)
  assert.ok(alertText.toLowerCase().includes("not found"), alertText)
  const [input] = harness.findAll((node) => node.type === "TextInput" && node.props.accessibilityLabel === "School code")
  assert.equal(input.props.value, "nope")
})

test("scanning a school QR code resolves the school", async () => {
  const resolved: Array<{ code: string }> = []
  const harness = await mount({ onSelectResolved: (school) => { resolved.push(school) } })

  await press(harness, "Scan QR code")
  await waitFor(() => harness.findAll((node) => node.type === "CameraView").length === 1, { label: "scanner" })
  assert.ok(harness.text().includes("Scan school QR code"))

  const [camera] = harness.findAll((node) => node.type === "CameraView")
  await act(async () => {
    camera.props.onBarcodeScanned({ data: "zenova://school/omega" })
  })
  await waitFor(() => resolved.length === 1, { label: "resolve from QR" })
  assert.equal(resolved[0].code, "omega")
  assert.equal(harness.findAll((node) => node.type === "CameraView").length, 0, "scanner closes after a valid scan")
})

test("a QR that is not a school code shows a plain error and keeps the scanner open", async () => {
  const resolved: unknown[] = []
  const harness = await mount({ onSelectResolved: (school) => { resolved.push(school) } })
  await press(harness, "Scan QR code")
  await waitFor(() => harness.findAll((node) => node.type === "CameraView").length === 1, { label: "scanner" })

  const [camera] = harness.findAll((node) => node.type === "CameraView")
  await act(async () => {
    camera.props.onBarcodeScanned({ data: "not a school code!" })
  })
  await waitFor(() => harness.text().includes("This is not a ZENOVA school QR code."), { label: "invalid QR error" })
  assert.equal(harness.findAll((node) => node.type === "CameraView").length, 1)
  assert.equal(resolved.length, 0)
})

test("advanced settings live in a bottom sheet: manual address continues from there", async () => {
  const selected: Array<[string, string]> = []
  const harness = await mount({ onSelect: (url, name) => { selected.push([url, name]) } })
  assert.equal(harness.text().includes("Local server address"), false)

  await press(harness, "Advanced settings")
  await waitFor(() => harness.text().includes("Local server address"), { label: "sheet open" })
  assert.ok(harness.text().includes("Control Center URL"))
  assert.ok(harness.text().includes("School address"))

  await typeInto(harness, "School address", "eta.zenova.et")
  const continues = continueButtons(harness)
  assert.ok(continues.length >= 2, "the sheet has its own Continue")
  await act(async () => {
    await continues[continues.length - 1].props.onPress?.()
  })
  assert.deepEqual(selected, [["https://eta.zenova.et", "eta.zenova.et"]])
})

test("staff entry opens the ZENOVA staff sign-in", async () => {
  let staffCalls = 0
  const harness = await mount({ onStaffSignIn: () => { staffCalls += 1 } })
  await press(harness, "ZENOVA Staff")
  assert.equal(staffCalls, 1)
})

test("the language switch changes the first screen copy (am, om, ti, back to en)", async () => {
  const harness = await mount()
  await press(harness, "Language")
  await press(harness, "አማርኛ")
  assert.ok(harness.text().includes("ትምህርት ቤትዎን ያግኙ"), harness.text())
  await press(harness, "ቋንቋ")
  await press(harness, "Afaan Oromoo")
  assert.ok(harness.text().includes("Mana barumsaa kee barbaadi"), harness.text())
  await press(harness, "Afaan")
  await press(harness, "ትግርኛ")
  assert.ok(harness.text().includes("ቤት ትምህርትኻ ርኸብ"), harness.text())
  await press(harness, "ቋንቋ")
  await press(harness, "English")
  assert.ok(harness.text().includes("Find your school"))
})

test("search is a collapsed row that expands to results and picks a school", async () => {
  const selected: Array<[string, string]> = []
  const harness = await mount({ onSelect: (url, name) => { selected.push([url, name]) } })
  assert.equal(harness.findAll((node) => node.type === "TextInput").length, 1, "only the school code input up front")

  await press(harness, "Search by school name")
  await waitFor(
    () => harness.findAll((node) => node.type === "TextInput" && node.props.accessibilityLabel === "Search by school name").length === 1,
    { label: "search field" },
  )
  await typeInto(harness, "Search by school name", "omega")
  await waitFor(() => harness.text().includes("Omega Academy"), { label: "search result", timeoutMs: 3_000 })

  await press(harness, "Use this school: Omega Academy")
  assert.deepEqual(selected, [["https://omega.zenova.et", "Omega Academy"]])
})

test("the search screen shows its count and note, and Back returns to the first screen", async () => {
  const harness = await mount()
  await press(harness, "Search by school name")
  await typeInto(harness, "Search by school name", "omega")
  await waitFor(() => harness.text().includes("Omega Academy"), { label: "search result", timeoutMs: 3_000 })

  const text = harness.text()
  assert.ok(text.includes("1 schools"), `the result count is shown:\n${text}`)
  assert.ok(text.includes("Only schools that use ZENOVA are listed."), text)

  await press(harness, "Back")
  await waitFor(() => harness.text().includes("Find your school"), { label: "the first screen again" })
  assert.equal(harness.text().includes("Only schools that use ZENOVA are listed."), false)
})

test("the scanner offers Enter code instead, which closes the camera", async () => {
  const harness = await mount()
  await press(harness, "Scan QR code")
  await waitFor(() => harness.findAll((node) => node.type === "CameraView").length === 1, { label: "scanner" })

  await press(harness, "Enter code instead")
  assert.equal(harness.findAll((node) => node.type === "CameraView").length, 0)
})
