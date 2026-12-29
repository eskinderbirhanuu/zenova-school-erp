import { createContext, useContext, useMemo, type ReactNode } from "react"
import { StyleSheet, useColorScheme } from "react-native"
import { withEthiopicFont, type AppLanguage } from "./ethiopicFont"
import { schemeStyleSheet } from "./scheme"
import { createStyleProxy } from "./styleProxy"
import { palette, type ColorTokens, type Scheme } from "./tokens"

/**
 * APU theming.
 *
 * The visual language is "calm enterprise, data-first": a neutral canvas, opaque
 * cards, one brand accent. A dark scheme therefore swaps **semantic roles**
 * from the token palette (see `tokens.ts`) rather than rewriting colours
 * ad hoc, so every surface, border and text role has exactly one value per
 * scheme and a palette change propagates everywhere at once.
 *
 * Two APIs are exported:
 *  - `AppThemeProvider` / `useTheme()` for explicit, semantic colours;
 *  - `createThemedStyles()` to declare a screen's stylesheet once and have it
 *    resolve to the active scheme's variant at render time.
 */

export type { Scheme } from "./tokens"
export { space, radius, type, elevation, motion, control, MIN_TOUCH_TARGET, HIT_SLOP, MAX_FONT_SCALE } from "./tokens"

let activeScheme: Scheme = "light"
let activeLanguage: AppLanguage = "en"
let ethiopicReady = false

/**
 * Typography follows the selected language: the bundled Ethiopic family is used
 * for Amharic only, and only once it has actually loaded (asking for an unloaded
 * family would silently lose the text's metrics on some devices).
 */
export function setActiveLanguage(language: AppLanguage): void {
  activeLanguage = language
}

export function setEthiopicFontsReady(ready: boolean): void {
  ethiopicReady = ready
}

/**
 * Declare a stylesheet once; reads resolve to the active scheme.
 *
 * The returned object is a proxy over the RN style registry, so
 * `style={styles.card}` keeps working exactly as before — every existing
 * component picks up dark mode without being refactored.
 */
export function createThemedStyles<T extends StyleSheet.NamedStyles<T>>(defs: T): T {
  const light = StyleSheet.create(defs)
  const dark = StyleSheet.create(schemeStyleSheet(defs as Record<string, unknown>, "dark") as T)
  return createStyleProxy(
    () => activeScheme === "dark",
    light,
    dark,
    (style) => withEthiopicFont(style, activeLanguage, ethiopicReady),
    // A stylesheet is declared once per module, so the overlay memo must be
    // reset when the inputs it reads change: the fonts finish loading after the
    // first render, and a language switch changes which family applies.
    () => `${activeLanguage}:${ethiopicReady ? "font" : "system"}`,
  )
}

/**
 * What `useTheme()` returns: every semantic role for the active scheme, plus the
 * handful of legacy aliases the not-yet-migrated screens read.
 */
export interface ThemePalette extends ColorTokens {
  scheme: Scheme
  /** @deprecated use `surface`. Card surface drawn over the canvas. */
  card: string
  /** @deprecated use `text`. */
  cardText: string
  /** @deprecated use `textMuted`. */
  cardMuted: string
  /** @deprecated use `border`. */
  cardBorder: string
  /** @deprecated use `sunken`. */
  inputBg: string
  /** @deprecated use `border`. */
  inputBorder: string
  /** @deprecated use `brandBandChip`. */
  chipOnGradient: string
}

function legacyAliases(tokens: ColorTokens, scheme: Scheme): ThemePalette {
  return {
    ...tokens,
    scheme,
    card: tokens.surface,
    cardText: tokens.text,
    cardMuted: tokens.textMuted,
    cardBorder: tokens.border,
    inputBg: tokens.sunken,
    inputBorder: tokens.border,
    chipOnGradient: tokens.brandBandChip,
  }
}

const lightPalette = legacyAliases(palette.light, "light")
const darkPalette = legacyAliases(palette.dark, "dark")

const ThemeContext = createContext<ThemePalette>(lightPalette)

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const scheme: Scheme = useColorScheme() === "dark" ? "dark" : "light"
  // Resolved during render, before children render, so every stylesheet created
  // below this point reads the same scheme. The provider's value change
  // re-renders consumers, which is what applies a scheme change at runtime.
  activeScheme = scheme
  const value = useMemo(() => (scheme === "dark" ? darkPalette : lightPalette), [scheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemePalette {
  return useContext(ThemeContext)
}
