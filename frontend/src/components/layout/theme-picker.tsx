"use client"

import { Check, Moon, Palette, Sun } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { SURFACES, THEMES, useTheme } from "@/hooks/use-theme"

/**
 * Theme picker — the ERP surface of the 8-theme ZENOVA system (a port of the
 * Control Center's theming). Lives in the shared role-layout header so every
 * role can reach it. The selected theme is persisted per browser (`erp_theme`)
 * and applied via `theme-<id>` + `dark` classes on <html> (see hooks/use-theme.ts).
 *
 * Also exposes the second appearance axis: a surface style (Flat / Glass /
 * Clay / Neumorph / Skeuomorph) that composes with any color theme and is
 * persisted per browser (`erp_surface`).
 */
export function ThemePicker() {
  const { theme, setTheme, surface, setSurface } = useTheme()
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-muted-foreground"
          aria-label={`Theme: ${current.name}. Change theme`}
          title={`Theme: ${current.name}`}
        >
          {current.mode === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          <span className="hidden lg:inline">{current.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div role="radiogroup" aria-label="Color theme">
          {THEMES.map((t) => {
            const active = t.id === theme
            return (
              <DropdownMenuItem
                key={t.id}
                role="radio"
                aria-checked={active}
                onSelect={() => setTheme(t.id)}
                className="gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                  style={{ background: t.swatch }}
                />
                <span className="flex-1">{t.name}</span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
                  {t.mode}
                </span>
                {active && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
              </DropdownMenuItem>
            )
          })}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Surface style</DropdownMenuLabel>
        <div role="radiogroup" aria-label="Surface style">
          {SURFACES.map((s) => {
            const active = s.id === surface
            return (
              <DropdownMenuItem
                key={s.id}
                role="radio"
                aria-checked={active}
                onSelect={() => setSurface(s.id)}
                className="gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-[5px] border border-black/10"
                  style={{ background: s.swatch }}
                />
                <span className="flex-1">{s.name}</span>
                <span className="text-[10px] tracking-wide text-muted-foreground/70">
                  {s.blurb}
                </span>
                {active && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
              </DropdownMenuItem>
            )
          })}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled className="text-[11px] text-muted-foreground/70">
          <Palette className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
          Saved per account when signed in
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
