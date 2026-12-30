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

const lightColors: ColorTokens = {
  canvas: "#F3F5F9",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  sunken: "#EEF1F6",
  border: "#E1E6EE",
  borderStrong: "#7D8794",
  inputBorder: "#7D8794",
  divider: "#E7EBF2",
  text: "#0B1220",
  textMuted: "#46536A",
  textSubtle: "#5F6B7E",
  textInverse: "#FFFFFF",
  placeholder: "#5F6B7E",
  accent: "#1D5FE0",
  accentText: "#FFFFFF",
  accentSurface: "#E8F0FD",
  brandBand: "#0F3F73",
  brandBandText: "#FFFFFF",
  brandBandTextMuted: "rgba(255,255,255,0.82)",
  brandBandChip: "rgba(255,255,255,0.14)",
  success: "#13795B",
  successSurface: "#E4F5EE",
  warning: "#8A4E06",
  warningSurface: "#FDF1DE",
  danger: "#B4262A",
  dangerSurface: "#FCEBEB",
  info: "#0B6E9E",
  infoSurface: "#E7F4FA",
  focusRing: "#1D5FE0",
  skeleton: "#E3E8F0",
  scrim: "rgba(9,14,20,0.45)",
}

const darkColors: ColorTokens = {
  canvas: "#0A0E15",
  surface: "#131925",
  elevated: "#1A2231",
  sunken: "#0E131C",
  border: "#232C3C",
  borderStrong: "#6F7C90",
  inputBorder: "#6F7C90",
  divider: "#1B2330",
  text: "#F2F5FA",
  textMuted: "#9AA7B8",
  textSubtle: "#8895A8",
  textInverse: "#08111F",
  placeholder: "#8895A8",
  accent: "#5B9BFF",
  accentText: "#06101F",
  accentSurface: "#14233D",
  brandBand: "#101A28",
  brandBandText: "#FFFFFF",
  brandBandTextMuted: "rgba(255,255,255,0.78)",
  brandBandChip: "rgba(255,255,255,0.14)",
  success: "#3DD6A0",
  successSurface: "#0F2A22",
  warning: "#F5B544",
  warningSurface: "#2B2212",
  danger: "#FF7A72",
  dangerSurface: "#2D1717",
  info: "#4FB6E8",
  infoSurface: "#0F2530",
  focusRing: "#5B9BFF",
  skeleton: "#1D2636",
  scrim: "rgba(0,0,0,0.6)",
}

export const palette: Record<Scheme, ColorTokens> = { light: lightColors, dark: darkColors }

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
  /** Code/QR boxes (design 2026: 16). */
  code: 16,
  /** Buttons, inputs and text fields (design 2026: 18). */
  button: 18,
  field: 18,
  /** Language rows and chips (half of the 36-pt chip height). */
  chip: 18,
  /** The one card surface (design 2026: 24). */
  card: 24,
  /** The brand hero card (design 2026: 28). */
  hero: 28,
  /** Bottom sheets (design 2026: 32). */
  sheet: 32,
  pill: 999,
} as const

/**
 * Type scale. Body sits at 16 for comfortable reading; 12px is the floor for
 * content and is reserved for captions/micro labels that are never paragraphs.
 * Line heights are explicit so Amharic (taller glyphs) keeps breathing room.
 */
export const type = {
  /** The one big number on a screen — a balance, a total (design 2026: 36 / 800). */
  figure: { fontSize: 36, lineHeight: 42, fontWeight: "800", letterSpacing: -1 },
  /** Screen title (design 2026: 30 / 800 / -0.6 tracking). */
  display: { fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -0.6 },
  /** Card and section title (design 2026: 20 / 700). */
  title: { fontSize: 20, lineHeight: 26, fontWeight: "700", letterSpacing: -0.2 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  /** Money, IDs, dates — pairs with tabular figures at the call site. */
  data: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  /** Secondary paragraph copy (design 2026: 15 / 1.45). */
  bodySm: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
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

/** fast = feedback, base = state change, slow = entry/overlay, fade = calm partner cross-fade. */
export const motion = {
  fast: 120,
  base: 180,
  slow: 260,
  fade: 500,
} as const

/**
 * Fixed control sizes from the design bar (2026-12-29): 56-pt inputs, 52-pt
 * primary/secondary buttons, 48-pt comfortable targets and the 56-pt partner
 * strip. Screens read these instead of scattering numbers.
 */
export const control = {
  input: 60,
  button: 56,
  codeBox: 64,
  tabBar: 68,
  targetComfortable: 48,
  partnerStrip: 52,
  brandMark: 34,
  iconButton: 44,
  avatar: 44,
  segment: 40,
  listRow: 56,
  maxContentWidth: 480,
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
  [lightColors.canvas]: "canvas",
  [lightColors.surface]: "surface",
  [lightColors.sunken]: "sunken",
  [lightColors.border]: "border",
  [lightColors.inputBorder]: "inputBorder",
  [lightColors.divider]: "divider",
  [lightColors.borderStrong]: "borderStrong",
  "#F3F4F6": "sunken",
  "#F3F5F8": "sunken",
  "#E5E7EB": "border",
  [lightColors.accentSurface]: "accentSurface",
  [lightColors.skeleton]: "skeleton",
  [lightColors.brandBand]: "brandBand",
  [lightColors.successSurface]: "successSurface",
  [lightColors.warningSurface]: "warningSurface",
  [lightColors.dangerSurface]: "dangerSurface",
  [lightColors.infoSurface]: "infoSurface",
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
  [lightColors.text]: "text",
  [lightColors.textMuted]: "textMuted",
  [lightColors.textSubtle]: "textSubtle",
  [lightColors.placeholder]: "textSubtle",
  [lightColors.accent]: "accent",
  [lightColors.success]: "success",
  [lightColors.warning]: "warning",
  [lightColors.danger]: "danger",
  [lightColors.info]: "info",
  [lightColors.borderStrong]: "borderStrong",
  // Dark-scheme literals that may appear in already-dark regions.
  [darkColors.text]: "text",
  [darkColors.textMuted]: "textMuted",
  [darkColors.canvas]: "canvas",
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

/* ---------------------------------------------------------------------------
   Design tokens shared with the web app (frontend/src/styles/zenova-tokens.css).
   Restored by the 2026-12-27 review: the merge replaced the whole module with this
   half, which dropped space/radius/type/elevation/motion/palette and the colour
   helpers every mobile screen imports.
   ------------------------------------------------------------------------ */

export const light = {
  "brand-50": "#ecf6f3",
  "brand-100": "#cfe9e2",
  "brand-500": "#11705e",
  "brand-600": "#0d5b4c",
  "brand-700": "#094539",
  "ink-900": "#14201d",
  "ink-700": "#3b4a46",
  "ink-500": "#66736f",
  "ink-300": "#b9c4c1",
  "surface": "#ffffff",
  "canvas": "#f7f6f2",
  "line": "#e4e6e1",
  "hover": "#f0f2ee",
  "success": "#1f7a4d",
  "success-bg": "#e6f4ec",
  "warning": "#8f5b00",
  "warning-bg": "#fdf3dc",
  "danger": "#b3261e",
  "danger-bg": "#fbe9e7",
  "info": "#1d5fa8",
  "info-bg": "#e7f0fb",
  "focus": "#2f7fd1",
  "money": "#17663f",
  "font-latin": '"Inter", system-ui, sans-serif',
  "font-ge": '"Noto Sans Ethiopic", "Inter", system-ui, sans-serif',
  "fs-12": "12px",
  "fs-13": "13px",
  "fs-14": "14px",
  "fs-16": "16px",
  "fs-20": "20px",
  "fs-24": "24px",
  "fs-32": "32px",
  "sp-1": "4px",
  "sp-2": "8px",
  "sp-3": "12px",
  "sp-4": "16px",
  "sp-5": "24px",
  "sp-6": "32px",
  "r-sm": "10px",
  "r-md": "14px",
  "r-lg": "20px",
  "shadow-float": "0 12px 32px rgba(20, 32, 29, 0.12)",
  "dur": "180ms",
  "ease": "cubic-bezier(0.2, 0.7, 0.2, 1)",
  "topbar-h": "56px",
  "tabbar-h": "64px",
} as const;

/** Dark overrides. Apply on top of `light`. */
export const dark = {
  "brand-50": "#0f2a25",
  "brand-100": "#143a33",
  "brand-500": "#4fc3a8",
  "brand-600": "#6fd6bc",
  "brand-700": "#9ae6d4",
  "ink-900": "#eef3f1",
  "ink-700": "#c5d0cc",
  "ink-500": "#9aa8a4",
  "ink-300": "#3a4744",
  "surface": "#18201e",
  "canvas": "#101614",
  "line": "#2a3532",
  "hover": "#1d2725",
  "success": "#7fd8a6",
  "success-bg": "#16301f",
  "warning": "#f2c46b",
  "warning-bg": "#33280f",
  "danger": "#ff9b92",
  "danger-bg": "#3a1c1a",
  "info": "#8ec1ff",
  "info-bg": "#172a40",
  "focus": "#8ec1ff",
  "money": "#7fd8a6",
  "shadow-float": "0 12px 32px rgba(0, 0, 0, 0.5)",
} as const;

/** Glass (the `frosted` theme). Overrides on top of `light`. Chrome only; data surfaces stay solid. */
export const glass = {
  "surface": "rgba(255, 255, 255, 0.66)",
  "canvas": "linear-gradient(160deg, #e9f3ef, #f7f6f2 60%)",
  "line": "rgba(20, 32, 29, 0.1)",
} as const;

export type TokenName = keyof typeof light
export type ThemeMode = "light" | "dark"

/** Resolve the full token set for a mode, with glass applied on top when requested. */
export function resolveTokens(mode: ThemeMode, withGlass = false): Record<TokenName, string> {
  const base: Record<string, string> = { ...light, ...(mode === "dark" ? dark : {}) }
  if (withGlass) Object.assign(base, glass)
  return base as Record<TokenName, string>
}
