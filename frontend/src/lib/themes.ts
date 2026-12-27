/**
 * ZENOVA theme engine — registry + persistence + application.
 *
 * Rules (docs/DESIGN_SYSTEM.md):
 * - The default is `auto`: plain Light/Dark that follows the device. No glass, no gradients.
 * - Each theme is defined ONLY by tokens (globals.css `[data-theme="…"]` blocks). Adding a theme
 *   means adding one CSS block + one entry in THEMES below — never component changes.
 * - Data surfaces (tables, forms, money) stay solid in every theme; glass affects chrome only.
 * - Applied to `data-theme` on <html> before first paint by the inline script in app/layout.tsx.
 */

export type ThemeId =
  | "auto"        // follows the device (default) — plain light/dark
  | "light"
  | "dark"
  | "high-contrast"
  | "frosted"
  | "paper"
  | "graphite"
  | "carbon"
  | "slate"

export interface ThemeMeta {
  id: ThemeId
  label: string
  description: string
  /** true when the theme forces dark surfaces regardless of the device */
  dark: boolean
  /** decorative/translucent — honors "Reduce effects" */
  glass: boolean
}

export const THEMES: ThemeMeta[] = [
  { id: "auto", label: "Auto", description: "Follows your device (light or dark)", dark: false, glass: false },
  { id: "light", label: "Light", description: "Clean, high-clarity default", dark: false, glass: false },
  { id: "dark", label: "Dark", description: "True dark surfaces, low glare", dark: true, glass: false },
  { id: "high-contrast", label: "High contrast", description: "Maximum readability — bright classrooms, accessibility", dark: false, glass: false },
  { id: "frosted", label: "Frosted", description: "Soft translucent chrome over a calm gradient; data areas stay solid", dark: false, glass: true },
  { id: "paper", label: "Paper", description: "Warm off-white, low glare — easy on the eyes for long reading", dark: false, glass: false },
  { id: "graphite", label: "Graphite", description: "Calm neutral dark, reduced glare for long sessions", dark: true, glass: false },
  { id: "carbon", label: "Carbon", description: "Deep neutral dark with a confident accent — dashboards and analytics", dark: true, glass: false },
  { id: "slate", label: "Slate", description: "Cool blue-grey, solid and professional", dark: false, glass: false },
]

export const DEFAULT_THEME: ThemeId = "auto"

/**
 * Glass (the `frosted` theme) is optional. It ships behind this build-time flag, which is off unless
 * NEXT_PUBLIC_ZENOVA_GLASS=1. With the flag off, Glass is hidden from the picker and a stored Glass
 * choice falls back to the default.
 */
export const GLASS_THEMES_ENABLED = process.env.NEXT_PUBLIC_ZENOVA_GLASS === "1"

/** Themes the picker may offer. Pass the flag explicitly in tests. */
export function availableThemes(glassEnabled: boolean = GLASS_THEMES_ENABLED): ThemeMeta[] {
  return THEMES.filter((t) => glassEnabled || !t.glass)
}

/** Themes whose surfaces are dark — they also get the `.dark` class so legacy
 * `dark:` Tailwind utilities and token overrides stay consistent. */
export const DARK_THEMES: readonly ThemeId[] = ["dark", "graphite", "carbon"]

export function isDarkTheme(theme: ThemeId): boolean {
  return DARK_THEMES.includes(theme)
}

const STORAGE_KEY = "zenova-theme"
const REDUCE_KEY = "zenova-reduce-effects"

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return !!value && THEMES.some((t) => t.id === value)
}

/** Read the saved theme; falls back to the default when storage is blocked or invalid. */
export function readStoredTheme(glassEnabled: boolean = GLASS_THEMES_ENABLED): ThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!isThemeId(raw)) return DEFAULT_THEME
    const glass = THEMES.find((t) => t.id === raw)?.glass ?? false
    return glass && !glassEnabled ? DEFAULT_THEME : raw
  } catch {
    return DEFAULT_THEME
  }
}

export function writeStoredTheme(theme: ThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch { /* storage blocked — session-only choice */ }
}

export function readReduceEffects(): boolean {
  try {
    return localStorage.getItem(REDUCE_KEY) === "1"
  } catch {
    return false
  }
}

export function writeReduceEffects(on: boolean): void {
  try {
    localStorage.setItem(REDUCE_KEY, on ? "1" : "0")
  } catch { /* ignore */ }
}

export function prefersDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false
}

/**
 * Apply a theme to the document. Kept framework-free so the no-flash inline
 * script in app/layout.tsx shares the exact same logic shape.
 */
export function applyTheme(theme: ThemeId): void {
  if (typeof document === "undefined") return
  const root = document.documentElement
  const resolved = theme === "auto" ? (prefersDark() ? "dark" : "light") : theme
  root.setAttribute("data-theme", theme)
  // The existing Tailwind variant keys dark mode off the `.dark` class — keep it in sync for
  // every dark-surfaced theme (dark, graphite, carbon) and for auto-resolved system dark.
  // high-contrast/paper/slate/frosted are light-based by design.
  if (resolved === "dark" || isDarkTheme(theme)) {
    root.classList.add("dark")
  } else {
    root.classList.remove("dark")
  }
}

export { STORAGE_KEY, REDUCE_KEY }
