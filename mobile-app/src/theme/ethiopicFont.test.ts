import { test } from "node:test"
import assert from "node:assert/strict"

import {
  ETHIOPIC_FAMILIES,
  ethiopicFamilyFor,
  isTextStyle,
  withEthiopicFont,
} from "./ethiopicFont.ts"

test("bundled weights map to the three shipped static instances", () => {
  assert.equal(ethiopicFamilyFor(400), ETHIOPIC_FAMILIES.regular)
  assert.equal(ethiopicFamilyFor("normal"), ETHIOPIC_FAMILIES.regular)
  assert.equal(ethiopicFamilyFor(500), ETHIOPIC_FAMILIES.semiBold)
  assert.equal(ethiopicFamilyFor("600"), ETHIOPIC_FAMILIES.semiBold)
  assert.equal(ethiopicFamilyFor(700), ETHIOPIC_FAMILIES.bold)
  assert.equal(ethiopicFamilyFor("800"), ETHIOPIC_FAMILIES.bold)
})

test("missing or nonsense weights fall back to regular instead of guessing", () => {
  assert.equal(ethiopicFamilyFor(undefined), ETHIOPIC_FAMILIES.regular)
  assert.equal(ethiopicFamilyFor(null), ETHIOPIC_FAMILIES.regular)
  assert.equal(ethiopicFamilyFor("boldish"), ETHIOPIC_FAMILIES.regular)
})

test("text styles are recognised, containers are not", () => {
  assert.equal(isTextStyle({ color: "#fff" }), true)
  assert.equal(isTextStyle({ fontSize: 14 }), true)
  assert.equal(isTextStyle({ textAlign: "center" }), true)
  assert.equal(isTextStyle({ backgroundColor: "#fff", borderRadius: 8 }), false)
  assert.equal(isTextStyle(null), false)
  assert.equal(isTextStyle([{ color: "#fff" }]), false)
})

test("English keeps the platform typography", () => {
  const style = { color: "#0B0F1A", fontWeight: "700" }
  assert.deepEqual(withEthiopicFont(style, "en", true), style)
})

test("Amharic without the bundled font loaded is a no-op (no phantom family)", () => {
  const style = { fontSize: 14, fontWeight: "700" }
  assert.deepEqual(withEthiopicFont(style, "am", false), style)
})

test("Amharic text styles get the matching weighted family", () => {
  const bold = withEthiopicFont({ color: "#fff", fontSize: 18, fontWeight: "700" }, "am", true) as Record<string, unknown>
  assert.equal(bold.fontFamily, ETHIOPIC_FAMILIES.bold)
  assert.equal(bold.fontWeight, undefined)
  const regular = withEthiopicFont({ color: "#fff", fontSize: 12 }, "am", true) as Record<string, unknown>
  assert.equal(regular.fontFamily, ETHIOPIC_FAMILIES.regular)
})

test("an explicit family is respected (monospace code fields stay monospace)", () => {
  const style = { color: "#fff", fontFamily: "monospace", fontSize: 30 }
  assert.deepEqual(withEthiopicFont(style, "am", true), style)
})

test("containers are untouched so dark-mode surfaces keep their colours", () => {
  const container = { backgroundColor: "rgba(17,24,39,0.92)", padding: 16 }
  assert.deepEqual(withEthiopicFont(container, "am", true), container)
})
