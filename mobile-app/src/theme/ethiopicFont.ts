/**
 * Ethiopic typography.
 *
 * Amharic needs a font that actually contains Ge'ez glyphs; the Android system
 * font does on most devices, but the rendering and metrics differ per OEM. APU
 * therefore bundles Noto Sans Ethiopic (SIL OFL, see
 * `mobile-app/assets/fonts/OFL.txt`) and applies it **only when Amharic is
 * selected**, so Latin-only users keep the platform look.
 *
 * Pure module (no React Native / Expo imports) so the rules are unit-testable.
 */

export type AppLanguage = "en" | "am" | "om" | "ti"

export const ETHIOPIC_FAMILIES = {
  regular: "NotoSansEthiopic_400Regular",
  semiBold: "NotoSansEthiopic_600SemiBold",
  bold: "NotoSansEthiopic_700Bold",
} as const

/** Only these three weights are bundled; everything else maps to the nearest. */
export function ethiopicFamilyFor(weight: unknown): string {
  const numeric = typeof weight === "number" ? weight : Number.parseInt(String(weight ?? ""), 10)
  if (!Number.isFinite(numeric)) return ETHIOPIC_FAMILIES.regular
  if (numeric >= 700) return ETHIOPIC_FAMILIES.bold
  if (numeric >= 500) return ETHIOPIC_FAMILIES.semiBold
  return ETHIOPIC_FAMILIES.regular
}

const TEXT_PROPS = ["fontSize", "color", "textAlign", "lineHeight", "letterSpacing", "textTransform"]

/** Does this style describe text rather than a container/border/decoration? */
export function isTextStyle(style: unknown): boolean {
  if (!style || typeof style !== "object" || Array.isArray(style)) return false
  return TEXT_PROPS.some((prop) => Object.prototype.hasOwnProperty.call(style, prop))
}

/**
 * Return the style to use for the active language.
 *
 * Rules:
 *  - English (or the font not yet loaded) → unchanged;
 *  - a style that already sets `fontFamily` (e.g. the monospace code fields)
 *    keeps its own family;
 *  - text styles otherwise get the bundled Ethiopic family matching their
 *    weight, and `fontWeight` is dropped so the correct static instance is used
 *    instead of an Android synthetic bold.
 */
export function withEthiopicFont<T>(
  style: T,
  language: AppLanguage,
  fontReady: boolean,
): T {
  if ((language !== "am" && language !== "ti") || !fontReady) return style
  if (!isTextStyle(style)) return style
  const record = style as unknown as Record<string, unknown>
  if (record.fontFamily) return style
  const { fontWeight: _dropped, ...rest } = record
  return { ...rest, fontFamily: ethiopicFamilyFor(record.fontWeight) } as unknown as T
}
