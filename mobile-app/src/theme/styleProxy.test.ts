import { test } from "node:test"
import assert from "node:assert/strict"

import { createStyleProxy } from "./styleProxy.ts"

const light = {
  card: { backgroundColor: "#FFFFFF", padding: 12 },
  label: { color: "#0B0F1A", fontSize: 14 },
  flex1: { flex: 1 },
}

const dark = {
  card: { backgroundColor: "#111827", padding: 12 },
  label: { color: "#F9FAFB", fontSize: 14 },
  flex1: { flex: 1 },
}

test("reads resolve against the active scheme", () => {
  let isDark = false
  const styles = createStyleProxy(() => isDark, light, dark)
  assert.deepEqual(styles.card, light.card)
  isDark = true
  assert.deepEqual(styles.card, dark.card)
  isDark = false
  assert.deepEqual(styles.card, light.card)
})

test("every declared key stays reachable in both schemes", () => {
  const styles = createStyleProxy(() => true, light, dark)
  for (const key of Object.keys(light) as (keyof typeof light)[]) {
    assert.notEqual(styles[key], undefined, `missing ${String(key)}`)
    assert.deepEqual(Object.keys(styles[key]), Object.keys(dark[key]))
  }
})

test("the overlay is applied to object styles and memoised per resolution", () => {
  let calls = 0
  const styles = createStyleProxy(() => false, light, dark, (style) => {
    calls += 1
    return { ...(style as object), fontFamily: "NotoSansEthiopic_400Regular" }
  })
  const first = styles.label as Record<string, unknown>
  const second = styles.label as Record<string, unknown>
  assert.equal(first.fontFamily, "NotoSansEthiopic_400Regular")
  assert.equal(first, second, "the same overlay object should be reused")
  assert.equal(calls, 1, "the overlay must not run on every read")
})

test("a changed overlay key re-applies the overlay instead of pinning the first read", () => {
  // How the Ethiopic font actually lands: the stylesheet is module-level, so
  // readiness changes after the first render. Without the key the first read
  // would cache "no font" forever.
  let ready = false
  let calls = 0
  const styles = createStyleProxy(
    () => false,
    light,
    dark,
    (style) => {
      calls += 1
      return ready ? { ...(style as object), fontFamily: "NotoSansEthiopic_400Regular" } : style
    },
    () => (ready ? "ready" : "loading"),
  ) as Record<string, unknown>

  assert.equal((styles.label as Record<string, unknown>).fontFamily, undefined)
  assert.equal(calls, 1)

  ready = true
  assert.equal((styles.label as Record<string, unknown>).fontFamily, "NotoSansEthiopic_400Regular")

  // The memo still holds within one state: the second read is not recomputed.
  const reused = styles.label as Record<string, unknown>
  assert.equal(styles.label, reused)
  assert.equal(calls, 2)
})

test("an unchanged overlay key keeps reusing the memo", () => {
  let calls = 0
  const styles = createStyleProxy(
    () => false,
    light,
    dark,
    (style) => {
      calls += 1
      return { ...(style as object), fontFamily: "X" }
    },
    () => "stable",
  ) as Record<string, unknown>

  for (let read = 0; read < 5; read += 1) styles.label
  assert.equal(calls, 1)
})

test("non-object values bypass the overlay untouched", () => {
  const withRaw = { raw: "#FFFFFF", card: light.card }
  const styles = createStyleProxy(
    () => false,
    withRaw,
    withRaw,
    (style) => ({ ...(style as object), fontFamily: "X" }),
  ) as Record<string, unknown>
  assert.equal(styles.raw, "#FFFFFF")
  assert.equal((styles.card as Record<string, unknown>).fontFamily, "X")
})

test("unknown keys return undefined instead of throwing", () => {
  const styles = createStyleProxy(() => false, light, dark) as Record<string, unknown>
  assert.equal(styles.missing, undefined)
})

test("a dark-only key is still served when the light sheet lacks it", () => {
  const styles = createStyleProxy(() => true, { a: { color: "#000" } }, { a: { color: "#fff" }, b: { color: "#eee" } }) as Record<string, unknown>
  assert.deepEqual(styles.b, { color: "#eee" })
})
