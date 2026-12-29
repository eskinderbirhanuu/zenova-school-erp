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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    themeAria: "Theme: {name}. Change theme",
    themeTitle: "Theme: {name}",
    appearance: "Appearance",
    colorTheme: "Color theme",
    surfaceStyle: "Surface style",
    savedNote: "Saved per account when signed in",
    light: "light",
    dark: "dark",
  },
  am: {
    themeAria: "ገጽታ፡ {name}። ገጽታ ቀይር",
    themeTitle: "ገጽታ፡ {name}",
    appearance: "አቀራረብ",
    colorTheme: "ቀለም ገጽታ",
    surfaceStyle: "የገጽ ዘይቤ",
    savedNote: "ሲገቡ በመለያዎ ይቀመጣል",
    light: "ብሩህ",
    dark: "ጨለማ",
  },
  om: {
    themeAria: "Moodii: {name}. Moodii jijjiiri",
    themeTitle: "Moodii: {name}",
    appearance: "Bifa",
    colorTheme: "Moodii Halluu",
    surfaceStyle: "Bifa Dhaabbataa",
    savedNote: "Yeroo seenan galmee keessaniin olkaa'ama",
    light: "ifaa",
    dark: "dunkanaa",
  },
  ti: {
    themeAria: "ገጽታ፡ {name}። ገጽታ ቀይር",
    themeTitle: "ገጽታ፡ {name}",
    appearance: "ኣቀራርባ",
    colorTheme: "ገጽታ ሕብሪ",
    surfaceStyle: "ስታይል ገጽ",
    savedNote: "ምስ ተመዝገብካ ብመለያኻ ይዕቀብ",
    light: "ብሩህ",
    dark: "ጸልማት",
  },
}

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
  const [lang] = useLang()
  const c = pick(COPY, lang)
  const { theme, setTheme, surface, setSurface } = useTheme()
  const current = THEMES.find((th) => th.id === theme) ?? THEMES[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-muted-foreground"
          aria-label={c.themeAria.replace("{name}", current.name)}
          title={c.themeTitle.replace("{name}", current.name)}
        >
          {current.mode === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          <span className="hidden lg:inline">{current.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>{c.appearance}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div role="radiogroup" aria-label={c.colorTheme}>
          {THEMES.map((th) => {
            const active = th.id === theme
            return (
              <DropdownMenuItem
                key={th.id}
                role="radio"
                aria-checked={active}
                onSelect={() => setTheme(th.id)}
                className="gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                  style={{ background: th.swatch }}
                />
                <span className="flex-1">{th.name}</span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
                  {th.mode === "dark" ? c.dark : c.light}
                </span>
                {active && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
              </DropdownMenuItem>
            )
          })}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{c.surfaceStyle}</DropdownMenuLabel>
        <div role="radiogroup" aria-label={c.surfaceStyle}>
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
          {c.savedNote}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
