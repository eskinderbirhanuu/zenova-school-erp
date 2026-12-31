"use client"

import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { ReportCardPanel } from "@/components/report-card/report-card-panel"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Report cards",
    description: "Each semester's report card, subject by subject.",
  },
  am: {
    title: "የውጤት ካርዶች",
    description: "የወቅት ውጤት ካርዶችዎ በትምህርት የተከፋፈሉ።",
  },
  om: {
    title: "Kaardiiwwan bu'aa",
    description: "Kaardiiwwan bu'aa yeroo kee, barnootaan adda ba'an.",
  },
} as const

export default function StudentReportCardsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[<ReportCardPanel key="report-cards" />]}
    />
  )
}
