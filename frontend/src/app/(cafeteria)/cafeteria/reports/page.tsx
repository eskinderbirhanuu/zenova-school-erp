"use client"

import { GenericListPage } from "@/components/ui/generic-list-page"
import { useCafeteriaReports } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"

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
  const { data: reports, isLoading } = useCafeteriaReports()

  return (
    <GenericListPage
      title="Reports" description="View cafeteria sales reports"
      columns={[
        { key: "name", header: "Report", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "type", header: "Type", render: (r) => <span>{r.type}</span> },
        { key: "period", header: "Period", render: (r) => <span className="text-muted-foreground">{r.period}</span> },
        { key: "summary", header: "Results", render: (r: any) => <span className="text-muted-foreground">{summarizeData(r.data)}</span> },
        { key: "generated", header: "Generated", render: (r) => <span className="text-muted-foreground">{r.generated}</span> },
      ]}
      data={reports || []} keyExtractor={(r) => `${r.name}-${r.generated}`}
      loading={isLoading} emptyTitle="No reports found"
    />
  )
}
