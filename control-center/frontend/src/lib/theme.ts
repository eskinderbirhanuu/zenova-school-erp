"use client"

import { useCallback, useSyncExternalStore } from "react"

/** Light / Dark / System plus one accent preset. Stored per device. */
export type ThemeMode = "light" | "dark" | "system"
export type Accent = "navy" | "gold" | "teal"

export const THEME_KEY = "zenova-cc-theme"
export const ACCENT_KEY = "zenova-cc-accent"
const EVENT = "zenova-cc-theme-change"

const MEDIA = "(prefers-color-scheme: dark)"

function readMode(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_KEY)
    return raw === "light" || raw === "dark" || raw === "system" ? raw : "system"
  } catch {
    return "system"
  }
}

function readAccent(): Accent {
  try {
    const raw = localStorage.getItem(ACCENT_KEY)
    return raw === "gold" || raw === "teal" ? raw : "navy"
  } catch {
    return "navy"
  }
}

export function resolveDark(mode: ThemeMode): boolean {
  if (mode === "dark") return true
  if (mode === "light") return false
  return typeof window !== "undefined" && window.matchMedia(MEDIA).matches
}

export function applyTheme(mode: ThemeMode, accent: Accent): void {
  if (typeof document === "undefined") return
  const root = document.documentElement
  root.classList.toggle("dark", resolveDark(mode))
  root.classList.toggle("accent-gold", accent === "gold")
  root.classList.toggle("accent-teal", accent === "teal")
  root.dataset.themeMode = mode
  root.dataset.accent = accent
}

function emit(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(MEDIA)
  const onMedia = () => {
    applyTheme(readMode(), readAccent())
    onChange()
  }
  window.addEventListener(EVENT, onChange)
  window.addEventListener("storage", onChange)
  media.addEventListener("change", onMedia)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener("storage", onChange)
    media.removeEventListener("change", onMedia)
  }
}

export function setThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, mode)
  } catch {
    // private mode: apply for this view only
  }
  applyTheme(mode, readAccent())
  emit()
}

export function setAccent(accent: Accent): void {
  try {
    localStorage.setItem(ACCENT_KEY, accent)
  } catch {
    // ignore
  }
  applyTheme(readMode(), accent)
  emit()
}

export interface ThemeState {
  mode: ThemeMode
  accent: Accent
  dark: boolean
}

export function useTheme(): ThemeState & { setMode: (m: ThemeMode) => void; setAccent: (a: Accent) => void } {
  const mode = useSyncExternalStore(subscribe, readMode, () => "system" as ThemeMode)
  const accent = useSyncExternalStore(subscribe, readAccent, () => "navy" as Accent)
  const dark = useSyncExternalStore(
    subscribe,
    () => resolveDark(readMode()),
    () => false,
  )
  const setMode = useCallback((m: ThemeMode) => setThemeMode(m), [])
  const changeAccent = useCallback((a: Accent) => setAccent(a), [])
  return { mode, accent, dark, setMode, setAccent: changeAccent }
}

/** Inline script for <head>: applies the saved appearance before first paint. */
export const THEME_BOOT_SCRIPT = `(function(){try{var m=localStorage.getItem('${THEME_KEY}')||'system';var a=localStorage.getItem('${ACCENT_KEY}')||'navy';var d=m==='dark'||(m==='system'&&window.matchMedia('(${MEDIA})').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.classList.toggle('accent-gold',a==='gold');r.classList.toggle('accent-teal',a==='teal');}catch(e){}})();`
