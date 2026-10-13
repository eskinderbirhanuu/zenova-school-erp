"use client"

import { Check } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SURFACES, THEMES, useTheme } from "@/hooks/use-theme"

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
  const { theme, setTheme, surface, setSurface } = useTheme()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Appearance</CardTitle>
        <CardDescription>
          Choose how ZENOVA looks. Color themes set the palette; surface styles set depth and texture.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <p className="mb-2 text-sm font-medium">Color theme</p>
          <div role="radiogroup" aria-label="Color theme" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {THEMES.map((t) => {
              const active = t.id === theme
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(t.id)}
                  className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors duration-[var(--dur-fast)] ${
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-ring"
                      : "border-border hover:border-border-strong hover:bg-muted/50"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-8 w-8 shrink-0 rounded-md border border-black/10"
                    style={{ background: t.swatch }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{t.name}</span>
                    <span className="block text-[10px] uppercase tracking-wide text-muted-foreground/70">
                      {t.mode}
                    </span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Surface style</p>
          <div role="radiogroup" aria-label="Surface style" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
