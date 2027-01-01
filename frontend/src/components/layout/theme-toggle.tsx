"use client"

import { useTheme } from "@/services/theme-context"
import { useLanguage } from "@/lib/i18n"
import { Button } from "@/components/ui/button"
import { Monitor, Moon, Sun } from "lucide-react"

/** Quick cycle toggle (auto → light → dark) for the app topbar / login page. */
export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const { t } = useLanguage()

  const Icon = theme === "auto" ? Monitor : resolvedTheme === "dark" ? Moon : Sun

  const cycle = () => {
    if (theme === "auto") setTheme("light")
    else if (theme === "light") setTheme("dark")
    else setTheme("auto")
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={cycle}
      title={t("Theme: {theme} (click to change)", { theme: t(theme) })}
      aria-label={t("Theme: {theme}. Click to switch", { theme: t(theme) })}
    >
      <Icon className="h-4 w-4" />
    </Button>
  )
}
