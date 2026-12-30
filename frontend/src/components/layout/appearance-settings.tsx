"use client"

import { useState } from "react"
import { availableThemes, type ThemeId } from "@/lib/themes"
import { useTheme } from "@/services/theme-context"
import { LanguageSwitch } from "@/components/layout/language-switch"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"
import { Check, Sparkles, Monitor, Moon, Sun, Contrast, Layers, FileText, CircleDot, Hexagon, CloudFog } from "lucide-react"

const COPY = {
  en: {
    all: "all",
    light: "light",
    dark: "dark",
    reduceEffects: "Reduce effects",
    reduceEffectsHint: "— solid surfaces, no blur (recommended on older PCs)",
  },
  am: {
    all: "ሁሉም",
    light: "ብሩህ",
    dark: "ጨለማ",
    reduceEffects: "ተጽዕኖዎችን ቀንስ",
    reduceEffectsHint: "— ጠንካራ ገጽታዎች፣ ያለ ደብዘዝ (በአረጋው ኮምፒውተሮች ይመከራል)",
  },
  om: {
    all: "hunda",
    light: "ifaa",
    dark: "dunkanaa",
    reduceEffects: "Dhiibbaa hir'isi",
    reduceEffectsHint: "— fuula cimaa, blur kan hin qabne (kompiitara moofaa irratti ni gorfama)",
  },
  ti: {
    all: "ኩሎም",
    light: "ብሩህ",
    dark: "ጸልማት",
    reduceEffects: "ተጽእኖታት ኣቕልል",
    reduceEffectsHint: "— ጽኑዕ ገጽታት፣ ብዘይ ደብዘዝ (ኣብ ኣረጊት ኮምፒውተራት ይምከር)",
  },
}

/** Miniature preview of the app layout rendered with the theme's real tokens. */
function ThemePreview({ id, active }: { id: ThemeId; active: boolean }) {
  return (
    <div
      aria-hidden
      data-theme={id}
      className={cn(
        "pointer-events-none relative h-16 overflow-hidden rounded-lg border",
        active ? "border-ring ring-2 ring-ring/40" : "border-border/70",
      )}
      style={{ background: "hsl(var(--background))" }}
    >
      {/* sidebar */}
      <div className="absolute inset-y-0 left-0 w-9" style={{ background: "hsl(var(--muted))" }}>
        <div className="m-1.5 h-1.5 w-5 rounded-full" style={{ background: "hsl(var(--primary))" }} />
        <div className="mx-1.5 mt-1 h-1 w-5 rounded-full" style={{ background: "hsl(var(--muted-foreground) / 0.35)" }} />
        <div className="mx-1.5 mt-1 h-1 w-4 rounded-full" style={{ background: "hsl(var(--muted-foreground) / 0.35)" }} />
      </div>
      {/* topbar */}
      <div className="absolute inset-x-9 top-0 h-4 flex items-center gap-1 px-1.5" style={{ background: "hsl(var(--card))", borderBottom: "1px solid hsl(var(--border))" }}>
        <div className="h-1.5 w-8 rounded-full" style={{ background: "hsl(var(--muted-foreground) / 0.3)" }} />
      </div>
      {/* content cards */}
      <div className="absolute inset-x-9 top-4 bottom-1.5 p-1.5 flex flex-col gap-1">
        <div className="flex gap-1">
          <div className="h-5 flex-1 rounded" style={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }}>
            <div className="m-1 h-1 w-6 rounded-full" style={{ background: "hsl(var(--primary) / 0.7)" }} />
          </div>
          <div className="h-5 flex-1 rounded" style={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
        </div>
        <div className="flex-1 rounded" style={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }}>
          <div className="m-1 h-1 w-10 rounded-full" style={{ background: "hsl(var(--muted-foreground) / 0.3)" }} />
          <div className="m-1 h-1 w-8 rounded-full" style={{ background: "hsl(var(--muted-foreground) / 0.2)" }} />
        </div>
      </div>
    </div>
  )
}

const themeIcons: Record<ThemeId, typeof Monitor> = {
  auto: Monitor,
  light: Sun,
  dark: Moon,
  "high-contrast": Contrast,
  frosted: Layers,
  paper: FileText,
  graphite: CircleDot,
  carbon: Hexagon,
  slate: CloudFog,
}

export function AppearanceSettings() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { theme, setTheme, reduceEffects, setReduceEffects } = useTheme()
  const [filter, setFilter] = useState<"all" | "light" | "dark">("all")

  const themes = availableThemes()
  const visible = themes.filter((t) => {
    if (filter === "all") return true
    if (filter === "dark") return t.dark || t.glass
    return !t.dark
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LanguageSwitch />
      </div>
      <div className="flex items-center gap-2">
        {(["all", "light", "dark"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
              filter === f
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-muted",
            )}
            aria-pressed={filter === f}
          >
            {t[f]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {visible.map((t) => {
          const Icon = themeIcons[t.id]
          const active = theme === t.id
          return (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              className={cn(
                "group rounded-xl border p-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "border-primary bg-primary/5" : "border-border hover:border-ring/60 hover:bg-muted/40",
              )}
              aria-pressed={active}
            >
              <ThemePreview id={t.id} active={active} />
              <div className="mt-2 flex items-center justify-between px-0.5">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                  {t.label}
                </span>
                {active && <Check className="h-4 w-4 text-primary" />}
              </div>
              <p className="mt-0.5 line-clamp-2 px-0.5 text-[11px] leading-tight text-muted-foreground">
                {t.description}
              </p>
            </button>
          )
        })}
      </div>

      {themes.some((t) => t.glass) && (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 text-sm">
          <input
            type="checkbox"
            checked={reduceEffects}
            onChange={(e) => setReduceEffects(e.target.checked)}
            className="h-4 w-4 accent-[hsl(var(--primary))]"
          />
          <Sparkles className="h-4 w-4 text-muted-foreground" />
          <span>
            {t.reduceEffects}
            <span className="ml-1 text-xs text-muted-foreground">
              {t.reduceEffectsHint}
            </span>
          </span>
        </label>
      )}
    </div>
  )
}
