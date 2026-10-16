import { test } from "node:test"
import assert from "node:assert/strict"

import { isOnBrandLiteral, resolveSchemeValue, schemeStyle, schemeStyleSheet, unmappedColorLiteral } from "./scheme.ts"
import { palette } from "./tokens.ts"

test("the light scheme returns the authored value untouched", () => {
  assert.equal(resolveSchemeValue("backgroundColor", "#FFFFFF", "light"), "#FFFFFF")
  assert.equal(resolveSchemeValue("color", "#0F1720", "light"), "#0F1720")
})

test("a mapped surface literal resolves to the role's dark value", () => {
  assert.equal(resolveSchemeValue("backgroundColor", palette.light.surface, "dark"), palette.dark.surface)
  assert.equal(resolveSchemeValue("backgroundColor", palette.light.sunken, "dark"), palette.dark.sunken)
  assert.equal(resolveSchemeValue("borderBottomColor", palette.light.border, "dark"), palette.dark.border)
  assert.equal(resolveSchemeValue("backgroundColor", "rgba(255,255,255,0.96)", "dark"), palette.dark.surface)
  assert.equal(resolveSchemeValue("borderColor", "#F3F4F6", "dark"), palette.dark.sunken)
})

test("a mapped text literal resolves to the role's dark value", () => {
  assert.equal(resolveSchemeValue("color", palette.light.text, "dark"), palette.dark.text)
  assert.equal(resolveSchemeValue("color", palette.light.textMuted, "dark"), palette.dark.textMuted)
  assert.equal(resolveSchemeValue("color", palette.light.danger, "dark"), palette.dark.danger)
})

test("hex matching is case-insensitive", () => {
  assert.equal(resolveSchemeValue("backgroundColor", palette.light.surface.toLowerCase(), "dark"), palette.dark.surface)
  assert.equal(resolveSchemeValue("color", palette.light.text.toLowerCase(), "dark"), palette.dark.text)
})

test("a literal used as both background and text resolves per property", () => {
  const literal = "#E5E7EB"
  assert.equal(resolveSchemeValue("backgroundColor", literal, "dark"), palette.dark.border)
  assert.equal(resolveSchemeValue("color", literal, "dark"), palette.dark.borderStrong)
})

test("white text and on-brand chips keep their value in both schemes", () => {
  // Not in TEXT_ROLES: it is the label drawn on a brand-coloured control.
  assert.equal(resolveSchemeValue("color", "#FFFFFF", "dark"), "#FFFFFF")
  for (const literal of ["#fff", "rgba(255,255,255,0.85)", "rgba(255,255,255,0.15)", "#000000"]) {
    assert.equal(resolveSchemeValue("backgroundColor", literal, "dark"), literal)
    assert.ok(isOnBrandLiteral(literal), `${literal} should be recognised as on-brand`)
  }
  assert.equal(isOnBrandLiteral("#0F1720"), false)
})

test("a role beats the on-brand allowlist when the literal is a real surface", () => {
  // White is the light card surface; as a background it must darken.
  assert.equal(resolveSchemeValue("backgroundColor", "#FFFFFF", "dark"), palette.dark.surface)
  // …while rgba white stays an on-brand chip because no surface role owns it.
  assert.equal(resolveSchemeValue("backgroundColor", "rgba(255,255,255,0.15)", "dark"), "rgba(255,255,255,0.15)")
})

test("an unmapped literal is left alone and reported as drift", () => {
  assert.equal(resolveSchemeValue("backgroundColor", "#123456", "dark"), "#123456")
  assert.equal(unmappedColorLiteral("backgroundColor", "#123456"), true)
  assert.equal(unmappedColorLiteral("backgroundColor", palette.light.surface), false)
  assert.equal(unmappedColorLiteral("color", "#FFFFFF"), false)
  // Not a colour at all.
  assert.equal(unmappedColorLiteral("backgroundColor", "transparent"), false)
  assert.equal(unmappedColorLiteral("fontSize", "16"), false)
})

test("non-colour properties, numbers and shadows are untouched", () => {
  const out = schemeStyle(
    { padding: 12, fontSize: 16, shadowColor: "#000", opacity: 0.5, borderRadius: 10, color: palette.light.text },
    "dark",
  )
  assert.deepEqual(out, {
    padding: 12,
    fontSize: 16,
    shadowColor: "#000",
    opacity: 0.5,
    borderRadius: 10,
    color: palette.dark.text,
  })
})

test("a whole stylesheet is translated key-for-key and in order", () => {
  const out = schemeStyleSheet(
    {
      card: { backgroundColor: palette.light.surface, borderRadius: 16 },
      title: { color: palette.light.text, fontSize: 18 },
      decorated: { transform: [{ scale: 2 }], opacity: 1 },
    },
    "dark",
  )
  assert.deepEqual(out.card, { backgroundColor: palette.dark.surface, borderRadius: 16 })
  assert.deepEqual(out.title, { color: palette.dark.text, fontSize: 18 })
  assert.deepEqual(out.decorated, { transform: [{ scale: 2 }], opacity: 1 })
  assert.deepEqual(Object.keys(out), ["card", "title", "decorated"])
})

test("the dark sheet keeps exactly the structure of the light sheet", () => {
  const defs = {
    a: { backgroundColor: palette.light.canvas, padding: 4 },
    b: { color: palette.light.textMuted },
  }
  const out = schemeStyleSheet(defs, "dark")
  for (const key of Object.keys(defs) as (keyof typeof defs)[]) {
    assert.deepEqual(Object.keys(out[key] as object), Object.keys(defs[key]))
  }
})
