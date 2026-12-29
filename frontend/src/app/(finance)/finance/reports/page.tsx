"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useFinanceReports } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reports", description: "View financial reports and summaries",
    report: "Report", type: "Type", period: "Period", generated: "Generated", status: "Status",
    emptyTitle: "No reports found",
  },
  am: {
    title: "ሪፖርቶች", description: "የገንዘብ ሪፖርቶችን እና ማጠቃለያዎችን ይመልከቱ",
    report: "ሪፖርት", type: "ዓይነት", period: "ጊዜ", generated: "የተፈጠረበት", status: "ሁኔታ",
    emptyTitle: "ሪፖርቶች አልተገኙም",
  },
  om: {
    title: "Gabaasawwan", description: "Gabaasawwan faayinaansii fi cuunfaa ilaali",
    report: "Gabaasa", type: "Gosa", period: "Yeroo", generated: "Kan Uumame", status: "Haala",
    emptyTitle: "Gabaasawwan hin argamne",
  },
  ti: {
    title: "ጸብጻባት", description: "ናይ ፋይናንስ ጸብጻባትን ጽማቕን ተመልከት",
    report: "ጸብጻብ", type: "ዓይነት", period: "ግዜ", generated: "ዝተፈጥረ", status: "ኩነታት",
    emptyTitle: "ጸብጻባት ኣይተረኽቡን",
  },
}

export default function FinanceReports() {
  const { data: reports, isLoading } = useFinanceReports()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.report, render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "type", header: t.type, render: (r) => <span>{r.type}</span> },
        { key: "period", header: t.period, render: (r) => <span className="text-muted-foreground">{r.period}</span> },
        { key: "generated", header: t.generated, render: (r) => <span className="text-muted-foreground">{r.generated}</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={reports || []} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
