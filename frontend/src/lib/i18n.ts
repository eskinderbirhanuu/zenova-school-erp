import { useCallback, useSyncExternalStore } from "react"

/**
 * UI language. Presentation only: it changes labels, never data or routes.
 * Default is English. The choice is stored on the device under LANG_KEY.
 */
export type Lang = "en" | "am"

export const LANG_KEY = "zenova-lang"
const LANG_EVENT = "zenova-lang-change"
export const DEFAULT_LANG: Lang = "en"

export function isLang(value: string | null | undefined): value is Lang {
  return value === "en" || value === "am"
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

/** Pick the copy for the current language. Both copies must be supplied; there is no silent blank. */
export function pick<C extends { en: unknown; am: unknown }>(copy: C, lang: Lang): C[Lang] {
  return copy[lang]
}
