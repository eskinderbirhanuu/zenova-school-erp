"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAdminReports } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reports", description: "View school reports and insights",
    report: "Report", type: "Type", period: "Period", generated: "Generated",
    emptyTitle: "No reports found",
  },
  am: {
    title: "ሪፖርቶች", description: "የትምህርት ቤት ሪፖርቶችንና ትንታኔዎችን ይመልከቱ",
    report: "ሪፖርት", type: "ዓይነት", period: "ጊዜ", generated: "የተዘጋጀበት",
    emptyTitle: "ሪፖርቶች አልተገኙም",
  },
  om: {
    title: "Gabaasawwan", description: "Gabaasawwan mana barumsaa fi hubannoo ilaali",
    report: "Gabaasa", type: "Gosa", period: "Yeroo", generated: "Kan qophaa'e",
    emptyTitle: "Gabaasawwan hin argamne",
  },
  ti: {
    title: "ጸብጻባት", description: "ጸብጻባት ቤት ትምህርትን ትንተናታትን ርአ",
    report: "ጸብጻብ", type: "ዓይነት", period: "ግዜ", generated: "ዝተዘጋገመ",
    emptyTitle: "ጸብጻባት ኣይተረኽቡን",
  },
}

export default function AdminReports() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: reports = [], isLoading: loading } = useAdminReports()

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.report, render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "type", header: t.type, render: (r) => <span>{r.type}</span> },
        { key: "period", header: t.period, render: (r) => <span className="text-muted-foreground">{r.period}</span> },
        { key: "generated", header: t.generated, render: (r) => <span className="text-muted-foreground">{r.generated}</span> },
      ]}
      data={reports} keyExtractor={(r) => r.id}
      loading={loading} emptyTitle={t.emptyTitle}
    />
  )
}
