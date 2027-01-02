"use client"

import { Globe } from "lucide-react"
import { LANGS, useLang } from "@/lib/i18n"

export function LanguageSwitch({ compact }: { compact?: boolean }) {
  const [lang, setLang] = useLang()
  return (
    <label className="relative inline-flex items-center text-muted">
      <Globe className="pointer-events-none absolute left-2.5 h-4 w-4" aria-hidden />
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as typeof lang)}
        aria-label="Language"
        className={compact ? "h-8 rounded-control border border-line bg-panel pl-8 pr-2 text-xs text-ink" : "field h-10 pl-8 pr-3"}
      >
        {LANGS.map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  )
}
