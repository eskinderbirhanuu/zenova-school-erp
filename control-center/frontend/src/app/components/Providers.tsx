"use client"

import { useEffect, type ReactNode } from "react"
import { ToastProvider } from "./Toast"
import { applyTheme, setThemeMode } from "@/lib/theme"
import { readStoredLang } from "@/lib/i18n"

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    // The head script already set the classes; re-apply once React owns <html>.
    applyTheme(
      (localStorage.getItem("zenova-cc-theme") as "light" | "dark" | "system") || "system",
      (localStorage.getItem("zenova-cc-accent") as "navy" | "gold" | "teal") || "navy",
    )
    document.documentElement.lang = readStoredLang()
    // Legacy 8-theme storage keys are no longer used: drop them so old devices do not carry stale state.
    try {
      localStorage.removeItem("cc_theme")
      localStorage.removeItem("cc_surface")
    } catch {
      // ignore
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => {
      const mode = (localStorage.getItem("zenova-cc-theme") as "light" | "dark" | "system") || "system"
      if (mode === "system") setThemeMode("system")
    }
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  return <ToastProvider>{children}</ToastProvider>
}
