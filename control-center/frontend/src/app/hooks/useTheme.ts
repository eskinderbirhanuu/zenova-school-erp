"use client"

import { useCallback, useEffect, useState } from "react"

/**
 * Telegram-style theme system: named themes in light/dark pairs, each driven
 * by an accent palette (CSS `--brand-rgb-*` triplets in globals.css) plus the
 * dark-surface token block. The choice persists in localStorage (`cc_theme`,
 * storing the theme id; legacy "light"/"dark" values are migrated).
 *
 * Class contract on <html>:
 *   - `theme-<id>` for every theme (default accent Day needs no CSS of its own)
 *   - `dark` for dark-mode themes, `light` for light ones (opts out of the
 *     prefers-color-scheme fallback in globals.css)
 * The boot script in layout.tsx applies the same rules before paint.
 */
export type ThemeId = "day" | "night" | "sky" | "ocean" | "mint" | "forest" | "glass" | "aurora"

/**
 * SURFACE AXIS — a second, independent appearance axis composing with any
 * theme above: the color theme owns hues/tokens, the surface style owns depth
 * (shadows, radii, translucency). Surface ids map to a `surface-<id>` class on
 * <html>; the default "flat" needs no CSS of its own. The choice persists in
 * localStorage (`cc_surface`). The boot script in layout.tsx mirrors this.
 */
export type SurfaceId = "flat" | "glass" | "clay" | "neumorph" | "skeuo"

export interface SurfaceMeta {
  id: SurfaceId
  name: string
  /** One-line description shown under the name in the settings picker. */
  description: string
}

export const SURFACES: SurfaceMeta[] = [
  { id: "flat",     name: "Flat",      description: "Default clean surfaces" },
  { id: "glass",    name: "Glass",     description: "Frosted translucent blur" },
  { id: "clay",     name: "Clay",      description: "Soft puffy lifted depth" },
  { id: "neumorph", name: "Neumorph",  description: "Extruded same-tone emboss" },
  { id: "skeuo",    name: "Skeuomorph", description: "Beveled realistic gradients" },
]

export interface ThemeMeta {
  id: ThemeId
  name: string
  mode: "light" | "dark"
  /** Theme the header quick-toggle switches to (its light/dark sibling). */
  sibling: ThemeId
  /** CSS background for the settings picker swatch. */
  swatch: string
}

export const THEMES: ThemeMeta[] = [
  { id: "day",    name: "Day",    mode: "light", sibling: "night",  swatch: "linear-gradient(135deg, #eef2ff 55%, #4f46e5 55%)" },
  { id: "night",  name: "Night",  mode: "dark",  sibling: "day",    swatch: "linear-gradient(135deg, #1e293b 55%, #818cf8 55%)" },
  { id: "sky",    name: "Sky",    mode: "light", sibling: "ocean",  swatch: "linear-gradient(135deg, #eff6ff 55%, #2563eb 55%)" },
  { id: "ocean",  name: "Ocean",  mode: "dark",  sibling: "sky",    swatch: "linear-gradient(135deg, #0f172a 55%, #60a5fa 55%)" },
  { id: "mint",   name: "Mint",   mode: "light", sibling: "forest", swatch: "linear-gradient(135deg, #ecfdf5 55%, #047857 55%)" },
  { id: "forest", name: "Forest", mode: "dark",  sibling: "mint",   swatch: "linear-gradient(135deg, #0f172a 55%, #34d399 55%)" },
  { id: "glass",  name: "Glass",  mode: "dark",  sibling: "aurora", swatch: "linear-gradient(135deg, rgba(51,65,85,0.5) 40%, #6366f1 75%, #22d3ee)" },
  { id: "aurora", name: "Aurora", mode: "light", sibling: "glass",  swatch: "linear-gradient(135deg, #eef2ff 30%, #c4b5fd 62%, #f9a8d4 90%)" },
]

const LEGACY: Record<string, ThemeId> = { light: "day", dark: "night" }

function normalize(raw: string | null): ThemeId | null {
  if (!raw) return null
  if (LEGACY[raw]) return LEGACY[raw]
  return THEMES.some((t) => t.id === raw) ? (raw as ThemeId) : null
}

function applyTheme(id: ThemeId) {
  if (typeof document === "undefined") return
  const meta = THEMES.find((t) => t.id === id)
  if (!meta) return
  const root = document.documentElement
  root.classList.remove(...THEMES.map((t) => `theme-${t.id}`))
  root.classList.add(`theme-${id}`)
  root.classList.toggle("dark", meta.mode === "dark")
  root.classList.toggle("light", meta.mode === "light")
}

function applySurface(id: SurfaceId) {
  if (typeof document === "undefined") return
  if (!SURFACES.some((s) => s.id === id)) return
  const root = document.documentElement
  root.classList.remove(...SURFACES.map((s) => `surface-${s.id}`))
  root.classList.add(`surface-${id}`)
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeId>("day")
  const [surface, setSurfaceState] = useState<SurfaceId>("flat")

  useEffect(() => {
    if (typeof window === "undefined") return
    let stored = normalize(localStorage.getItem("cc_theme"))
    if (!stored) {
      stored = window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day"
    }
    setThemeState(stored)
    applyTheme(stored)
    const rawSurface = localStorage.getItem("cc_surface")
    const storedSurface = SURFACES.some((s) => s.id === rawSurface) ? (rawSurface as SurfaceId) : "flat"
    setSurfaceState(storedSurface)
    applySurface(storedSurface)
  }, [])

  const setTheme = useCallback((id: ThemeId) => {
    if (!THEMES.some((t) => t.id === id)) return
    setThemeState(id)
    applyTheme(id)
    try {
      localStorage.setItem("cc_theme", id)
    } catch {
      /* storage unavailable — theme still applies for this session */
    }
  }, [])

  const setSurface = useCallback((id: SurfaceId) => {
    if (!SURFACES.some((s) => s.id === id)) return
    setSurfaceState(id)
    applySurface(id)
    try {
      localStorage.setItem("cc_surface", id)
    } catch {
      /* storage unavailable — surface still applies for this session */
    }
  }, [])

  const toggleMode = useCallback(() => {
    setThemeState((prev) => {
      const meta = THEMES.find((t) => t.id === prev) ?? THEMES[0]
      const next = meta.sibling
      applyTheme(next)
      try {
        localStorage.setItem("cc_theme", next)
      } catch {
        /* session-only */
      }
      return next
    })
  }, [])

  return { theme, setTheme, toggleMode, surface, setSurface }
}
