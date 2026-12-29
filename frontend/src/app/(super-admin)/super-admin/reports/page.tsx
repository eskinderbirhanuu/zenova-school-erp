"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { TokenBadge } from "@/components/ui/token-badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FileText } from "lucide-react"
import { useSystemReports } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Reports",
    description: "System-wide reports — global totals and platform health",
    report: "Report",
    type: "Type",
    period: "Period",
    metrics: "Metrics",
    status: "Status",
    generated: "Generated",
    emptyTitle: "No reports found",
    emptyDescription: "System reports are generated on demand.",
    dialogSummary: "{type} report · {period} · generated {generated}",
    noMetrics: "No metrics in this report yet.",
  },
  am: {
    title: "ሪፖርቶች",
    description: "የመላው ስርዓት ሪፖርቶች — አጠቃላይ ቆጠራዎች እና የመድረኩ ጤና",
    report: "ሪፖርት",
    type: "ዓይነት",
    period: "ጊዜ",
    metrics: "መለኪያዎች",
    status: "ሁኔታ",
    generated: "የተፈጠረበት",
    emptyTitle: "ሪፖርት አልተገኘም",
    emptyDescription: "የስርዓት ሪፖርቶች በፍላጎት ላይ ይፈጠራሉ።",
    dialogSummary: "የ{type} ሪፖርት · {period} · የተፈጠረበት {generated}",
    noMetrics: "በዚህ ሪፖርት ውስጥ እስካሁን መለኪያዎች የሉም።",
  },
  om: {
    title: "Gabaasawwan",
    description: "Gabaasawwan sirna guutuu — lakkoofsa waliigalaa fi fayyaa platformii",
    report: "Gabaasa",
    type: "Gosa",
    period: "Yeroo",
    metrics: "Safartuuwwan",
    status: "Haala",
    generated: "Kan uumame",
    emptyTitle: "Gabaasni hin argamne",
    emptyDescription: "Gabaasawwan sirnaa yeroo barbaachisu uumamu.",
    dialogSummary: "Gabaasa {type} · {period} · kan uumame {generated}",
    noMetrics: "Gabaasa kana keessatti safartuuwwan ammaaf hin jiran.",
  },
  ti: {
    title: "ጸብጻባት",
    description: "ብዘሎ ስርዓን ዝሽፍኑ ጸብጻባት — ዓለማዊ ጠቕላላታትን ጥዕና መድረኽን",
    report: "ጸብጻብ",
    type: "ዓይነት",
    period: "ክፍለ-ግዜ",
    metrics: "መለክዒታት",
    status: "ኩነታት",
    generated: "ዝተፈጥረ",
    emptyTitle: "ጸብጻባት ኣይተረኽቡን",
    emptyDescription: "ጸብጻባት ስርዓን ካብ ድሌት ተፈጢሮም ይርከቡ።",
    dialogSummary: "ጸብጻብ {type} · {period} · ዝተፈጥረ {generated}",
    noMetrics: "ኣብዚ ጸብጻብ ክሳብ ሕጂ መለክዒታት የለዉን።",
  },
}

export default function SuperAdminReports() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: reports = [], isLoading: loading } = useSystemReports()
  const [details, setDetails] = useState<any>(null)

  const list = reports as any[]

  return (
    <div className="space-y-5">
      <GenericListPage
        title={t.title}
        description={t.description}
        columns={[
          {
            key: "name",
            header: t.report,
            render: (r) => (
              <span className="inline-flex items-center gap-2 font-medium">
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" /> {r.name}
              </span>
            ),
          },
          { key: "type", header: t.type, render: (r) => <TokenBadge variant="info">{r.type}</TokenBadge> },
          { key: "period", header: t.period, render: (r) => <span className="text-muted-foreground">{r.period}</span> },
          {
            key: "metrics",
            header: t.metrics,
            render: (r) => <span className="tabular-nums text-muted-foreground">{Object.keys(r.data || {}).length}</span>,
          },
          {
            key: "status",
            header: t.status,
            render: (r) => <TokenBadge variant="success">{r.status || "ready"}</TokenBadge>,
          },
          { key: "generated", header: t.generated, render: (r) => <span className="text-muted-foreground whitespace-nowrap">{r.generated}</span> },
        ]}
        data={list.map((r: any, i: number) => ({ ...r, _key: `${r.name}-${i}` }))}
        keyExtractor={(r: any) => r._key}
        loading={loading}
        onRowClick={(r) => setDetails(r)}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />

      <Dialog open={details !== null} onOpenChange={(open) => { if (!open) setDetails(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" aria-hidden="true" /> {details?.name}
            </DialogTitle>
            <DialogDescription>
              {t.dialogSummary
                .replace("{type}", details?.type ?? "")
                .replace("{period}", details?.period ?? "")
                .replace("{generated}", details?.generated ?? "")}
            </DialogDescription>
          </DialogHeader>
          {details && (
            <div className="max-h-[50vh] overflow-y-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <tbody>
                  {Object.entries(details.data || {}).map(([k, v]) => (
                    <tr key={k} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="px-4 py-2.5 font-medium">{k.replace(/_/g, " ")}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                        {typeof v === "object" ? JSON.stringify(v) : String(v ?? "—")}
                      </td>
                    </tr>
                  ))}
                  {Object.keys(details.data || {}).length === 0 && (
                    <tr><td className="px-4 py-6 text-center text-muted-foreground">{t.noMetrics}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
