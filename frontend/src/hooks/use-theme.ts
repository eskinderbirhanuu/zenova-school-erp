"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import api from "@/services/api"
import { useOptionalAuth } from "@/services/auth-context"

/**
 * ZENOVA ERP theme system — a port of the Control Center's 8-theme registry
 * onto this app's HSL token layer (globals.css). Each theme id maps to a
 * `theme-<id>` class on <html>; dark themes additionally get the `.dark`
 * class that drives the dark token block. The choice persists in
 * localStorage (`erp_theme`) and falls back to the OS preference when the
 * visitor has never picked a theme. The boot script in app/layout.tsx applies
 * the same rules before paint so there is no flash.
 *
 * Day/Night are this app's native blue and need no CSS of their own; the
 * other themes override the brand triplets (and, for the two glass themes,
 * surface translucency + backdrop) in globals.css.
 *
 * SURFACE AXIS — a second, independent appearance axis composing with any
 * color theme: the color theme owns hues/tokens, the surface style owns
 * depth (shadows, radii, translucency). Surface ids map to a `surface-<id>`
 * class on <html> (default "flat" needs no CSS) and persist in localStorage
 * (`erp_surface`). The boot script in app/layout.tsx mirrors this.
 */
export type ThemeId = "day" | "night" | "sky" | "ocean" | "mint" | "forest" | "glass" | "aurora"
export type SurfaceId = "flat" | "glass" | "clay" | "neumorph" | "skeuo"

export interface SurfaceMeta {
  id: SurfaceId
  name: string
  /** CSS background for the picker swatch. */
  swatch: string
  /** One-line description shown in the picker. */
  blurb: string
}

export const SURFACES: SurfaceMeta[] = [
  { id: "flat",     name: "Flat",       swatch: "linear-gradient(135deg, #ffffff, #e2e8f0)",                    blurb: "Clean, no depth" },
  { id: "glass",    name: "Glass",      swatch: "linear-gradient(135deg, rgba(255,255,255,0.45), rgba(148,163,184,0.55))", blurb: "Frosted translucency" },
  { id: "clay",     name: "Clay",       swatch: "linear-gradient(145deg, #e0e7ff, #c7d2fe)",                    blurb: "Soft puffy depth" },
  { id: "neumorph", name: "Neumorph",   swatch: "linear-gradient(135deg, #e2e8f0 50%, #f8fafc 50%)",            blurb: "Extruded same-tone" },
  { id: "skeuo",    name: "Skeuomorph", swatch: "linear-gradient(180deg, #f8fafc, #cbd5e1)",                    blurb: "Beveled realism" },
]

export interface ThemeMeta {
  id: ThemeId
  name: string
  mode: "light" | "dark"
  /** CSS background for the picker swatch. */
  swatch: string
}

export const DARK_THEMES: ReadonlySet<ThemeId> = new Set(["night", "ocean", "forest", "glass"])

export const THEMES: ThemeMeta[] = [
  { id: "day",    name: "Day",    mode: "light", swatch: "linear-gradient(135deg, #eff6ff 55%, #2563eb 55%)" },
  { id: "night",  name: "Night",  mode: "dark",  swatch: "linear-gradient(135deg, #0f172a 55%, #60a5fa 55%)" },
  { id: "sky",    name: "Sky",    mode: "light", swatch: "linear-gradient(135deg, #eef2ff 55%, #4f46e5 55%)" },
  { id: "ocean",  name: "Ocean",  mode: "dark",  swatch: "linear-gradient(135deg, #1e1b4b 55%, #818cf8 55%)" },
  { id: "mint",   name: "Mint",   mode: "light", swatch: "linear-gradient(135deg, #ecfdf5 55%, #047857 55%)" },
  { id: "forest", name: "Forest", mode: "dark",  swatch: "linear-gradient(135deg, #0f172a 55%, #34d399 55%)" },
  { id: "glass",  name: "Glass",  mode: "dark",  swatch: "linear-gradient(135deg, rgba(51,65,85,0.5) 40%, #6366f1 75%, #22d3ee)" },
  { id: "aurora", name: "Aurora", mode: "light", swatch: "linear-gradient(135deg, #eef2ff 30%, #c4b5fd 62%, #f9a8d4 90%)" },
]

const STORAGE_KEY = "erp_theme"
const SURFACE_STORAGE_KEY = "erp_surface"

const LEGACY: Record<string, ThemeId> = { light: "day", dark: "night" }

/**
 * Per-user persistence (UI audit F1-B, brief Phase 4.6): when the visitor is
 * signed in, preferences are stored under user-namespaced keys so they follow
 * the account on shared school computers instead of the machine. Signed-out
 * visitors (e.g. the login page) and the pre-paint boot script keep using the
 * browser-global keys, which act as the pre-auth default.
 *
 * SERVER SYNC (UI audit F1-B): localStorage stays the immediate cache; when
 * signed in the server (`/users/me/preferences`) is the source of truth. On
 * load the stored server prefs are adopted if they differ from the local
 * cache, and every local change is best-effort PUT back so the choice follows
 * the account across devices.
 */
function themeKeyFor(userId?: string | null): string {
  return userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY
}
function surfaceKeyFor(userId?: string | null): string {
  return userId ? `${SURFACE_STORAGE_KEY}:${userId}` : SURFACE_STORAGE_KEY
}

function normalize(raw: string | null): ThemeId | null {
  if (!raw) return null
  if (LEGACY[raw]) return LEGACY[raw]
  return THEMES.some((t) => t.id === raw) ? (raw as ThemeId) : null
}

function applyTheme(id: ThemeId) {
  if (typeof document === "undefined") return
  if (!THEMES.some((t) => t.id === id)) return
  const root = document.documentElement
  root.classList.remove(...THEMES.map((t) => `theme-${t.id}`))
  root.classList.add(`theme-${id}`)
  root.classList.toggle("dark", DARK_THEMES.has(id))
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

  // Optional auth read: undefined outside a provider (signed-out surfaces)
  // → per-browser keys. Signed-in → per-user keys (F1-B).
  const auth = useOptionalAuth()
  const userId = auth?.user?.id ?? null

  // Latest-applied refs so the server-sync effect can compare against the
  // current choice without re-running on every state change.
  const themeRef = useRef(theme)
  const surfaceRef = useRef(surface)
  // Ref writes belong in an effect, not in the render body (react-hooks/refs):
  // mutating a ref while rendering is not idempotent and breaks the compiler's
  // render purity assumptions. The refs still hold the last committed choice
  // when the server-sync effect below runs, which is exactly what it compares.
  useEffect(() => {
    themeRef.current = theme
  }, [theme])
  useEffect(() => {
    surfaceRef.current = surface
  }, [surface])

  // Server is the source of truth when signed in: pull stored prefs once per
  // sign-in and adopt them when they differ from the local cache. Best-effort —
  // offline or nothing-saved-yet keeps the localStorage values.
  useEffect(() => {
    if (!userId || typeof window === "undefined") return
    let cancelled = false
    api
      .get("/users/me/preferences")
      .then((res) => {
        if (cancelled) return
        const prefs = res?.data
        if (!prefs || typeof prefs !== "object") return
        const serverTheme = normalize(typeof prefs.theme === "string" ? prefs.theme : null)
        if (serverTheme && serverTheme !== themeRef.current) {
          setThemeState(serverTheme)
          applyTheme(serverTheme)
          try {
            localStorage.setItem(themeKeyFor(userId), serverTheme)
          } catch {
            /* storage unavailable — theme still applies for this session */
          }
        }
        const rawServerSurface = typeof prefs.surface === "string" ? prefs.surface : null
        const serverSurface = SURFACES.some((s) => s.id === rawServerSurface)
          ? (rawServerSurface as SurfaceId)
          : null
        if (serverSurface && serverSurface !== surfaceRef.current) {
          setSurfaceState(serverSurface)
          applySurface(serverSurface)
          try {
            localStorage.setItem(surfaceKeyFor(userId), serverSurface)
          } catch {
            /* storage unavailable — surface still applies for this session */
          }
        }
      })
      .catch(() => {
        /* offline or nothing saved yet — keep localStorage values */
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  // Best-effort push of local changes back to the server (partial body — the
  // backend merges, so the two axes persist independently).
  const persistToServer = useCallback(
    (prefs: Record<string, string>) => {
      if (!userId) return
      api.put("/users/me/preferences", prefs).catch(() => {
        /* local change already applied; next load pulls server state */
      })
    },
    [userId],
  )

  useEffect(() => {
    if (typeof window === "undefined") return
    const tKey = themeKeyFor(userId)
    const sKey = surfaceKeyFor(userId)

    // react-hooks/set-state-in-effect: the two setState calls below adopt a
    // value read from an EXTERNAL store (localStorage/matchMedia) once per
    // sign-in, which is the documented purpose of an effect. The alternative
    // (useSyncExternalStore) cannot express the write-back + <html> class sync
    // this hook also owns, and a lazy useState initialiser cannot react to a
    // userId change after mount. The reads are keyed on [userId], so this runs
    // at most once per account per mount — not a cascading-render loop.
    /* eslint-disable react-hooks/set-state-in-effect */
    let stored = normalize(localStorage.getItem(tKey))
    if (!stored && userId) {
      // First load for this account: adopt the browser-global preference as
      // the user's own, so the migration never loses an existing choice.
      stored = normalize(localStorage.getItem(STORAGE_KEY))
      if (stored) {
        try {
          localStorage.setItem(tKey, stored)
        } catch {
          /* storage unavailable — theme still applies for this session */
        }
      }
    }
    if (!stored) {
      stored = window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day"
    }
    setThemeState(stored)
    applyTheme(stored)

    let rawSurface = localStorage.getItem(sKey)
    if (!rawSurface && userId) {
      rawSurface = localStorage.getItem(SURFACE_STORAGE_KEY)
      if (rawSurface && SURFACES.some((s) => s.id === rawSurface)) {
        try {
          localStorage.setItem(sKey, rawSurface)
        } catch {
          /* storage unavailable — surface still applies for this session */
        }
      }
    }
    const storedSurface = SURFACES.some((s) => s.id === rawSurface) ? (rawSurface as SurfaceId) : "flat"
    setSurfaceState(storedSurface)
    applySurface(storedSurface)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [userId])

  const setTheme = useCallback(
    (id: ThemeId) => {
      if (!THEMES.some((t) => t.id === id)) return
      setThemeState(id)
      applyTheme(id)
      try {
        localStorage.setItem(themeKeyFor(userId), id)
      } catch {
        /* storage unavailable — theme still applies for this session */
      }
      persistToServer({ theme: id })
    },
    [userId, persistToServer],
  )

  const setSurface = useCallback(
    (id: SurfaceId) => {
      if (!SURFACES.some((s) => s.id === id)) return
      setSurfaceState(id)
      applySurface(id)
      try {
        localStorage.setItem(surfaceKeyFor(userId), id)
      } catch {
        /* storage unavailable — surface still applies for this session */
      }
      persistToServer({ surface: id })
    },
    [userId, persistToServer],
  )

  return { theme, setTheme, surface, setSurface }
}
