"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useCafeteriaReports } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reports", description: "View cafeteria sales reports",
    report: "Report", type: "Type", period: "Period", results: "Results", generated: "Generated",
    emptyTitle: "No reports found",
  },
  am: {
    title: "ሪፖርቶች", description: "የካፊቴሪያ ሽያጭ ሪፖርቶችን ይመልከቱ",
    report: "ሪፖርት", type: "ዓይነት", period: "ጊዜ", results: "ውጤቶች", generated: "የተፈጠረበት",
    emptyTitle: "ሪፖርቶች አልተገኙም",
  },
  om: {
    title: "Gabaasoota", description: "Gabaasoota gurgurtaa kafiteeriyaa ilaalaa",
    report: "Gabaasa", type: "Gosa", period: "Yeroo", results: "Bu'aa", generated: "Kan uumame",
    emptyTitle: "Gabaasoonni hin argamne",
  },
  ti: {
    title: "ሪፖርታት", description: "ናይ ካፊቴርያ መሸጣ ሪፖርታት ርአ",
    report: "ሪፖርት", type: "ዓይነት", period: "ግዜ", results: "ውጽኢታት", generated: "ዝተፈጥረ",
    emptyTitle: "ሪፖርታት ኣይተረኽቡን",
  },
}

function summarizeData(data: Record<string, unknown> | undefined): string {
  if (!data || typeof data !== "object") return "—"
  const entries = Object.entries(data)
  if (entries.length === 0) return "—"
  const MONEY_KEYS = /^(total_sales|total_fines|revenue|total_amount)$/
  return entries
    .map(([k, v]) => {
      const label = k.replace(/_/g, " ")
      const value = typeof v === "number" && MONEY_KEYS.test(k) ? formatCurrency(v) : String(v)
      return `${label}: ${value}`
    })
    .join(" · ")
}

export default function CafeteriaReports() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: reports, isLoading } = useCafeteriaReports()

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.report, render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "type", header: t.type, render: (r) => <span>{r.type}</span> },
        { key: "period", header: t.period, render: (r) => <span className="text-muted-foreground">{r.period}</span> },
        { key: "summary", header: t.results, render: (r: any) => <span className="text-muted-foreground">{summarizeData(r.data)}</span> },
        { key: "generated", header: t.generated, render: (r) => <span className="text-muted-foreground">{r.generated}</span> },
      ]}
      data={reports || []} keyExtractor={(r) => `${r.name}-${r.generated}`}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
