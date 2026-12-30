"use client"

import { FadeInUp } from "@/components/3d/micro-animations"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { useSetupWizardStatus } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"
import type { WidgetProps } from "../types"

const COPY = {
  en: {
    setupIncomplete: "Setup incomplete",
    missing: "Missing: {steps}.",
    completeSetup: "Complete Setup",
  },
  am: {
    setupIncomplete: "ማዋቀር አልተጠናቀቀም",
    missing: "የጎደሉ፦ {steps}።",
    completeSetup: "ማዋቀር ጨርስ",
  },
  om: {
    setupIncomplete: "Qindaa'iinsi hin xumuramne",
    missing: "Hir'ate: {steps}.",
    completeSetup: "Qindaa'ina Xumuri",
  },
  ti: {
    setupIncomplete: "ምውቃር ኣይተጠናቀቐን",
    missing: "ዝጎደለ: {steps}.",
    completeSetup: "ምውቃር ዛዝም",
  },
}

export default function SetupWizardBannerWidget({ widgetId }: WidgetProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: wizard } = useSetupWizardStatus()

  if (!wizard || wizard.all_done) return null

  const missingSteps = Object.entries(wizard.steps)
    .filter(([, v]) => !v)
    .map(([k]) => k.replace(/_/g, " "))

  return (
    <FadeInUp>
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-center justify-between">
        <div>
          <p className="font-medium text-amber-800">{t.setupIncomplete}</p>
          <p className="text-sm text-amber-700 mt-1">
            {t.missing.replace("{steps}", missingSteps.join(", "))}
          </p>
        </div>
        <Link href="/admin/setup">
          <Button size="sm" className="bg-amber-600 hover:bg-amber-700 text-white">{t.completeSetup}</Button>
        </Link>
      </div>
    </FadeInUp>
  )
}
