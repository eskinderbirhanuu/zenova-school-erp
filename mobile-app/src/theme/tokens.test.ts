import { test } from "node:test"
import assert from "node:assert/strict"

import * as tokens from "./tokens.ts"

const { palette, space, radius, elevation, motion, MIN_TOUCH_TARGET, HIT_SLOP, MAX_FONT_SCALE } = tokens
const schemes = ["light", "dark"] as const

/** Everything a text role is allowed to sit on. */
const textSurfaces = ["surface", "elevated", "canvas", "sunken", "accentSurface"] as const

test("light and dark expose exactly the same colour roles", () => {
  assert.deepEqual(Object.keys(palette.light).sort(), Object.keys(palette.dark).sort())
})

test("every text role clears WCAG AA (4.5:1) on every surface it can sit on", () => {
  for (const scheme of schemes) {
    const t = palette[scheme]
    for (const surface of textSurfaces) {
      for (const role of ["text", "textMuted", "textSubtle", "placeholder", "accent"] as const) {
        const ratio = tokens.contrastRatio(t[role], t[surface])
        assert.ok(
          ratio >= 4.5,
          `${scheme}: ${role} on ${surface} is ${ratio.toFixed(2)}:1 (needs 4.5)`,
        )
      }
    }
    // Text placed on the accent itself.
    const onAccent = tokens.contrastRatio(t.accent, t.accentText)
    assert.ok(onAccent >= 4.5, `${scheme}: accentText on accent is ${onAccent.toFixed(2)}:1`)
  }
})

test("status colours are readable on their tint and on cards", () => {
  for (const scheme of schemes) {
    const t = palette[scheme]
    for (const status of ["success", "warning", "danger", "info"] as const) {
      const tint = `${status}Surface` as const
      const onTint = tokens.contrastRatio(t[status], t[tint])
      const onCard = tokens.contrastRatio(t[status], t.surface)
      assert.ok(onTint >= 4.5, `${scheme}: ${status} on ${tint} is ${onTint.toFixed(2)}:1`)
      assert.ok(onCard >= 4.5, `${scheme}: ${status} on surface is ${onCard.toFixed(2)}:1`)
    }
  }
})

test("brand band text is readable on the band", () => {
  for (const scheme of schemes) {
    const t = palette[scheme]
    const ratio = tokens.contrastRatio(t.brandBandText, t.brandBand)
    assert.ok(ratio >= 4.5, `${scheme}: brandBandText on brandBand is ${ratio.toFixed(2)}:1`)
  }
})

test("component boundaries and focus rings meet the 3:1 non-text rule", () => {
  for (const scheme of schemes) {
    const t = palette[scheme]
    for (const role of ["inputBorder", "borderStrong", "focusRing"] as const) {
      for (const background of ["surface", "canvas", "sunken"] as const) {
        const ratio = tokens.contrastRatio(t[role], t[background])
        assert.ok(
          ratio >= 3,
          `${scheme}: ${role} on ${background} is ${ratio.toFixed(2)}:1 (needs 3 for non-text)`,
        )
      }
    }
    // `border` and `divider` are decorative separators: content never relies on
    // them to be perceived, so they only have to be visible, not 3:1.
    for (const role of ["border", "divider"] as const) {
      const ratio = tokens.contrastRatio(t[role], t.canvas)
      assert.ok(ratio > 1.05, `${scheme}: ${role} is invisible against the canvas`)
    }
  }
})

test("every literal mapped to a role actually changes in the dark scheme", () => {
  const tables: [string, Readonly<Record<string, keyof tokens.ColorTokens>>][] = [
    ["SURFACE_ROLES", tokens.SURFACE_ROLES],
    ["TEXT_ROLES", tokens.TEXT_ROLES],
  ]
  for (const [name, table] of tables) {
    for (const [literal, role] of Object.entries(table)) {
      assert.ok(palette.light[role], `${name}: ${literal} maps to unknown role ${role}`)
      assert.notEqual(
        palette.light[role],
        palette.dark[role],
        `${name}: role ${role} keeps its light value in dark mode`,
      )
    }
  }
})

test("on-brand literals are deliberately identical in both schemes", () => {
  // Whites and translucent whites drawn on the brand band: inverting them would
  // invert the meaning of the school's own colour.
  for (const literal of ["#FFFFFF", "#fff", "rgba(255,255,255,0.85)", "rgba(255,255,255,0.15)"]) {
    assert.ok(tokens.ON_BRAND_LITERALS.has(literal), `${literal} should be an on-brand literal`)
  }
})

test("SURFACE_PROPS covers every border side plus backgrounds", () => {
  const required = [
    "backgroundColor",
    "borderColor",
    "borderTopColor",
    "borderBottomColor",
    "borderLeftColor",
    "borderRightColor",
    "borderStartColor",
    "borderEndColor",
  ]
  for (const prop of required) assert.ok(tokens.SURFACE_PROPS.has(prop), `missing ${prop}`)
})

test("spacing is a strictly increasing 4px rhythm", () => {
  const values = Object.values(space)
  for (let i = 1; i < values.length; i += 1) {
    assert.ok(values[i] > values[i - 1], `spacing step ${i} does not increase`)
  }
  for (const [name, value] of Object.entries(space)) {
    if (name === "none" || name === "hair") continue
    assert.equal(value % 4, 0, `${name}=${value} is off the 4px grid`)
  }
})

test("the type scale is monotonic with a 16px body and a 12px floor", () => {
  const sizes = Object.values(tokens.type).map((variant) => variant.fontSize)
  for (let i = 1; i < sizes.length; i += 1) {
    assert.ok(sizes[i] <= sizes[i - 1], `type step ${i} (${sizes[i]}) breaks the descending scale`)
  }
  assert.equal(tokens.type.body.fontSize, 16)
  for (const variant of Object.values(tokens.type)) {
    assert.ok(variant.fontSize >= 12, `${variant.fontSize}px is below the 12px content floor`)
    assert.ok(variant.lineHeight > variant.fontSize, "line height must exceed font size")
  }
})

test("the accessibility floor stays at WCAG-friendly values", () => {
  assert.ok(MIN_TOUCH_TARGET >= 44, "touch targets must be at least 44pt")
  const smallestIcon = MIN_TOUCH_TARGET - (HIT_SLOP.top + HIT_SLOP.bottom)
  assert.ok(
    smallestIcon <= 28,
    `hit slop (${HIT_SLOP.top + HIT_SLOP.bottom}) must be able to lift a 28pt icon to the minimum target`,
  )
  assert.ok(MAX_FONT_SCALE >= 1.3, "text must be allowed to grow to at least 130%")
})

test("elevation and motion stay in small, fixed sets", () => {
  assert.deepEqual(Object.keys(elevation), ["none", "card", "raised", "overlay"])
  assert.ok(motion.fast < motion.base && motion.base < motion.slow)
})

test("colour roles are well-formed literals", () => {
  const isColor = (value: string) =>
    /^#[0-9a-fA-F]{6}$/.test(value) || /^rgba\(\d+,\d+,\d+,[0-9.]+\)$/.test(value)
  for (const scheme of schemes) {
    for (const [role, value] of Object.entries(palette[scheme])) {
      assert.ok(isColor(value), `${scheme}.${role} = ${value} is not a hex/rgba colour`)
    }
  }
})

test("colour helpers are correct at their boundaries", () => {
  assert.equal(tokens.contrastRatio("#FFFFFF", "#000000"), 21)
  assert.equal(tokens.contrastRatio("#000000", "#FFFFFF"), 21) // symmetric
  assert.equal(tokens.contrastRatio("#FFFFFF", "#FFFFFF"), 1)
  assert.ok(tokens.luminance("#FFFFFF") > tokens.luminance("#7F7F7F"))
  assert.ok(tokens.luminance("#7F7F7F") > tokens.luminance("#000000"))

  assert.equal(tokens.readableOn("#0B3D91"), "#FFFFFF")
  assert.equal(tokens.readableOn("#F5E663"), "#0B0F16")

  assert.equal(tokens.withAlpha("#1A5FD0", 0.5), "rgba(26,95,208,0.5)")
  assert.equal(tokens.withAlpha("#1A5FD0", 5), "rgba(26,95,208,1)")
  assert.equal(tokens.withAlpha("not-a-colour", 0.5), "not-a-colour")

  assert.equal(tokens.mixHex("#000000", "#FFFFFF", 0), "#000000")
  assert.equal(tokens.mixHex("#000000", "#FFFFFF", 1), "#FFFFFF")
  assert.equal(tokens.mixHex("#000000", "#FFFFFF", 0.5), "#808080")

  for (const junk of ["", "red", "#FFF", "#12345", "rgb(0,0,0)", "javascript:alert(1)"]) {
    assert.equal(tokens.isHex(junk), false, `${junk} must not be treated as a hex colour`)
  }
  assert.equal(tokens.isHex("#0b3d91"), true)
  assert.ok(radius.pill > radius.xl, "the pill radius must exceed the largest corner")
})
