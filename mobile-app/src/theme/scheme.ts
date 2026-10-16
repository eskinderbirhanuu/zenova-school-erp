/**
 * Scheme resolution — how a light-authored stylesheet becomes a dark one.
 *
 * `createThemedStyles()` declares each screen's stylesheet once; this module
 * answers "what does this value become in the other scheme?".
 *
 * Unlike the previous literal→literal hex map, the answer is derived from the
 * token palette: a literal is translated by looking up the **semantic role** it
 * stands for and reading that role's value in the target scheme. A palette
 * change therefore propagates automatically, and a literal with no role is
 * returned untouched *and* reported by `scripts/audit-design.mjs` rather than
 * silently surviving into dark mode.
 *
 * Pure module (no React Native imports) so the rules are unit-testable in Node.
 */

import {
  ON_BRAND_LITERALS,
  SURFACE_PROPS,
  SURFACE_ROLES,
  TEXT_ROLES,
  palette,
  type ColorTokens,
  type Scheme,
} from "./tokens.ts"

/** Hex literals match case-insensitively; functional notations match verbatim. */
function lookup(table: Readonly<Record<string, keyof ColorTokens>>, literal: string): keyof ColorTokens | undefined {
  if (literal.startsWith("#")) return table[literal.toUpperCase()]
  return table[literal]
}

/** Is this literal intentionally kept as-is in both schemes? */
export function isOnBrandLiteral(value: unknown): boolean {
  return typeof value === "string" && ON_BRAND_LITERALS.has(value.trim())
}

/**
 * Resolve one style value for a scheme.
 *
 * `light` is returned unchanged (the authored stylesheet *is* the light theme).
 */
export function resolveSchemeValue(property: string, value: unknown, scheme: Scheme): unknown {
  if (scheme === "light" || typeof value !== "string") return value
  const literal = value.trim()

  // A role always wins: white is the light *surface* when used as a background,
  // and an un-mapped literal (white text on the brand band) stays put.
  const role = SURFACE_PROPS.has(property)
    ? lookup(SURFACE_ROLES, literal)
    : property === "color"
      ? lookup(TEXT_ROLES, literal)
      : undefined

  return role ? palette[scheme][role] : value
}

/** Translate every colour property of one style object. */
export function schemeStyle(style: Record<string, unknown>, scheme: Scheme): Record<string, unknown> {
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(style)) {
    next[key] = key === "shadowColor" ? value : resolveSchemeValue(key, value, scheme)
  }
  return next
}

/** Translate a whole stylesheet definition object, preserving structure/order. */
export function schemeStyleSheet(
  defs: Record<string, unknown>,
  scheme: Scheme,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [name, style] of Object.entries(defs)) {
    out[name] =
      style && typeof style === "object" && !Array.isArray(style)
        ? schemeStyle(style as Record<string, unknown>, scheme)
        : style
  }
  return out
}

/**
 * Colour literals still present in source that no role covers — the audit's
 * drift signal, also usable at runtime to keep the mapping honest.
 */
export function unmappedColorLiteral(property: string, value: unknown): boolean {
  if (typeof value !== "string") return false
  const literal = value.trim()
  if (isOnBrandLiteral(literal)) return false
  if (!/^#[0-9a-fA-F]{3,8}$/.test(literal) && !literal.startsWith("rgba(")) return false
  return resolveSchemeValue(property, value, "dark") === value
}
