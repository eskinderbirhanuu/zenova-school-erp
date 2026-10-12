import { createContext, useContext, useMemo, type ReactNode } from "react"
import { StyleSheet, useColorScheme } from "react-native"
import { darkStyleSheet } from "./darkPaletteMap"
import { withEthiopicFont, type AppLanguage } from "./ethiopicFont"
import { createStyleProxy } from "./styleProxy"

/**
 * APU theming.
 *
 * The app's visual language is "school-branded gradient + light glass cards".
 * A dark scheme therefore only has to change the *surface* colours (cards,
 * inputs, borders) and the text that sits on them — everything drawn directly on
 * the gradient stays white in both schemes, so a school's brand colours keep
 * working.
 *
 * Two APIs are exported:
 *  - `AppThemeProvider` / `useTheme()` for explicit, semantic colours;
 *  - `createThemedStyles()` to declare a screen's stylesheet once and have it
 *    resolve to the active scheme's variant at render time (no duplicated style
 *    blocks, no per-component plumbing).
 */

export type Scheme = "light" | "dark"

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
  const dark = StyleSheet.create(darkStyleSheet(defs as Record<string, unknown>) as T)
  return createStyleProxy(
    () => activeScheme === "dark",
    light,
    dark,
    (style) => withEthiopicFont(style, activeLanguage, ethiopicReady),
  )
}

export interface ThemePalette {
  scheme: Scheme
  /** Card surface drawn over the gradient. */
  card: string
  cardText: string
  cardMuted: string
  cardBorder: string
  inputBg: string
  inputBorder: string
  placeholder: string
  /** Text/chrome drawn directly on the school gradient. */
  onGradient: string
  onGradientMuted: string
  chipOnGradient: string
  divider: string
  danger: string
  success: string
  warning: string
}

const lightPalette: ThemePalette = {
  scheme: "light",
  card: "rgba(255,255,255,0.96)",
  cardText: "#0B0F1A",
  cardMuted: "#6B7280",
  cardBorder: "#E5E7EB",
  inputBg: "#F3F4F6",
  inputBorder: "#E5E7EB",
  placeholder: "#9CA3AF",
  onGradient: "#FFFFFF",
  onGradientMuted: "rgba(255,255,255,0.85)",
  chipOnGradient: "rgba(255,255,255,0.15)",
  divider: "#E5E7EB",
  danger: "#EF4444",
  success: "#10B981",
  warning: "#F59E0B",
}

const darkPalette: ThemePalette = {
  scheme: "dark",
  card: "rgba(17,24,39,0.92)",
  cardText: "#F9FAFB",
  cardMuted: "#9CA3AF",
  cardBorder: "rgba(255,255,255,0.14)",
  inputBg: "#1F2937",
  inputBorder: "rgba(255,255,255,0.18)",
  placeholder: "#6B7280",
  onGradient: "#FFFFFF",
  onGradientMuted: "rgba(255,255,255,0.85)",
  chipOnGradient: "rgba(255,255,255,0.15)",
  divider: "rgba(255,255,255,0.14)",
  danger: "#F87171",
  success: "#34D399",
  warning: "#FBBF24",
}

const ThemeContext = createContext<ThemePalette>(lightPalette)

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const scheme: Scheme = useColorScheme() === "dark" ? "dark" : "light"
  // Resolved during render, before children render, so every stylesheet created
  // below this point reads the same scheme. The provider's value change
  // re-renders consumers, which is what applies a scheme change at runtime.
  activeScheme = scheme
  const palette = useMemo(() => (scheme === "dark" ? darkPalette : lightPalette), [scheme])
  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemePalette {
  return useContext(ThemeContext)
}
