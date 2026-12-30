"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAuditLogs } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reports", description: "View audit reports",
    report: "Report", type: "Type", period: "Period", generated: "Generated",
    emptyTitle: "No reports found",
  },
  am: {
    title: "ሪፖርቶች", description: "የኦዲት ሪፖርቶችን ይመልከቱ",
    report: "ሪፖርት", type: "ዓይነት", period: "ጊዜ", generated: "የተዘጋጀበት",
    emptyTitle: "ሪፖርቶች አልተገኙም",
  },
  om: {
    title: "Gabaasawwan", description: "Gabaasawwan oditii ilaali",
    report: "Gabaasa", type: "Gosa", period: "Yeroo", generated: "Kan qophaa'e",
    emptyTitle: "Gabaasawwan hin argamne",
  },
  ti: {
    title: "ጸብጻባት", description: "ጸብጻባት ኦዲት ርአዩ",
    report: "ጸብጻብ", type: "ዓይነት", period: "ግዜ", generated: "ዝተፈጠረ",
    emptyTitle: "ጸብጻባት ኣይተረኽቡን",
  },
}

export default function AuditorReports() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: reports, isLoading: loading } = useAuditLogs()

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.report, render: (r: any) => <span className="font-medium">{r.name}</span> },
        { key: "type", header: t.type, render: (r: any) => <span>{r.type}</span> },
        { key: "period", header: t.period, render: (r: any) => <span className="text-muted-foreground">{r.period}</span> },
        { key: "generated", header: t.generated, render: (r: any) => <span className="text-muted-foreground">{r.generated}</span> },
      ]}
      data={reports || []} keyExtractor={(r: any) => r.id}
      loading={loading} emptyTitle={t.emptyTitle}
    />
  )
}
