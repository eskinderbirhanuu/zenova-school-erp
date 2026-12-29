/**
 * Behaviour tests for the partner strip (`PartnerStrip`, exported from
 * PartnerTicker.tsx). The strip must stay quiet: one partner at a time, a calm
 * cadence, pause on touch, stop in the background and under reduced motion,
 * hide while the keyboard is open, hide for a day when asked, never show for a
 * student by default, and open a partner website only after explicit https
 * confirmation.
 */
import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, press, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { kvGet } from "../services/kv.ts"
import { PARTNER_HIDE_FOR_MS, isPartnerStripHidden } from "../services/partners.ts"
import { PARTNER_FADE_MS, PARTNER_ROTATE_MS, PartnerStrip } from "./PartnerTicker.tsx"

const rn = (
  globalThis as unknown as {
    __zenovaRnTest: {
      reduceMotion: boolean
      fireKeyboard(kind: string): void
      fireAppState(state: string): void
      openedUrls?: string[]
    }
  }
).__zenovaRnTest

const partners = [
  { name: "Chapa", tagline: "Payment Gateway", description: "Pay school fees online.", url: "https://chapa.example" },
  { name: "Telebirr", tagline: "Mobile Money", url: "https://telebirr.example" },
  { name: "Awash Bank", tagline: "Banking Partner" },
]

let mounted: ScreenHarness | null = null

beforeEach(() => {
  resetMobileStore()
  rn.reduceMotion = false
  rn.openedUrls = []
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  rn.reduceMotion = false
})

async function sleep(ms: number): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
}

async function mountStrip(props: Partial<Parameters<typeof PartnerStrip>[0]> = {}): Promise<ScreenHarness> {
  const harness = await render(
    <I18nProvider>
      <PartnerStrip items={partners} {...props} />
    </I18nProvider>,
  )
  mounted = harness
  await waitFor(() => harness.text().includes("Partners"), { label: "partner strip to load prefs" })
  return harness
}

test("shows one partner at a time with the Partners disclosure label", async () => {
  const harness = await mountStrip()
  const text = harness.text()

  assert.ok(text.includes("Partners"), "always labelled as partners")
  assert.ok(text.includes("Chapa"))
  assert.ok(text.includes("Payment Gateway"))
  assert.equal(text.includes("Telebirr"), false, "only one partner is on screen")
  assert.equal(PARTNER_ROTATE_MS, 8000)
  assert.equal(PARTNER_FADE_MS, 500)
  assert.ok(
    harness.findAll((n) => n.props.accessibilityLabel === "Partners: Chapa").length === 1,
    "the strip is a labelled control",
  )
})

test("renders nothing when there are no partners", async () => {
  const harness = await render(
    <I18nProvider>
      <PartnerStrip items={[]} />
    </I18nProvider>,
  )
  mounted = harness
  await sleep(20)
  assert.equal(harness.text(), "")
})

test("rotates to the next partner on the cadence", async () => {
  const harness = await mountStrip({ rotateMs: 120, fadeMs: 1 })
  await sleep(160)
  await waitFor(() => harness.text().includes("Telebirr"), { label: "second partner" })
  assert.equal(harness.text().includes("Chapa"), false)
  assert.equal(harness.text().includes("Awash Bank"), false)
})

test("pauses while the user touches the strip and resumes on release", async () => {
  const harness = await mountStrip({ rotateMs: 60, fadeMs: 1 })
  const [main] = harness.findAll((n) => n.props.accessibilityLabel === "Partners: Chapa")

  await act(async () => {
    main.props.onPressIn?.()
  })
  await sleep(160)
  assert.ok(harness.text().includes("Chapa"), "holding the strip pauses rotation")

  await act(async () => {
    main.props.onPressOut?.()
  })
  await waitFor(() => harness.text().includes("Telebirr"), { label: "rotation resumes", timeoutMs: 1_500 })
})

test("reduced motion: no auto-rotation, the dots step the list instead", async () => {
  rn.reduceMotion = true
  const harness = await mountStrip({ rotateMs: 40, fadeMs: 1 })
  await sleep(160)
  assert.ok(harness.text().includes("Chapa"), "no rotation under reduced motion")

  const [dot] = harness.findAll((n) => n.props.accessibilityLabel === "Show partner 2")
  assert.equal(dot.props.accessibilityRole, "tab")
  await press(harness, "Show partner 2")
  await waitFor(() => harness.text().includes("Telebirr"), { label: "dot steps to second partner" })
})

test("stops when the app goes to the background and resumes when active", async () => {
  const harness = await mountStrip({ rotateMs: 200, fadeMs: 1 })
  await act(async () => {
    rn.fireAppState("background")
  })
  await sleep(320)
  assert.ok(harness.text().includes("Chapa"), "no rotation in the background")

  await act(async () => {
    rn.fireAppState("active")
  })
  await waitFor(() => harness.text().includes("Telebirr"), { label: "rotation resumes", timeoutMs: 1_500 })
})

test("hides while the keyboard is open and comes back after it closes", async () => {
  const harness = await mountStrip({ rotateMs: 5000 })
  await act(async () => {
    rn.fireKeyboard("show")
  })
  await waitFor(() => !harness.text().includes("Chapa"), { label: "strip hidden for keyboard" })

  await act(async () => {
    rn.fireKeyboard("hide")
  })
  await waitFor(() => harness.text().includes("Chapa"), { label: "strip back after keyboard" })
})

test("hide for today hides the strip and stores a 24-hour preference that expires", async () => {
  const harness = await mountStrip({ rotateMs: 5000 })
  const before = Date.now()
  await press(harness, "Hide for today")
  await waitFor(() => harness.text() === "", { label: "strip hidden" })

  const stored = Number(await kvGet("zenova.partners.hiddenUntil"))
  assert.ok(stored >= before + PARTNER_HIDE_FOR_MS, "hidden until tomorrow")
  assert.equal(isPartnerStripHidden(stored, before + 1000), true)
  assert.equal(isPartnerStripHidden(stored, stored + 1), false, "comes back after 24 h")

  await mounted?.unmount()
  mounted = null
  const again = await render(
    <I18nProvider>
      <PartnerStrip items={partners} rotateMs={5000} />
    </I18nProvider>,
  )
  mounted = again
  await sleep(40)
  assert.equal(again.text(), "", "still hidden on the next launch within 24 h")
})

test("tapping the strip opens the partner sheet; leaving needs a confirmation and opens only https", async () => {
  const harness = await mountStrip({ rotateMs: 5000 })
  await press(harness, "Partners: Chapa")
  await waitFor(() => harness.text().includes("Pay school fees online."), { label: "partner sheet" })
  assert.equal((rn.openedUrls ?? []).length, 0, "opening the sheet never opens a link")

  await press(harness, "Visit website")
  await waitFor(() => harness.text().includes("You are leaving ZENOVA"), { label: "leave confirmation" })
  assert.equal((rn.openedUrls ?? []).length, 0, "still nothing opened before confirming")

  await press(harness, "Visit website")
  assert.deepEqual(rn.openedUrls, ["https://chapa.example"])
})

test("a partner with a non-https link never offers Visit website", async () => {
  const harness = await mountStrip({
    items: [{ name: "Bad Link", url: "http://insecure.example" }],
    rotateMs: 5000,
  })
  await press(harness, "Partners: Bad Link")
  await waitFor(() => harness.text().includes("Bad Link"), { label: "sheet" })
  assert.equal(harness.text().includes("Visit website"), false)
})
