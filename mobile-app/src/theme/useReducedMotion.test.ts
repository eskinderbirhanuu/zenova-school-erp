import { afterEach, beforeEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, renderHook, waitFor, type HookHarness } from "../../scripts/test/react-harness.ts"
import { useReducedMotion } from "./useReducedMotion.ts"

interface AccessibilityControls {
  reduceMotion: boolean
  platformOS: string
  failReduceMotionQuery: boolean
  reduceMotionListeners: Set<(enabled: boolean) => void>
}

/** Published by the `react-native` stub (scripts/test/stubs/react-native.mjs). */
function controls(): AccessibilityControls {
  return (globalThis as unknown as { __zenovaRnTest: AccessibilityControls }).__zenovaRnTest
}

function emitReduceMotion(enabled: boolean): Promise<void> {
  return act(async () => {
    for (const listener of [...controls().reduceMotionListeners]) listener(enabled)
  })
}

beforeEach(() => {
  const current = controls()
  current.reduceMotion = false
  current.failReduceMotionQuery = false
  current.reduceMotionListeners.clear()
})

let mounted: HookHarness<boolean> | null = null
afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  controls().reduceMotionListeners.clear()
})

test("animates by default while the OS preference is still unknown", async () => {
  const harness = await renderHook(() => useReducedMotion())
  mounted = harness

  assert.equal(harness.result.current, false, "the first frame must not wait for the query")
  assert.equal(controls().reduceMotionListeners.size, 1, "the OS change subscription is registered")
})

test("honours the OS reduce-motion setting once it resolves", async () => {
  controls().reduceMotion = true

  const harness = await renderHook(() => useReducedMotion())
  mounted = harness

  await waitFor(() => harness.result.current === true, { label: "reduce motion to resolve" })
  assert.equal(harness.result.current, true)
})

test("a preference change while the app is open is picked up", async () => {
  const harness = await renderHook(() => useReducedMotion())
  mounted = harness
  assert.equal(harness.result.current, false)

  await emitReduceMotion(true)
  assert.equal(harness.result.current, true, "turning reduce motion on mid-session must apply")

  await emitReduceMotion(false)
  assert.equal(harness.result.current, false, "turning it back off must apply too")
})

test("unmounting removes the OS subscription (no listener leak)", async () => {
  const harness = await renderHook(() => useReducedMotion())
  assert.equal(controls().reduceMotionListeners.size, 1)

  await harness.unmount()

  assert.equal(controls().reduceMotionListeners.size, 0)

  // A late event after unmount must not touch state on a torn-down component.
  await emitReduceMotion(true)
  assert.equal(harness.result.current, false)
})

test("an unavailable preference keeps animating instead of throwing", async () => {
  controls().failReduceMotionQuery = true
  controls().reduceMotion = true

  const harness = await renderHook(() => useReducedMotion())
  mounted = harness

  // Give the rejected query a chance to surface: it must be swallowed.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 25))
  })

  assert.equal(harness.result.current, false, "the safe default is to animate")
})
