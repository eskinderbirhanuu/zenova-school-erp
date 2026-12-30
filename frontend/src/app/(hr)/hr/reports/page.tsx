"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useHrReports } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reports", description: "View HR reports and analytics",
    report: "Report", type: "Type", period: "Period", generated: "Generated", status: "Status",
    empty: "No reports found",
  },
  am: {
    title: "ሪፖርቶች", description: "የሰው ሃይል ሪፖርቶችንና ትንታኔዎችን ይመልከቱ",
    report: "ሪፖርት", type: "ዓይነት", period: "ወቅት", generated: "የተፈጠረበት", status: "ሁኔታ",
    empty: "ሪፖርቶች አልተገኙም",
  },
  om: {
    title: "Gabaasota", description: "Gabaasota HR fi xiinxala ilaali",
    report: "Gabaasa", type: "Gosa", period: "Yeroo", generated: "Kan uumame", status: "Haala",
    empty: "Gabaasni hin argamne",
  },
  ti: {
    title: "ጸብጻባት", description: "ናይ ሰብኣዊ ሃብቲ ጸብጻባትን ትንተናታትን ተመልከት",
    report: "ጸብጻብ", type: "ዓይነት", period: "እዋን", generated: "ዝተፈጥረ", status: "ኩነታት",
    empty: "ጸብጻባት ኣይተረኽቡን",
  },
}

export default function HrReports() {
  const { data: reports, isLoading } = useHrReports()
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
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
