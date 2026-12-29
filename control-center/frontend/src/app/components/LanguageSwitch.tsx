"use client"

import { LANGS as OPTIONS, pick, useLang } from "@/lib/i18n"

const COPY = {
  en: { label: "Language / ቋንቋ" },
  am: { label: "ቋንቋ" },
  om: { label: "Afaan" },
  ti: { label: "ቋንቋ" },
}

/** Three-button language picker. Presentation only; stored on the device. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const [lang, setLang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div
      role="group"
      aria-label={t.label}
      className={`inline-flex rounded-full border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800 ${className}`}
    >
      {OPTIONS.map((o) => {
        const active = lang === o.id
        return (
          <button
            key={o.id}
            type="button"
            lang={o.id}
            aria-pressed={active}
            onClick={() => setLang(o.id)}
            className={`min-h-8 rounded-full px-3 text-xs font-medium transition-colors ${
              active
                ? "bg-brand-600 text-white"
                : "text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
