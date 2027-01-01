"use client"

import { Languages } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useLanguage } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/**
 * Language switch for the super-admin console header and login page.
 *
 * Shows the language you will get when you click it (English UI shows "አማርኛ",
 * Amharic UI shows "English"). The label's `lang` attribute matches the text's
 * own language so a screen reader pronounces it correctly, and the visible text
 * is part of the accessible name.
 */
export function LanguageToggle({ className }: { className?: string }) {
  const { locale, toggleLocale, t } = useLanguage()
  const targetIsAmharic = locale !== "am"

  return (
    <Button
      type="button"
      data-language-toggle="true"
      variant="ghost"
      size="sm"
      onClick={toggleLocale}
      title={t("Switch language")}
      className={cn("gap-1.5 px-2 text-muted-foreground", className)}
    >
      <Languages className="h-4 w-4" aria-hidden="true" />
      <span lang={targetIsAmharic ? "am" : "en"}>{targetIsAmharic ? "አማርኛ" : "English"}</span>
      <span className="sr-only"> — {t("Switch language")}</span>
    </Button>
  )
}
