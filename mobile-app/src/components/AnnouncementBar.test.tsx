/**
 * Behaviour tests for ZENOVA's own announcement bar (`AnnouncementBar`).
 * It is the quiet sibling of the partner strip: one short line, no motion,
 * only where the strip may show, hidden while typing, "Hide" lasts 24 hours,
 * and nothing renders when no announcement is configured.
 */
import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, press, render, waitFor, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import { kvGet } from "../services/kv.ts"
import { normalizeAnnouncement, type AnnouncementConfig } from "../services/config.ts"
import { AnnouncementBar, ANNOUNCEMENT_HIDE_FOR_MS, ANNOUNCEMENT_HIDE_KEY } from "./AnnouncementBar.tsx"
import { LanguageSwitch } from "./ui/language-switch.tsx"

const rn = (
  globalThis as unknown as {
    __zenovaRnTest: {
      fireKeyboard(kind: string): void
    }
  }
).__zenovaRnTest

const ON: AnnouncementConfig = normalizeAnnouncement({
  enabled: true,
  text: {
    en: "Welcome to ZENOVA",
    am: "እንኳን ደህና መጡ ወደ ዜኖቫ",
    om: "Baga nagaan gara ZENOVA dhuftan",
    ti: "እንቋዕ ናብ ZENOVA ደሓን መጻእኩም",
  },
})

let mounted: ScreenHarness | null = null

beforeEach(() => {
  resetMobileStore()
})

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
})

async function mountBar(announcement: AnnouncementConfig | null = ON, visible = true): Promise<ScreenHarness> {
  const harness = await render(
    <I18nProvider>
      <AnnouncementBar announcement={announcement} visible={visible} />
    </I18nProvider>,
  )
  mounted = harness
  return harness
}

test("shows the ZENOVA badge, the message and the hide control", async () => {
  const harness = await mountBar()
  await waitFor(() => harness.text().includes("Welcome to ZENOVA"), { label: "announcement text" })
  const text = harness.text()
  assert.ok(text.includes("ZENOVA"))
  assert.equal(harness.findAll((n) => n.props.accessibilityLabel === "Hide for today").length, 1)
  assert.equal(harness.findAll((n) => n.props.accessibilityLabel === "ZENOVA").length >= 1, true)
})

test("renders nothing when the announcement is off, empty or the screen is gated", async () => {
  const off = await mountBar(normalizeAnnouncement({ enabled: false, text: { en: "Hidden line" } }))
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
  assert.equal(off.text(), "")
  await mounted?.unmount()

  const empty = await mountBar(normalizeAnnouncement({ enabled: true, text: { en: "   " } }))
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
  assert.equal(empty.text(), "")
  await mounted?.unmount()

  const gated = await mountBar(ON, false)
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
  assert.equal(gated.text(), "")
})

test("follows the active language (am, om, ti, en)", async () => {
  const harness = await render(
    <I18nProvider>
      <LanguageSwitch />
      <AnnouncementBar announcement={ON} />
    </I18nProvider>,
  )
  mounted = harness
  await waitFor(() => harness.text().includes("Welcome to ZENOVA"), { label: "english line" })

  await press(harness, "Language")
  await press(harness, "አማርኛ")
  await waitFor(() => harness.text().includes("እንኳን ደህና መጡ ወደ ዜኖቫ"), { label: "amharic line" })

  await press(harness, "ቋንቋ")
  await press(harness, "Afaan Oromoo")
  await waitFor(() => harness.text().includes("Baga nagaan gara ZENOVA dhuftan"), { label: "oromo line" })

  await press(harness, "Afaan")
  await press(harness, "ትግርኛ")
  await waitFor(() => harness.text().includes("እንቋዕ ናብ ZENOVA ደሓን መጻእኩም"), { label: "tigrinya line" })

  await press(harness, "ቋንቋ")
  await press(harness, "English")
  await waitFor(() => harness.text().includes("Welcome to ZENOVA"), { label: "back to english" })
})

test("hides while the keyboard is open and returns when it closes", async () => {
  const harness = await mountBar()
  await waitFor(() => harness.text().includes("Welcome to ZENOVA"), { label: "bar shown" })

  await act(async () => { rn.fireKeyboard("show") })
  await waitFor(() => !harness.text().includes("Welcome to ZENOVA"), { label: "bar hidden with keyboard" })

  await act(async () => { rn.fireKeyboard("hide") })
  await waitFor(() => harness.text().includes("Welcome to ZENOVA"), { label: "bar back" })
})

test("Hide keeps the announcement away for 24 hours", async () => {
  const before = Date.now()
  const harness = await mountBar()
  await waitFor(() => harness.text().includes("Welcome to ZENOVA"), { label: "bar shown" })

  const [hide] = harness.findAll((n) => n.props.accessibilityLabel === "Hide for today")
  await act(async () => { hide.props.onPress?.() })
  await waitFor(() => !harness.text().includes("Welcome to ZENOVA"), { label: "bar hidden" })

  const stored = Number(await kvGet(ANNOUNCEMENT_HIDE_KEY))
  assert.ok(stored >= before + ANNOUNCEMENT_HIDE_FOR_MS)
  assert.ok(stored <= Date.now() + ANNOUNCEMENT_HIDE_FOR_MS)

  // A fresh mount inside the 24 h window stays quiet.
  await mounted?.unmount()
  const again = await mountBar()
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)) })
  assert.equal(again.text(), "")
})
