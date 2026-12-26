/*
 * ZENOVA design tokens for the mobile app. Same names and values as
 * frontend/src/styles/zenova-tokens.css (the web source of truth).
 * frontend/src/test/design-tokens.test.ts fails if the two drift apart.
 *
 * Keys keep the CSS variable names without the leading "--", so
 * `tokens.light["brand-500"]` is the same token as `var(--brand-500)` on web.
 */

/** Light values for every token: colour, type, space, radius, elevation, motion, chrome. */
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
