import { test } from "node:test"
import assert from "node:assert/strict"

import {
  brandBandFor,
  defaultTheme,
  readableAccentOn,
  themeFromBranding,
} from "./colors.ts"
import { contrastRatio, isHex, luminance, palette } from "./tokens.ts"

const BRANDS = ["#0B3D91", "#F5E663", "#0E7C66", "#B91C1C", "#7C3AED", "#111827", "#EA580C"]

test("falls back to the ZENOVA defaults with no branding", () => {
  assert.deepEqual(themeFromBranding(null), defaultTheme())
  assert.deepEqual(themeFromBranding(undefined), defaultTheme())
})

test("a school's brand colour is kept, and the text placed on it is always readable", () => {
  for (const brand of BRANDS) {
    const theme = themeFromBranding({ primary_color: brand })
    assert.equal(theme.primary, brand, "the school's own colour must survive")
    const onBrand = contrastRatio(theme.primary, theme.primaryText)
    assert.ok(onBrand >= 4.5, `${brand}: text on brand is ${onBrand.toFixed(2)}:1`)
  }
})

test("a pale brand colour gets a dark label instead of being rejected", () => {
  // #F5E663 would fail with white text; the theme computes a dark label for it.
  const theme = themeFromBranding({ primary_color: "#F5E663" })
  assert.equal(theme.primary, "#F5E663")
  assert.equal(theme.primaryText, "#0B0F16")
  assert.ok(contrastRatio(theme.primary, theme.primaryText) >= 4.5)
})

test("the accent used on card surfaces is darkened until it reads", () => {
  for (const brand of BRANDS) {
    const theme = themeFromBranding({ primary_color: brand })
    const onSurface = contrastRatio(theme.primaryOnSurface, palette.light.surface)
    assert.ok(onSurface >= 4.5, `${brand}: accent on surface is ${onSurface.toFixed(2)}:1`)
    assert.ok(isHex(theme.primaryOnSurface))
  }
})

test("every brand colour is validated, not just the primary", () => {
  const theme = themeFromBranding({
    primary_color: "#0B3D91",
    secondary_color: "javascript:alert(1)",
    accent_color: "#12345",
  })
  assert.equal(theme.secondary, defaultTheme().secondary)
  assert.equal(theme.accent, defaultTheme().accent)
})

test("rejects malformed colour values instead of trusting them", () => {
  for (const bad of ["red", "#FFF", "javascript:alert(1)", "#12345", "rgb(0,0,0)", ""]) {
    const theme = themeFromBranding({ primary_color: bad })
    assert.equal(theme.primary, defaultTheme().primary, `expected ${bad} to be rejected`)
  }
})

test("lowercase hex is accepted", () => {
  const theme = themeFromBranding({ primary_color: "#0b3d91" })
  assert.equal(theme.primary, "#0b3d91")
})

test("empty logo/tagline become null rather than empty strings", () => {
  const theme = themeFromBranding({ logo_url: "", tagline: "" })
  assert.equal(theme.logoUrl, null)
  assert.equal(theme.tagline, null)
})

test("a supplied logo and tagline survive", () => {
  const theme = themeFromBranding({ logo_url: "https://example.test/logo.png", tagline: "Learn well" })
  assert.equal(theme.logoUrl, "https://example.test/logo.png")
  assert.equal(theme.tagline, "Learn well")
})

test("the brand band is one colour family, deepest stop first", () => {
  for (const brand of BRANDS) {
    const theme = themeFromBranding({ primary_color: brand, accent_color: "#1A5FD0" })
    assert.equal(theme.gradient.length, 4)
    for (const stop of theme.gradient) assert.ok(isHex(stop), `${stop} is not a hex colour`)
    assert.ok(
      luminance(theme.gradient[0]) <= luminance(theme.gradient[2]) + 0.0001,
      "the first stop must be the deepest in the family",
    )
  }
})

test("the dark scheme ships dark tokens with AA-safe accent text", () => {
  const theme = defaultTheme("dark")
  assert.equal(theme.primary, palette.dark.accent)
  assert.equal(theme.primaryText, palette.dark.accentText)
  assert.ok(contrastRatio(theme.primary, theme.primaryText) >= 4.5)
})

test("readableAccentOn darkens only as far as it must", () => {
  // Already readable: returned unchanged.
  assert.equal(readableAccentOn("#0B3D91", "#FFFFFF"), "#0B3D91")
  // Too light for body text: darkened, never left unreadable.
  const darkened = readableAccentOn("#F5E663", "#FFFFFF")
  assert.notEqual(darkened, "#F5E663")
  assert.ok(contrastRatio(darkened, "#FFFFFF") >= 4.5)
})

test("brandBandFor falls back deterministically on invalid input", () => {
  const band = brandBandFor("nonsense", "")
  for (const stop of band) assert.ok(isHex(stop))
  assert.deepEqual(band, brandBandFor(palette.light.accent, palette.light.accent))
})
