"use client"

import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { BehaviorFeed } from "@/components/behavior/behavior-feed"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Behaviour",
    description: "The positive points teachers have recorded for you.",
  },
  am: {
    title: "ባህርይ",
    description: "መምህራን ለእርስዎ የመዘገቧቸው አዎንታዊ ነጥቦች።",
  },
  om: {
    title: "Amala",
    description: "Qabxiiwwan gaarii barsiisotaan siif galmeeffaman.",
  },
} as const

export default function StudentBehaviourPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[<BehaviorFeed key="behavior" />]}
    />
  )
}
