"use client"

import { useCallback, useSyncExternalStore } from "react"
import en from "./locales/en.json"
import am from "./locales/am.json"
import om from "./locales/om.json"
import ti from "./locales/ti.json"

/**
 * UI language for the Control Center. Presentation only: it changes labels,
 * never data or routes. Stored on the device, so a vendor who prefers Amharic,
 * Afaan Oromoo or Tigrinya keeps it across sessions.
 */
export type Lang = "en" | "am" | "om" | "ti"
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "am", label: "አማርኛ" },
  { id: "om", label: "Afaan Oromoo" },
  { id: "ti", label: "ትግርኛ" },
]

type Dict = Record<string, string>
const DICTS: Record<Lang, Dict> = {
  en: en as Dict,
  am: am as Dict,
  om: om as Dict,
  ti: ti as Dict,
}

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

function applyDocumentLang(lang: Lang): void {
  if (typeof document !== "undefined") document.documentElement.lang = lang
}

export function writeStoredLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {
    // Storage can be blocked (private mode). The change still applies for this view.
  }
  applyDocumentLang(lang)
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

/** Translate a key with optional `{name}` interpolation. Falls back to English, then the key. */
export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let text = DICTS[lang]?.[key] ?? DICTS.en[key] ?? key
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
  }
  return text
}

/** Hook: `const t = useT(); t("common.save")` */
export function useT(): (key: string, vars?: Record<string, string | number>) => string {
  const [lang] = useLang()
  return useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang])
}
