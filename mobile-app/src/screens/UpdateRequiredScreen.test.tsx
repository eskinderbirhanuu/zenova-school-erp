import { afterEach, test } from "node:test"
import assert from "node:assert/strict"

import { press, render, textOf, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { I18nProvider } from "../i18n"
import { APP_VERSION } from "../config/app.ts"
import { themeFromBranding } from "../theme/colors.ts"
import UpdateRequiredScreen from "./UpdateRequiredScreen.tsx"

const BRAND = "#0B3D91"
const theme = themeFromBranding({ primary_color: BRAND, tagline: "Learn well" })

const UPDATE_REQUIRED =
  "This version of ZENOVA is no longer supported. Please update the app to continue."
const MAINTENANCE = "ZENOVA is undergoing maintenance. Please try again later."

let mounted: ScreenHarness | null = null
afterEach(async () => {
  await mounted?.unmount()
  mounted = null
})

/** The screen, inside the provider it reads its copy from. */
function screen(props: { maintenance: boolean; message?: string }) {
  return (
    <I18nProvider>
      <UpdateRequiredScreen theme={theme} maintenance={props.maintenance} message={props.message ?? ""} />
    </I18nProvider>
  )
}

/** Count occurrences of a phrase in the rendered copy. */
function occurrences(text: string, phrase: string): number {
  return text.split(phrase).length - 1
}

/** Does any of this node's style entries (arrays included) set `backgroundColor`? */
function paintsBackground(style: unknown, colour: string): boolean {
  if (!style) return false
  if (Array.isArray(style)) return style.some((entry) => paintsBackground(entry, colour))
  if (typeof style !== "object") return false
  return (style as { backgroundColor?: string }).backgroundColor === colour
}

test("an outdated app says so and shows the version it is running", async () => {
  const harness = await render(screen({ maintenance: false }))
  mounted = harness

  const text = harness.text()
  assert.match(text, /Update required/)
  assert.ok(text.includes(UPDATE_REQUIRED), `missing the update copy:\n${text}`)
  assert.equal(occurrences(text, MAINTENANCE), 0, "maintenance copy has no business here")

  // The version line is its own Text node (`Version: 1.0.0` with the value interpolated).
  const versionLine = harness.findAll(
    (node) => node.type === "Text" && textOf(node).includes(APP_VERSION),
  )
  assert.equal(versionLine.length, 1, `the running version must be shown once:\n${text}`)
  assert.match(textOf(versionLine[0]), /Version/)
})

test("maintenance mode shows the operator's own message instead of the update notice", async () => {
  const harness = await render(screen({ maintenance: true, message: "Back at 10:00 after the power cut." }))
  mounted = harness

  const text = harness.text()
  assert.ok(text.includes("Back at 10:00 after the power cut."), `operator message was dropped:\n${text}`)
  assert.equal(occurrences(text, UPDATE_REQUIRED), 0, "an old build is not the problem here")
})

test("maintenance mode without a message falls back to the standard notice", async () => {
  const harness = await render(screen({ maintenance: true, message: "" }))
  mounted = harness

  // The heading and the body both read `maintenanceMode`.
  assert.equal(occurrences(harness.text(), MAINTENANCE), 2, harness.text())
})

test("a custom message is ignored unless the school is in maintenance", async () => {
  const harness = await render(screen({ maintenance: false, message: "Custom copy" }))
  mounted = harness

  assert.equal(occurrences(harness.text(), "Custom copy"), 0)
})

test("the card is painted on the school's brand colour", async () => {
  const harness = await render(screen({ maintenance: false }))
  mounted = harness

  const painted = harness.findAll((node) => paintsBackground(node.props.style, BRAND))
  assert.ok(painted.length >= 1, "the screen must use the school's theme, not a fixed colour")
  assert.ok(
    harness.findAll((node) => node.type === "Text").length >= 3,
    "the title, body and version are all rendered as text",
  )
})

test("maintenance offers Try again when the app can re-check, and the outdated build offers Update app", async () => {
  let retries = 0
  let updates = 0
  const maintenance = await render(
    <I18nProvider>
      <UpdateRequiredScreen theme={theme} maintenance message="" onRetry={() => { retries += 1 }} />
    </I18nProvider>,
  )
  mounted = maintenance
  await press(maintenance, "Try again")
  assert.equal(retries, 1)
  assert.equal(maintenance.text().includes("Update app"), false)

  await maintenance.unmount()
  mounted = null

  const outdated = await render(
    <I18nProvider>
      <UpdateRequiredScreen theme={theme} maintenance={false} message="" onUpdate={() => { updates += 1 }} />
    </I18nProvider>,
  )
  mounted = outdated
  await press(outdated, "Update app")
  assert.equal(updates, 1)
  assert.equal(outdated.text().includes("Try again"), false)
})
