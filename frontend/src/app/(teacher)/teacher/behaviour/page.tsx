"use client"

import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { BehaviorFeed } from "@/components/behavior/behavior-feed"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Behaviour",
    description: "Points you and other teachers recorded for students in your sections.",
  },
  am: {
    title: "ባህርይ",
    description: "ለክፍልፍሎችዎ ተማሪዎች እርስዎና ሌሎች መምህራን የመዘገቧቸው ነጥቦች።",
  },
  om: {
    title: "Amala",
    description: "Qabxiiwwan ati fi barsiisota biroo barattoota kutaa keetiif galmeessan.",
  },
} as const

export default function TeacherBehaviourPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[<BehaviorFeed key="behavior" />]}
    />
  )
}
