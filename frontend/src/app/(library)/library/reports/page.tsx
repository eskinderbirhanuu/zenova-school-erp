"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useLibraryReports } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reports", description: "View library reports",
    report: "Report", type: "Type", period: "Period", generated: "Generated", status: "Status",
    emptyTitle: "No reports found",
  },
  am: {
    title: "ሪፖርቶች", description: "የቤተ መጻሕፍት ሪፖርቶችን ይመልከቱ",
    report: "ሪፖርት", type: "ዓይነት", period: "ጊዜ", generated: "የተፈጠረበት", status: "ሁኔታ",
    emptyTitle: "ሪፖርቶች አልተገኙም",
  },
  om: {
    title: "Gabaasota", description: "Gabaasota mana kitaabaa ilaali",
    report: "Gabaasa", type: "Gosa", period: "Yeroo", generated: "Uumame", status: "Haala",
    emptyTitle: "Gabaasonni hin argamne",
  },
  ti: {
    title: "ጸብጻባት", description: "ናይ ቤተ መጻሕፍቲ ጸብጻባት ርአ",
    report: "ጸብጻብ", type: "ዓይነት", period: "ግዜ", generated: "ዝተፈጥረ", status: "ኩነታት",
    emptyTitle: "ጸብጻባት ኣይተረኽቡን",
  },
}

export default function LibraryReports() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: reports, isLoading: loading } = useLibraryReports()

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
      data={reports ?? []} keyExtractor={(r) => r.id}
      loading={loading} emptyTitle={t.emptyTitle}
    />
  )
}
