import { test } from "node:test"
import assert from "node:assert/strict"

import { defaultTheme, themeFromBranding } from "./colors.ts"

test("falls back to the ZENOVA defaults with no branding", () => {
  const theme = themeFromBranding(null)
  assert.deepEqual(theme, defaultTheme())
})

test("accepts a school colour that keeps button text readable", () => {
  // #0B3D91 is dark: white text on it is well above 4.5:1.
  const theme = themeFromBranding({ primary_color: "#0B3D91" })
  assert.equal(theme.primary, "#0B3D91")
})

test("rejects a low-contrast primary colour (white text would fail WCAG AA)", () => {
  // #F5E663 is near-white: white text on it would be unreadable.
  const theme = themeFromBranding({ primary_color: "#F5E663" })
  assert.equal(theme.primary, defaultTheme().primary)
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

test("gradient always has four usable stops", () => {
  const theme = themeFromBranding({ primary_color: "#0B3D91", accent_color: "#B91C1C" })
  assert.equal(theme.gradient.length, 4)
  for (const stop of theme.gradient) assert.match(stop, /^#[0-9a-fA-F]{6}$/)
})
