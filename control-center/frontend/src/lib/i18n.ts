"use client"

import { useCallback, useSyncExternalStore } from "react"

/**
 * UI language for the Control Center. Presentation only: it changes labels,
 * never data or routes. Stored on the device, so a vendor who prefers Amharic
 * or Afaan Oromoo keeps it across sessions.
 */
export type Lang = "en" | "am" | "om" | "ti"
export const LANGS: { id: Lang; label: string; hint: string }[] = [
  { id: "en", label: "English", hint: "English" },
  { id: "am", label: "አማርኛ", hint: "Amharic" },
  { id: "om", label: "Afaan Oromoo", hint: "Afaan Oromoo" },
  { id: "ti", label: "ትግርኛ", hint: "Tigrinya" },
]

export const LANG_KEY = "zenova-cc-lang"
const LANG_EVENT = "zenova-cc-lang-change"
export const DEFAULT_LANG: Lang = "en"

export function isLang(value: string | null | undefined): value is Lang {
  return value === "en" || value === "am" || value === "om" || value === "ti"
}

export function readStoredLang(): Lang {
  try {
    const raw = localStorage.getItem(LANG_KEY)
    return isLang(raw) ? raw : DEFAULT_LANG
  } catch {
    return DEFAULT_LANG
  }
}

export function writeStoredLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {
    // Storage can be blocked (private mode). The change still applies for this page view.
  }
  window.dispatchEvent(new Event(LANG_EVENT))
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(LANG_EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(LANG_EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

/** Current language and a setter. Server render and first client paint use English. */
export function useLang(): [Lang, (lang: Lang) => void] {
  const lang = useSyncExternalStore(subscribe, readStoredLang, () => DEFAULT_LANG)
  const setLang = useCallback((next: Lang) => writeStoredLang(next), [])
  return [lang, setLang]
}

/**
 * Pick the copy for the current language. English is required; a locale that
 * has not been translated yet falls back to English rather than rendering a
 * blank.
 */
export function pick<C extends { en: unknown } & Partial<Record<Lang, unknown>>>(copy: C, lang: Lang): C["en"] {
  return ((copy as Record<string, unknown>)[lang] ?? copy.en) as C["en"]
}
