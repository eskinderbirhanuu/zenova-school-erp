"use client"

import { LANGS as OPTIONS, pick, useLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const COPY = {
  en: { languageGroup: "Language / ቋንቋ" },
  am: { languageGroup: "ቋንቋ" },
  om: { languageGroup: "Afaan" },
  ti: { languageGroup: "ቋንቋ" },
}

/** Two-button language picker. Presentation only; stored on the device. */
export function LanguageSwitch({ className }: { className?: string }) {
  const [lang, setLang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div role="group" aria-label={t.languageGroup} className={cn("inline-flex rounded-full border border-border p-0.5", className)}>
      {OPTIONS.map((o) => {
        const active = lang === o.id
        return (
          <button
            key={o.id}
            type="button"
            lang={o.id}
            aria-pressed={active}
            aria-label={o.hint}
            onClick={() => setLang(o.id)}
            className={cn(
              "min-h-8 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
