/**
 * Render tests for the signed-in home screen.
 *
 * The home screen is the app's front door after sign-in, so it has to answer one
 * question fast: "what do I do next?" These tests pin the hierarchy that makes
 * that possible — a single hero destination drawn from the role's own grid, the
 * remaining actions grouped under a section label, and the role's deep shortcuts
 * (the teacher scanner) still one tap away.
 */
import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { press, render, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { themeFromBranding } from "../theme/colors.ts"
import HomeScreen from "./HomeScreen.tsx"

const theme = themeFromBranding({ primary_color: "#0B3D91" })

let mounted: ScreenHarness | null = null

beforeEach(() => {
  resetMobileStore()
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
})

function screen(
  roleName: string | null,
  props: Partial<Parameters<typeof HomeScreen>[0]> = {},
) {
  return (
    <I18nProvider>
      <HomeScreen
        schoolName="Test Academy"
        roleName={roleName}
        theme={theme}
        onSignOut={() => {}}
        onChangeSchool={() => {}}
        onOpenPortal={() => {}}
        {...props}
      />
    </I18nProvider>
  )
}

test("a parent sees one obvious next step instead of an undifferentiated wall of tiles", async () => {
  const harness = await render(screen("PARENT"))
  mounted = harness

  const text = harness.text()
  assert.ok(text.includes("Test Academy"), "the school is named")
  assert.ok(text.includes("Parent"), "and so is the signed-in role")
  assert.ok(text.includes("Start here"), text)
  assert.ok(text.includes("Children"), "the role's first action leads the screen")
  assert.ok(text.includes("More actions"), text)
  assert.equal(
    (text.match(/\bOpen\b/g) ?? []).length,
    1,
    `only the hero explains that it opens:\n${text}`,
  )
})

test("the hero card opens the role's primary portal", async () => {
  const opened: string[] = []
  const harness = await render(
    screen("PARENT", { onOpenPortal: (portal) => { opened.push(portal) } }),
  )
  mounted = harness

  await press(harness, "Children")

  assert.deepEqual(opened, ["parent"])
})

test("a teacher's scanner shortcut stays one tap away and asks for the scanner", async () => {
  const calls: Array<[string, boolean | undefined]> = []
  const harness = await render(
    screen("TEACHER", {
      onOpenPortal: (portal, scan) => { calls.push([portal, scan]) },
    }),
  )
  mounted = harness

  await press(harness, "Scan QR code")

  assert.deepEqual(calls, [["teacher", true]], "the scan flag reaches the portal")
})

test("a staff role gets an explanation and only the portal it may open", async () => {
  const opened: string[] = []
  const harness = await render(
    screen("REGISTRAR", { onOpenPortal: (portal) => { opened.push(portal) } }),
  )
  mounted = harness

  const text = harness.text()
  assert.ok(text.includes("This app is for teachers, parents and students"), text)
  assert.equal(text.includes("Start here"), false, "no role grid is offered")
  assert.equal(text.includes("More actions"), false)

  await press(harness, "Announcements")
  assert.deepEqual(opened, ["announcements"])
})
