/**
 * Render tests for the redesigned sign-in screen.
 *
 * Pins the presentation contract: brand bar with the language switch, one card
 * with the email/employee toggle and 56-pt labelled fields, a readable disabled
 * primary button until both fields are filled, "Change school" as the single
 * quiet secondary action, and the partner strip pinned at the bottom.
 */
import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, press, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { setControlCenterUrlOverride } from "../config/app.ts"
import { themeFromBranding } from "../theme/colors.ts"
import LoginScreen from "./LoginScreen.tsx"

const theme = themeFromBranding({ primary_color: "#0B3D91" })
let mounted: ScreenHarness | null = null

beforeEach(() => {
  resetMobileStore()
  // No Control Center: the strip uses the bundled list, no network.
  setControlCenterUrlOverride("")
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  setControlCenterUrlOverride("")
})

async function mount(props: Partial<Parameters<typeof LoginScreen>[0]> = {}): Promise<ScreenHarness> {
  const harness = await render(
    <I18nProvider>
      <LoginScreen
        schoolUrl="https://omega.zenova.et"
        schoolName="Omega Academy"
        theme={theme}
        onSignedIn={() => {}}
        onMfaRequired={() => {}}
        onChangeSchool={() => {}}
        {...props}
      />
    </I18nProvider>,
  )
  mounted = harness
  return harness
}

async function typeInto(harness: ScreenHarness, label: string, value: string): Promise<void> {
  const [input] = harness.findAll((node) => node.type === "TextInput" && node.props.accessibilityLabel === label)
  if (!input) throw new Error(`No TextInput labelled "${label}"`)
  await act(async () => {
    input.props.onChangeText(value)
  })
}

function signInButtons(harness: ScreenHarness) {
  // The mode toggle group also carries the "Sign In" label; the button has role "button".
  return harness.findAll(
    (node) => node.props.accessibilityLabel === "Sign In" && node.props.accessibilityRole === "button",
  )
}

test("sign-in: brand bar with language switch, labelled fields, disabled primary, partner strip", async () => {
  const harness = await mount()
  await waitFor(() => harness.text().includes("Partners"), { label: "partner strip" })
  const text = harness.text()

  for (const copy of ["ZENOVA", "Sign In", "Use your school account to continue", "Email Address", "Password", "Change school", "Partners"]) {
    assert.ok(text.includes(copy), `missing "${copy}" in: ${text}`)
  }
  assert.equal(harness.findAll((node) => node.props.accessibilityLabel === "Language").length, 1)
  assert.equal(signInButtons(harness)[0].props.accessibilityState?.disabled, true)
})

test("the primary button enables only when both identifier and password are filled", async () => {
  const harness = await mount()
  await typeInto(harness, "Email Address", "parent@school.com")
  assert.equal(signInButtons(harness)[0].props.accessibilityState?.disabled, true)
  await typeInto(harness, "Password", "secret-pass")
  assert.notEqual(signInButtons(harness)[0].props.accessibilityState?.disabled, true)
})

test("the mode toggle switches the identifier field to Employee ID", async () => {
  const harness = await mount()
  await press(harness, "Employee ID")
  const [input] = harness.findAll((node) => node.type === "TextInput" && node.props.accessibilityLabel === "Employee ID")
  assert.ok(input, "the identifier field is now labelled Employee ID")
  assert.equal(input.props.placeholder, "ZNV-XXX-XXXX")
})

test("the password show/hide toggle and Change school work", async () => {
  let changed = 0
  const harness = await mount({ onChangeSchool: () => { changed += 1 } })
  await typeInto(harness, "Password", "secret-pass")
  const [before] = harness.findAll((node) => node.type === "TextInput" && node.props.accessibilityLabel === "Password")
  assert.equal(before.props.secureTextEntry, true)
  await press(harness, "Show")
  const [after] = harness.findAll((node) => node.type === "TextInput" && node.props.accessibilityLabel === "Password")
  assert.equal(after.props.secureTextEntry, false)

  await press(harness, "Change school")
  assert.equal(changed, 1)
})

test("the language switch translates the sign-in copy (am, om, ti, en)", async () => {
  const harness = await mount()
  await press(harness, "Language")
  await press(harness, "አማርኛ")
  assert.ok(harness.text().includes("በትምህርት ቤትዎ መለያ ይቀጥሉ"), harness.text())
  await press(harness, "ቋንቋ")
  await press(harness, "Afaan Oromoo")
  assert.ok(harness.text().includes("Herrega mana barumsaa keessaniin itti fufi"), harness.text())
  await press(harness, "Afaan")
  await press(harness, "ትግርኛ")
  assert.ok(harness.text().includes("ብሕሳብ ቤት ትምህርትኹም ቀጽሉ"), harness.text())
  await press(harness, "ቋንቋ")
  await press(harness, "English")
  assert.ok(harness.text().includes("Use your school account to continue"))
})
