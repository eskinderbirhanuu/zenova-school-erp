"use client"

import { Check } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SURFACES, THEMES, useTheme } from "@/hooks/use-theme"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    appearance: "Appearance",
    description: "Choose how ZENOVA looks. Color themes set the palette; surface styles set depth and texture.",
    colorTheme: "Color theme",
    surfaceStyle: "Surface style",
    light: "light",
    dark: "dark",
  },
  am: {
    appearance: "አቀራረብ",
    description: "ZENOVA እንዴት እንደሚታይ ይምረጡ። ቀለም ገጽታዎች ቀለሙን፤ የገጽ ዘይቤዎች ጥናትና ሸካራነትን ይወስናሉ።",
    colorTheme: "ቀለም ገጽታ",
    surfaceStyle: "የገጽ ዘይቤ",
    light: "ብሩህ",
    dark: "ጨለማ",
  },
  om: {
    appearance: "Bifa",
    description: "ZENOVA akkamitti akka mul'atu filadhaa. Moodii halluu halluuwwan murteessa; bifa dhaabbataa gadi fageenya fi qaama uuma.",
    colorTheme: "Moodii Halluu",
    surfaceStyle: "Bifa Dhaabbataa",
    light: "ifaa",
    dark: "dunkanaa",
  },
  ti: {
    appearance: "ርኢት",
    description: "ZENOVA ከመይ ከም ዝርአ ምረጽ። ቀለም ገጽታት ነቲ ቀለም ይውስን፤ ዘይቤ ንጣፍ ድማ ጥልቀትን ሸካራነትን ይውስኑ።",
    colorTheme: "ቀለም ገጽታ",
    surfaceStyle: "ዘይቤ ንጣፍ",
    light: "ብሩህ",
    dark: "ጸልማት",
  },
}

/**
 * Appearance settings — the settings-page home of the ZENOVA theme system
 * (UI audit M1/F2; brief Phase 4.1–4.2). The header ThemePicker stays as the
 * quick entry point; this section adds large preview cards for both
 * appearance axes: the 8 color themes and the 5 surface styles that compose
 * with any of them.
 *
 * Persistence is identical to the header picker (per-user via
 * `erp_theme:<user_id>` when signed in, per-browser otherwise — see
 * hooks/use-theme.ts). Changing a selection only toggles classes on <html>:
 * no reload, no lost form state, no session touch.
 */
export function AppearanceSettings() {
  const [lang] = useLang()
  const c = pick(COPY, lang)
  const { theme, setTheme, surface, setSurface } = useTheme()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{c.appearance}</CardTitle>
        <CardDescription>
          {c.description}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <p className="mb-2 text-sm font-medium">{c.colorTheme}</p>
          <div role="radiogroup" aria-label={c.colorTheme} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {THEMES.map((th) => {
              const active = th.id === theme
              return (
                <button
                  key={th.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(th.id)}
                  className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors duration-[var(--dur-fast)] ${
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-ring"
                      : "border-border hover:border-border-strong hover:bg-muted/50"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-8 w-8 shrink-0 rounded-md border border-black/10"
                    style={{ background: th.swatch }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{th.name}</span>
                    <span className="block text-[10px] uppercase tracking-wide text-muted-foreground/70">
                      {th.mode === "dark" ? c.dark : c.light}
                    </span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">{c.surfaceStyle}</p>
          <div role="radiogroup" aria-label={c.surfaceStyle} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {SURFACES.map((s) => {
              const active = s.id === surface
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSurface(s.id)}
                  className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors duration-[var(--dur-fast)] ${
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-ring"
                      : "border-border hover:border-border-strong hover:bg-muted/50"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-8 w-8 shrink-0 rounded-md border border-black/10"
                    style={{ background: s.swatch }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{s.name}</span>
                    <span className="block truncate text-caption text-muted-foreground">{s.blurb}</span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
