import {
  contrastRatio,
  isHex,
  mixHex,
  palette,
  readableOn,
  type Scheme,
} from "./tokens.ts"

/**
 * Legacy colour aliases, now derived from the token palette so they can never
 * drift from the design language. Screens are being migrated to read roles from
 * `useTheme()` directly; these keys keep the un-migrated ones compiling with
 * correct values in the meantime.
 */
export const colors = {
  background: palette.light.canvas,
  surface: palette.light.surface,
  surfaceDark: palette.light.elevated,
  primary: palette.light.accent,
  secondary: "#0F4C97",
  accent: "#2C74E0",
  accentSurface: palette.light.accentSurface,
  warning: palette.light.warning,
  warningSurface: palette.light.warningSurface,
  textPrimary: palette.light.text,
  textSecondary: palette.light.textMuted,
  textOnDark: palette.light.brandBandText,
  textMutedDark: "rgba(255,255,255,0.55)",
  border: palette.light.border,
  borderStrong: palette.light.borderStrong,
  inputBorder: palette.light.inputBorder,
  borderDark: "rgba(255,255,255,0.10)",
  error: palette.light.danger,
  success: palette.light.success,
  chipBg: "rgba(255,255,255,0.10)",
  /** Text/icon tints drawn on the brand band (light → strong). */
  onBand: "rgba(255,255,255,0.9)",
  onBandSoft: "rgba(255,255,255,0.82)",
  onBandMuted: "rgba(255,255,255,0.72)",
  onBandFaint: "rgba(255,255,255,0.5)",
  onBandGhost: "rgba(255,255,255,0.35)",
  /** Translucent band chrome: wells, borders, chips, warning chip. */
  bandWell: "rgba(255,255,255,0.06)",
  bandBorder: "rgba(255,255,255,0.12)",
  bandBorderStrong: "rgba(255,255,255,0.18)",
  bandWarningChip: "rgba(245,158,11,0.35)",
  /** Softer band text (subtitles under the header title). */
  bandTextSoft: "rgba(255,255,255,0.78)",
  /** Recessed background for segmented wells on a light card. */
  sunken: mixHex(palette.light.surface, "#000000", 0.06),
  /** Always-dark regions (camera wells) — correct in both schemes. */
  black: "#000000",
} as const

/** The default brand band — one blue family, deep to light. No rainbow stops. */
export const gradientColors = [palette.light.brandBand, colors.secondary, colors.primary, colors.accent] as const

export interface SchoolBranding {
  logo_url?: string | null
  primary_color?: string | null
  secondary_color?: string | null
  accent_color?: string | null
  tagline?: string | null
}

export interface SchoolTheme {
  /** Brand accent as supplied (or the ZENOVA default). */
  primary: string
  secondary: string
  accent: string
  /** Text/icon colour to use **on** `primary` — contrast-checked for WCAG AA. */
  primaryText: string
  /** `primary` darkened until it is readable **on** a card surface. */
  primaryOnSurface: string
  logoUrl: string | null
  tagline: string | null
  /** Four-stop brand band, always one colour family (calm by construction). */
  gradient: [string, string, string, string]
}

/**
 * Darken a colour until it reads as text/icons on a light card surface.
 * A brand colour that is already readable is returned unchanged.
 */
export function readableAccentOn(hex: string, surface: string, minimum = 4.5): string {
  if (!isHex(hex)) return hex
  let candidate = hex
  for (let step = 0; step < 12 && contrastRatio(candidate, surface) < minimum; step += 1) {
    candidate = mixHex(candidate, "#000000", 0.18)
  }
  return candidate
}

/** One-family brand band derived from the school's accents. */
export function brandBandFor(primary: string, accent: string): [string, string, string, string] {
  const base = isHex(primary) ? primary : palette.light.accent
  const tip = isHex(accent) ? accent : palette.light.accent
  return [
    mixHex(base, "#000000", 0.42),
    mixHex(base, "#000000", 0.18),
    base,
    mixHex(tip, "#FFFFFF", 0.12),
  ]
}

export function defaultTheme(scheme: Scheme = "light"): SchoolTheme {
  const surface = palette[scheme].surface
  const primary = palette[scheme].accent
  return {
    primary,
    secondary: scheme === "light" ? colors.secondary : "#3F7FD1",
    accent: scheme === "light" ? colors.accent : "#8FBAFF",
    primaryText: palette[scheme].accentText,
    primaryOnSurface: readableAccentOn(primary, surface),
    logoUrl: null,
    tagline: null,
    gradient: brandBandFor(primary, scheme === "light" ? colors.accent : "#8FBAFF"),
  }
}

/**
 * Build a school-branded theme.
 *
 * Every supplied colour is validated as a hex literal; anything malformed falls
 * back to ZENOVA defaults. Readability is guaranteed **by construction** rather
 * than by rejecting a school's brand: the text colour placed on top of the
 * brand (`primaryText`) and the accent variant used on card surfaces
 * (`primaryOnSurface`) are both computed to clear WCAG AA against what they sit
 * on, so an arbitrary school palette can never produce unreadable UI.
 */
export function themeFromBranding(
  branding: SchoolBranding | null | undefined,
  scheme: Scheme = "light",
): SchoolTheme {
  const theme = defaultTheme(scheme)
  if (!branding) return theme

  const surface = palette[scheme].surface
  const candidate = {
    primary: isHex(branding.primary_color) ? branding.primary_color.trim() : null,
    secondary: isHex(branding.secondary_color) ? branding.secondary_color.trim() : null,
    accent: isHex(branding.accent_color) ? branding.accent_color.trim() : null,
  }

  if (candidate.primary) theme.primary = candidate.primary
  if (candidate.secondary) theme.secondary = candidate.secondary
  if (candidate.accent) theme.accent = candidate.accent

  theme.primaryText = readableOn(theme.primary)
  theme.primaryOnSurface = readableAccentOn(theme.primary, surface)
  theme.gradient = brandBandFor(theme.primary, theme.accent)

  theme.logoUrl = branding.logo_url && branding.logo_url.length > 0 ? branding.logo_url : null
  theme.tagline = branding.tagline && branding.tagline.length > 0 ? branding.tagline : null
  return theme
}
