"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useInventoryReports } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const MONEY_KEYS = /^(total_value|stock_value|total_sales|revenue)$/

const COPY = {
  en: {
    title: "Reports", description: "View inventory reports",
    report: "Report", type: "Type", period: "Period", results: "Results", generated: "Generated",
    empty: "No reports found",
  },
  am: {
    title: "ሪፖርቶች", description: "የክምችት ሪፖርቶችን ይመልከቱ",
    report: "ሪፖርት", type: "ዓይነት", period: "ወቅት", results: "ውጤቶች", generated: "የተፈጠረበት",
    empty: "ሪፖርቶች አልተገኙም",
  },
  om: {
    title: "Gabaasota", description: "Gabaasota kuusaa ilaali",
    report: "Gabaasa", type: "Gosa", period: "Yeroo", results: "Bu'aa", generated: "Kan uumame",
    empty: "Gabaasni hin argamne",
  },
  ti: {
    title: "ጸብጻባት", description: "ጸብጻባት ክምችት ርአ",
    report: "ጸብጻብ", type: "ዓይነት", period: "እዋን", results: "ውጽኢታት", generated: "ዝተፈጥረ",
    empty: "ጸብጻባት ኣይተረኽቡን",
  },
}

function summarizeData(data: Record<string, unknown> | undefined): string {
  if (!data || typeof data !== "object") return "—"
  const entries = Object.entries(data)
  if (entries.length === 0) return "—"
  return entries
    .map(([k, v]) => {
      const label = k.replace(/_/g, " ")
      const value = typeof v === "number" && MONEY_KEYS.test(k) ? formatCurrency(v) : String(v)
      return `${label}: ${value}`
    })
    .join(" · ")
}

export default function InventoryReports() {
  const { data: reports, isLoading } = useInventoryReports()
  const [lang] = useLang()
  const t = pick(COPY, lang)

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
      loading={isLoading} emptyTitle={t.empty}
    />
  )
}
