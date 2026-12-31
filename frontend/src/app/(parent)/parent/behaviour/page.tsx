"use client"

import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { BehaviorFeed } from "@/components/behavior/behavior-feed"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Behaviour",
    description: "Behaviour points recorded for your children.",
  },
  am: {
    title: "ባህርይ",
    description: "ለልጆችዎ የተመዘገቡ የባህርይ ነጥቦች።",
  },
  om: {
    title: "Amala",
    description: "Qabxiiwwan amalaa ijoollee keetiif galmeeffaman.",
  },
} as const

export default function ParentBehaviourPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[<BehaviorFeed key="behavior" />]}
    />
  )
}
