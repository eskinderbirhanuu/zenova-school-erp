import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { renderHook, type HookHarness } from "../../scripts/test/react-harness.ts"
import { useAppFonts } from "./useAppFonts.ts"
import { createThemedStyles, setActiveLanguage } from "./theme"
import { ETHIOPIC_FAMILIES } from "./ethiopicFont.ts"

interface FontLoadControls {
  loaded: boolean
  error: Error | null
}

/** Published by the `expo-font` stub (scripts/test/stubs/expo-font.mjs). */
function fontControls(): FontLoadControls {
  return (globalThis as unknown as { __zenovaExpoFontTest: FontLoadControls }).__zenovaExpoFontTest
}

/**
 * What the hook ultimately controls: `setEthiopicFontsReady` is read by the
 * stylesheet proxy, so a text style shows the bundled family only once the load
 * has succeeded. Asserting on the real theme (no stub) is the point — this is
 * the behaviour every screen depends on.
 */
const styles = createThemedStyles({
  label: { fontSize: 14, fontWeight: "600" },
  container: { padding: 12 },
})

function familyOf(style: object): string | undefined {
  return (style as { fontFamily?: string }).fontFamily
}

let restoreRequire: () => void = () => {}
beforeEach(() => {
  fontControls().loaded = false
  fontControls().error = null
  setActiveLanguage("am")
  const holder = globalThis as unknown as { require?: (id: string) => unknown }
  const previous = holder.require
  holder.require = (id: string) => ({ uri: id, fakeAsset: true })
  restoreRequire = () => {
    holder.require = previous
  }
})

let mounted: HookHarness<boolean> | null = null
afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  restoreRequire()
  setActiveLanguage("en")
})

test("reports not-ready until the fonts have loaded, and the device font is used", async () => {
  const harness = await renderHook(() => useAppFonts())
  mounted = harness

  assert.equal(harness.result.current, false)
  assert.equal(familyOf(styles.label), undefined, "an unloaded family must never be requested")
})

test("publishes readiness once the family loads, so Amharic text picks it up", async () => {
  fontControls().loaded = true

  const harness = await renderHook(() => useAppFonts())
  mounted = harness

  assert.equal(harness.result.current, true)
  assert.equal(familyOf(styles.label), ETHIOPIC_FAMILIES.semiBold)
})

test("re-renders to ready when loading finishes after the first frame", async () => {
  const harness = await renderHook(() => useAppFonts())
  mounted = harness
  assert.equal(harness.result.current, false)
  assert.equal(familyOf(styles.label), undefined)

  fontControls().loaded = true
  await harness.rerender()

  assert.equal(harness.result.current, true)
  assert.equal(familyOf(styles.label), ETHIOPIC_FAMILIES.semiBold)
})

test("a load failure degrades to the device font instead of breaking", async () => {
  fontControls().loaded = true
  fontControls().error = new Error("font download failed")

  const harness = await renderHook(() => useAppFonts())
  mounted = harness

  assert.equal(harness.result.current, false, "a failed load must not be reported as ready")
  assert.equal(familyOf(styles.label), undefined)
})

test("readiness is re-published on every render (a later failure revokes it)", async () => {
  fontControls().loaded = true
  const harness = await renderHook(() => useAppFonts())
  mounted = harness
  assert.equal(familyOf(styles.label), ETHIOPIC_FAMILIES.semiBold)

  fontControls().loaded = false
  await harness.rerender()

  assert.equal(harness.result.current, false)
  assert.equal(familyOf(styles.label), undefined, "a revoked family must not stay applied")
})

test("the bundled family is never applied to English, even when it is ready", async () => {
  fontControls().loaded = true

  const harness = await renderHook(() => useAppFonts())
  mounted = harness
  assert.equal(harness.result.current, true)

  setActiveLanguage("en")
  assert.equal(familyOf(styles.label), undefined, "Latin users keep the platform font")
  assert.equal(familyOf(styles.container), undefined, "non-text styles are left alone")
})
