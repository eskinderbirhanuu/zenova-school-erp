"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  DEFAULT_THEME, applyTheme, isDarkTheme, prefersDark, readReduceEffects, readStoredTheme,
  writeReduceEffects, writeStoredTheme, type ThemeId,
} from "@/lib/themes"

interface ThemeContextValue {
  /** the user's choice — may be "auto" */
  theme: ThemeId
  /** what actually renders ("light"/"dark" after resolving auto) */
  resolvedTheme: "light" | "dark"
  setTheme: (t: ThemeId) => void
  /** manual accessibility switch: no blur/translucency, solid surfaces */
  reduceEffects: boolean
  setReduceEffects: (on: boolean) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  // The inline no-flash script already set data-theme before paint; mirror it into state.
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME)
  const [reduceEffects, setReduceState] = useState(false)
  const [systemDark, setSystemDark] = useState(false)

  useEffect(() => {
    const stored = readStoredTheme()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage/matchMedia are browser-only; reading them after mount keeps the server render stable.
    setThemeState(stored)
    setReduceState(readReduceEffects())
    setSystemDark(prefersDark())

    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onSystem = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    media.addEventListener("change", onSystem)
    return () => media.removeEventListener("change", onSystem)
  }, [])

  const resolvedTheme: "light" | "dark" =
    theme === "auto" ? (systemDark ? "dark" : "light") : isDarkTheme(theme) ? "dark" : "light"

  // re-apply when either the choice or the system preference changes
  useEffect(() => {
    applyTheme(theme)
  }, [theme, systemDark])

  const setTheme = useCallback((t: ThemeId) => {
    setThemeState(t)
    writeStoredTheme(t)
    applyTheme(t)
  }, [])

  const setReduceEffects = useCallback((on: boolean) => {
    setReduceState(on)
    writeReduceEffects(on)
    document.documentElement.classList.toggle("reduce-effects", on)
  }, [])

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, reduceEffects, setReduceEffects }),
    [theme, resolvedTheme, setTheme, reduceEffects, setReduceEffects],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>")
  return ctx
}
