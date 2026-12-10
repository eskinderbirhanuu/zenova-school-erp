/**
 * ZENOVA Mobile Design Language — token layer.
 *
 * The single source of truth for the APU's visual language: colour roles,
 * spacing, radii, elevation, motion, typography and the accessibility floor.
 *
 * "Calm enterprise, data-first": one neutral canvas, opaque surfaces, a single
 * brand accent, and status colours used only for status. School branding is
 * applied as an accent + tint through `colors.ts` — never as a full-screen
 * rainbow gradient.
 *
 * Rules enforced by `scripts/audit-design.mjs`:
 *  - screens must not contain raw colour literals or `fontSize` numbers;
 *  - every colour literal that *is* still present must map to a role below, so
 *    the dark scheme can never silently keep a light-mode value.
 *
 * This module is pure (no React Native / Expo imports) so every rule here is
 * executable in `node --test`.
 */

export type Scheme = "light" | "dark"

/** Semantic colour roles. Screens read these names, never literals. */
export interface ColorTokens {
  /** Page background behind all content. */
  canvas: string
  /** Cards, sheets, list surfaces. */
  surface: string
  /** Raised surface (modal, popover, sticky header). */
  elevated: string
  /** Inset surface (inputs, wells, progress tracks). */
  sunken: string
  /** Hairline borders and separators (decorative — content never relies on them). */
  border: string
  /** Emphasised border; meets the 3:1 non-text contrast rule. */
  borderStrong: string
  /** Border of an input/select/well whose boundary must be perceivable (3:1). */
  inputBorder: string
  /** Divider lines inside cards (decorative). */
  divider: string
  /** Primary reading colour. */
  text: string
  /** Secondary text: labels, helper copy, metadata. */
  textMuted: string
  /** Tertiary text: timestamps, counts. Never body copy. */
  textSubtle: string
  /** Text drawn on the accent colour. */
  textInverse: string
  /** Input placeholder. */
  placeholder: string
  /** Brand accent — CTAs, active states, links. */
  accent: string
  /** Text on `accent`. Contrast-checked for AA. */
  accentText: string
  /** Tinted accent background (selected rows, chips). */
  accentSurface: string
  /** Brand band / header background (school accent lives here). */
  brandBand: string
  /** Text on the brand band. */
  brandBandText: string
  /** Muted text on the brand band. */
  brandBandTextMuted: string
  /** Translucent chip on the brand band. */
  brandBandChip: string
  success: string
  successSurface: string
  warning: string
  warningSurface: string
  danger: string
  dangerSurface: string
  info: string
  infoSurface: string
  /** Keyboard/switch-access focus ring. */
  focusRing: string
  /** Loading placeholder blocks. */
  skeleton: string
  /** Modal backdrop. */
  scrim: string
}

const light: ColorTokens = {
  canvas: "#F5F7FA",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  sunken: "#F3F5F8",
  border: "#DDE3EA",
  borderStrong: "#7D8794",
  inputBorder: "#7D8794",
  divider: "#E9EDF2",
  text: "#0F1720",
  textMuted: "#4A5563",
  textSubtle: "#5F6A78",
  textInverse: "#FFFFFF",
  placeholder: "#5F6A78",
  accent: "#1A5FD0",
  accentText: "#FFFFFF",
  accentSurface: "#EAF1FC",
  brandBand: "#0F3F73",
  brandBandText: "#FFFFFF",
  brandBandTextMuted: "rgba(255,255,255,0.82)",
  brandBandChip: "rgba(255,255,255,0.14)",
  success: "#1F7A55",
  successSurface: "#E8F6EF",
  warning: "#8A4E06",
  warningSurface: "#FDF3E4",
  danger: "#B4262A",
  dangerSurface: "#FCECEC",
  info: "#0B6E9E",
  infoSurface: "#E7F4FA",
  focusRing: "#1A5FD0",
  skeleton: "#E6EAF0",
  scrim: "rgba(9,14,20,0.45)",
}

const dark: ColorTokens = {
  canvas: "#0E1117",
  surface: "#171B23",
  elevated: "#1E232C",
  sunken: "#11151C",
  border: "#2B3240",
  borderStrong: "#7C8794",
  inputBorder: "#7C8794",
  divider: "#232A36",
  text: "#EEF2F7",
  textMuted: "#A3AEBD",
  textSubtle: "#838E9C",
  textInverse: "#08111F",
  placeholder: "#838E9C",
  accent: "#6FA8FF",
  accentText: "#08111F",
  accentSurface: "#16233A",
  brandBand: "#101A28",
  brandBandText: "#FFFFFF",
  brandBandTextMuted: "rgba(255,255,255,0.78)",
  brandBandChip: "rgba(255,255,255,0.14)",
  success: "#4FCF9B",
  successSurface: "#10291F",
  warning: "#E9A94A",
  warningSurface: "#2A2113",
  danger: "#F0736B",
  dangerSurface: "#2C1616",
  info: "#4FB6E8",
  infoSurface: "#0F2530",
  focusRing: "#6FA8FF",
  skeleton: "#232935",
  scrim: "rgba(0,0,0,0.6)",
}

export const palette: Record<Scheme, ColorTokens> = { light, dark }

/* ---------------------------------------------------------------------------
   Scales — every layout number in a screen comes from here.
   ------------------------------------------------------------------------ */

/** 4px rhythm. */
export const space = {
  none: 0,
  hair: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  giant: 40,
  huge: 48,
} as const

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const

/**
 * Type scale. Body sits at 16 for comfortable reading; 12px is the floor for
 * content and is reserved for captions/micro labels that are never paragraphs.
 * Line heights are explicit so Amharic (taller glyphs) keeps breathing room.
 */
export const type = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "700" },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  /** Money, IDs, dates — pairs with tabular figures at the call site. */
  data: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  label: { fontSize: 14, lineHeight: 18, fontWeight: "600" },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  /** Uppercase table/section headers. */
  micro: { fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.6 },
} as const

export type TypeVariant = keyof typeof type

/** Border-first elevation; shadows are soft and always the same direction. */
export const elevation = {
  none: {},
  card: {
    shadowColor: "#0B1220",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  raised: {
    shadowColor: "#0B1220",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  overlay: {
    shadowColor: "#000000",
    shadowOpacity: 0.28,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
} as const

export type ElevationLevel = keyof typeof elevation

/** fast = feedback, base = state change, slow = entry/overlay. */
export const motion = {
  fast: 120,
  base: 180,
  slow: 260,
} as const

/* ---------------------------------------------------------------------------
   Accessibility floor (WCAG 2.2 AA)
   ------------------------------------------------------------------------ */

/** Minimum interactive target (2.5.8 Target Size, AAA-grade but cheap on APU). */
export const MIN_TOUCH_TARGET = 44

/** Pad small visual controls out to the 44pt target without moving layout. */
export const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 } as const

/**
 * Text may grow to this multiplier before the layout is allowed to reflow
 * instead. Keeps marksheets readable at large font settings without clipping.
 */
export const MAX_FONT_SCALE = 1.3

/* ---------------------------------------------------------------------------
   Colour helpers — used by branding validation and by the contrast tests.
   ------------------------------------------------------------------------ */

export function isHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim())
}

function channels(hex: string): [number, number, number] {
  const raw = hex.replace("#", "")
  return [
    Number.parseInt(raw.slice(0, 2), 16),
    Number.parseInt(raw.slice(2, 4), 16),
    Number.parseInt(raw.slice(4, 6), 16),
  ]
}

/** WCAG relative luminance (0..1). */
export function luminance(hex: string): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  const [r, g, b] = channels(hex)
  return 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255)
}

/** WCAG contrast ratio between two opaque colours (1..21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

/** White or near-black text for an arbitrary background, whichever reads better. */
export function readableOn(background: string): string {
  return contrastRatio(background, "#FFFFFF") >= 4.5 ? "#FFFFFF" : "#0B0F16"
}

/** `#RRGGBB` + alpha → `rgba(r,g,b,a)`. Non-hex input is returned unchanged. */
export function withAlpha(hex: string, alpha: number): string {
  if (!isHex(hex)) return hex
  const [r, g, b] = channels(hex)
  const clamped = Math.max(0, Math.min(1, alpha))
  return `rgba(${r},${g},${b},${clamped})`
}

/** Mix two hex colours; `t` = 0 returns `a`, `t` = 1 returns `b`. */
export function mixHex(a: string, b: string, t: number): string {
  if (!isHex(a) || !isHex(b)) return a
  const [ar, ag, ab] = channels(a)
  const [br, bg, bb] = channels(b)
  const at = Math.max(0, Math.min(1, t))
  const to2 = (n: number) => Math.round(n).toString(16).padStart(2, "0").toUpperCase()
  return `#${to2(ar + (br - ar) * at)}${to2(ag + (bg - ag) * at)}${to2(ab + (bb - ab) * at)}`
}

/* ---------------------------------------------------------------------------
   Literal → role tables.
   ---------------------------------------------------------------------------
   Screens still declare stylesheets with literals (they reference `colors.*`,
   which is itself built from `palette.light`). These tables let the dark scheme
   resolve *semantically* instead of copying hex to hex, so a palette change
   propagates and an unmapped literal is reported by the audit instead of
   silently leaking a light-mode colour.
   ------------------------------------------------------------------------ */

/** Properties whose value is a surface/border colour. */
export const SURFACE_PROPS: ReadonlySet<string> = new Set([
  "backgroundColor",
  "borderColor",
  "borderTopColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderRightColor",
  "borderStartColor",
  "borderEndColor",
])

/** Literals used as backgrounds/borders → role. */
export const SURFACE_ROLES: Readonly<Record<string, keyof ColorTokens>> = {
  [light.canvas]: "canvas",
  [light.surface]: "surface",
  [light.sunken]: "sunken",
  [light.border]: "border",
  [light.inputBorder]: "inputBorder",
  [light.divider]: "divider",
  [light.borderStrong]: "borderStrong",
  "#F3F4F6": "sunken",
  "#F3F5F8": "sunken",
  "#E5E7EB": "border",
  [light.accentSurface]: "accentSurface",
  [light.skeleton]: "skeleton",
  [light.brandBand]: "brandBand",
  [light.successSurface]: "successSurface",
  [light.warningSurface]: "warningSurface",
  [light.dangerSurface]: "dangerSurface",
  [light.infoSurface]: "infoSurface",
  "rgba(255,255,255,0.96)": "surface",
  "rgba(255,255,255,0.95)": "surface",
  "#0B0F1A": "canvas",
  "rgba(255,255,255,0.92)": "surface",
  "rgba(255,255,255,0.9)": "surface",
  "rgba(17,24,39,0.92)": "surface",
  "#111827": "elevated",
  "#1F2937": "elevated",
  "#030712": "canvas",
  "rgba(0,0,0,0.05)": "sunken",
  "rgba(0,0,0,0.08)": "sunken",
  "rgba(15,23,42,0.45)": "scrim",
  "rgba(0,0,0,0.6)": "scrim",
}

/** Literals used as text/icon colours → role. */
export const TEXT_ROLES: Readonly<Record<string, keyof ColorTokens>> = {
  [light.text]: "text",
  [light.textMuted]: "textMuted",
  [light.textSubtle]: "textSubtle",
  [light.placeholder]: "textSubtle",
  [light.accent]: "accent",
  [light.success]: "success",
  [light.warning]: "warning",
  [light.danger]: "danger",
  [light.info]: "info",
  [light.borderStrong]: "borderStrong",
  // Dark-scheme literals that may appear in already-dark regions.
  [dark.text]: "text",
  [dark.textMuted]: "textMuted",
  [dark.canvas]: "canvas",
  "#F9FAFB": "text",
  // Light grey once used for text on dark regions — keep it readable there.
  "#E5E7EB": "borderStrong",
  "#EF4444": "danger",
  "#10B981": "success",
  "#F59E0B": "warning",
  "#9CA3AF": "textSubtle",
  "#6B7280": "textMuted",
}

/**
 * On-brand literals: text and chips drawn on the brand band / accent.
 *
 * These are **not** a translation rule — the role tables above always win. They
 * exist so the audit can tell "white text on the brand band (correct in both
 * schemes)" apart from "an unmapped colour that silently keeps its light value".
 */
export const ON_BRAND_LITERALS: ReadonlySet<string> = new Set([
  "#fff",
  "#FFF",
  "#FFFFFF",
  "#FFFFFF",
  "rgba(255,255,255,0.9)",
  "rgba(255,255,255,0.88)",
  "rgba(255,255,255,0.85)",
  "rgba(255,255,255,0.8)",
  "rgba(255,255,255,0.78)",
  "rgba(255,255,255,0.75)",
  "rgba(255,255,255,0.7)",
  "rgba(255,255,255,0.6)",
  "rgba(255,255,255,0.55)",
  "rgba(255,255,255,0.15)",
  "rgba(255,255,255,0.14)",
  "rgba(255,255,255,0.12)",
  "rgba(255,255,255,0.10)",
  "rgba(255,255,255,0.08)",
  "rgba(255,255,255,0.18)",
  "#000",
  "#000000",
])
