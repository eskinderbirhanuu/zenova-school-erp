/**
 * Behaviour tests for the partner strip (`PartnerStrip`, exported from
 * PartnerTicker.tsx). The strip must stay quiet: one small "Partners" label, a
 * slow right-to-left logo band, pause on touch, stop in the background and off
 * entirely under reduced motion (static partner + dots instead), hide while the
 * keyboard is open, hide for a day when asked, never show for a student by
 * default, and open a partner website only after explicit https confirmation.
 */
import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, press, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { kvGet } from "../services/kv.ts"
import { PARTNER_HIDE_FOR_MS, isPartnerStripHidden } from "../services/partners.ts"
import { PARTNER_ROTATE_MS, PartnerStrip } from "./PartnerTicker.tsx"

interface AnimationEntry {
  kind: string
  toValue?: number
  duration?: number
}

const rn = (
  globalThis as unknown as {
    __zenovaRnTest: {
      reduceMotion: boolean
      fireKeyboard(kind: string): void
      fireAppState(state: string): void
      openedUrls?: string[]
      animationLog?: AnimationEntry[]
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
  rn.animationLog = []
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

async function measureTrack(harness: ScreenHarness, width = 240): Promise<void> {
  const [track] = harness.findAll((node) => node.props.testID === "partner-marquee-set")
  assert.ok(track, "the marquee track is on screen")
  await act(async () => {
    track.props.onLayout?.({ nativeEvent: { layout: { width, height: 56 } } })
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

test("shows the Partners label and each partner once as a tappable logo tile", async () => {
  const harness = await mountStrip()
  const text = harness.text()

  assert.ok(text.includes("Partners"), "always labelled as partners")
  assert.ok(text.includes("Chapa"), "a partner without a logo shows its name next to the monogram")
  assert.ok(text.includes("Telebirr"))
  assert.ok(text.includes("Awash Bank"))
  assert.equal(PARTNER_ROTATE_MS, 26000)
  assert.equal(
    harness.findAll((node) => node.props.accessibilityLabel === "Partners: Chapa").length,
    1,
    "the repeat copy is visual only — one accessible control per partner",
  )
  assert.ok(harness.findAll((node) => node.props.testID === "partner-marquee").length === 1)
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

test("the logo band scrolls right to left only after its width is measured", async () => {
  const harness = await mountStrip({ rotateMs: 4000 })
  assert.equal((rn.animationLog ?? []).length, 0, "no motion before the track is measured")

  await measureTrack(harness, 260)
  await waitFor(() => (rn.animationLog ?? []).some((entry) => entry.kind === "loop-start"), {
    label: "marquee loop started",
  })
  const timing = (rn.animationLog ?? []).find((entry) => entry.kind === "timing-start")
  assert.ok(timing, "the band is animated")
  assert.equal(timing.toValue, -260, "it travels exactly one copy of the logo band to the left")
  assert.equal(timing.duration, 4000)
})

test("pauses while the user touches the band and resumes on release", async () => {
  const harness = await mountStrip({ rotateMs: 4000 })
  await measureTrack(harness, 260)
  await waitFor(() => (rn.animationLog ?? []).some((entry) => entry.kind === "loop-start"), {
    label: "marquee loop started",
  })

  const [tile] = harness.findAll((node) => node.props.accessibilityLabel === "Partners: Chapa")
  await act(async () => {
    tile.props.onPressIn?.()
  })
  await waitFor(() => (rn.animationLog ?? []).some((entry) => entry.kind === "loop-stop"), {
    label: "loop stopped while touched",
  })

  const before = (rn.animationLog ?? []).filter((entry) => entry.kind === "loop-start").length
  await act(async () => {
    tile.props.onPressOut?.()
  })
  await waitFor(
    () => (rn.animationLog ?? []).filter((entry) => entry.kind === "loop-start").length > before,
    { label: "loop resumes after release" },
  )
})

test("reduced motion: no scrolling band, the partner is static and the dots step the list", async () => {
  rn.reduceMotion = true
  const harness = await mountStrip({ rotateMs: 40 })

  assert.equal(harness.findAll((node) => node.props.testID === "partner-marquee").length, 0, "no marquee track")
  assert.equal((rn.animationLog ?? []).length, 0, "no animation at all")
  assert.ok(harness.text().includes("Chapa"))
  assert.equal(harness.text().includes("Telebirr"), false, "one partner at a time")

  const [dot] = harness.findAll((node) => node.props.accessibilityLabel === "Show partner 2")
  assert.equal(dot.props.accessibilityRole, "tab")
  await press(harness, "Show partner 2")
  await waitFor(() => harness.text().includes("Telebirr"), { label: "dot steps to second partner" })
})

test("stops when the app goes to the background and resumes when active", async () => {
  const harness = await mountStrip({ rotateMs: 4000 })
  await measureTrack(harness, 260)
  await waitFor(() => (rn.animationLog ?? []).some((entry) => entry.kind === "loop-start"), {
    label: "marquee loop started",
  })

  await act(async () => {
    rn.fireAppState("background")
  })
  await waitFor(() => (rn.animationLog ?? []).some((entry) => entry.kind === "loop-stop"), {
    label: "loop stopped in the background",
  })

  const before = (rn.animationLog ?? []).filter((entry) => entry.kind === "loop-start").length
  await act(async () => {
    rn.fireAppState("active")
  })
  await waitFor(
    () => (rn.animationLog ?? []).filter((entry) => entry.kind === "loop-start").length > before,
    { label: "loop resumes when active" },
  )
})

test("hides while the keyboard is open and comes back after it closes", async () => {
  const harness = await mountStrip({ rotateMs: 5000 })
  await measureTrack(harness, 260)
  await act(async () => {
    rn.fireKeyboard("show")
  })
  await waitFor(() => harness.text() === "", { label: "strip hidden for keyboard" })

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

test("tapping a logo opens its sheet; leaving needs a confirmation and opens only https", async () => {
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
