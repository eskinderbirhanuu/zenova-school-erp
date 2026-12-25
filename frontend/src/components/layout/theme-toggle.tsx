"use client"

import { useTheme } from "@/services/theme-context"
import { Button } from "@/components/ui/button"
import { Monitor, Moon, Sun } from "lucide-react"

/** Quick cycle toggle (auto → light → dark) for the app topbar / login page. */
export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme()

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
      title={`Theme: ${theme} (click to change)`}
      aria-label={`Theme: ${theme}. Click to switch`}
    >
      <Icon className="h-4 w-4" />
    </Button>
  )
}
