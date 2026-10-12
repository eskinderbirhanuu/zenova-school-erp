/**
 * Pure colour translation for the dark scheme.
 *
 * Kept free of React Native imports so the rules can be unit-tested in Node.
 * The mapping is deliberately explicit: a colour literal is only translated
 * when it is listed here, so white labels on brand-coloured buttons and
 * translucent on-gradient chips stay exactly as designed in both schemes.
 */

/** Backgrounds and borders: light literal → dark literal. */
export const SURFACE_MAP: Record<string, string> = {
  "#FFFFFF": "#111827",
  "#F3F4F6": "#1F2937",
  "#E5E7EB": "rgba(255,255,255,0.14)",
  "#0B0F1A": "#030712",
  "rgba(255,255,255,0.96)": "rgba(17,24,39,0.92)",
  "rgba(255,255,255,0.95)": "rgba(17,24,39,0.92)",
}

/** Foregrounds: light literal → dark literal. */
export const TEXT_MAP: Record<string, string> = {
  "#0B0F1A": "#F9FAFB",
  "#6B7280": "#9CA3AF",
}

export const SURFACE_PROPS = new Set([
  "backgroundColor",
  "borderColor",
  "borderTopColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderRightColor",
  "borderStartColor",
  "borderEndColor",
])

/**
 * Remap a colour literal; unknown values are untouched.
 *
 * Hex literals are matched case-insensitively (`#6b7280` → `#6B7280`), while
 * functional notations (`rgba(…)`) are matched verbatim because uppercasing a
 * function name would make them unmatchable.
 */
export function translateColor(value: unknown, map: Record<string, string>): unknown {
  if (typeof value !== "string") return value
  const trimmed = value.trim()
  if (trimmed.startsWith("#")) return map[trimmed.toUpperCase()] ?? value
  return map[trimmed] ?? value
}

export function translateStyle(style: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(style)) {
    if (key === "shadowColor") {
      // Shadows stay black in both schemes.
      next[key] = value
    } else if (SURFACE_PROPS.has(key)) {
      next[key] = translateColor(value, SURFACE_MAP)
    } else if (key === "color") {
      next[key] = translateColor(value, TEXT_MAP)
    } else {
      next[key] = value
    }
  }
  return next
}

/** Dark variant of a stylesheet definition object (structure is preserved). */
export function darkStyleSheet(defs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [name, style] of Object.entries(defs)) {
    out[name] =
      style && typeof style === "object" && !Array.isArray(style)
        ? translateStyle(style as Record<string, unknown>)
        : style
  }
  return out
}
