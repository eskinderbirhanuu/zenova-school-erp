"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { TokenBadge } from "@/components/ui/token-badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FileText } from "lucide-react"
import { useSystemReports } from "@/hooks/queries"

export default function SuperAdminReports() {
  const { data: reports = [], isLoading: loading } = useSystemReports()
  const [details, setDetails] = useState<any>(null)

  const list = reports as any[]

  return (
    <div className="space-y-5">
      <GenericListPage
        title="Reports"
        description="System-wide reports — global totals and platform health"
        columns={[
          {
            key: "name",
            header: "Report",
            render: (r) => (
              <span className="inline-flex items-center gap-2 font-medium">
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" /> {r.name}
              </span>
            ),
          },
          { key: "type", header: "Type", render: (r) => <TokenBadge variant="info">{r.type}</TokenBadge> },
          { key: "period", header: "Period", render: (r) => <span className="text-muted-foreground">{r.period}</span> },
          {
            key: "metrics",
            header: "Metrics",
            render: (r) => <span className="tabular-nums text-muted-foreground">{Object.keys(r.data || {}).length}</span>,
          },
          {
            key: "status",
            header: "Status",
            render: (r) => <TokenBadge variant="success">{r.status || "ready"}</TokenBadge>,
          },
          { key: "generated", header: "Generated", render: (r) => <span className="text-muted-foreground whitespace-nowrap">{r.generated}</span> },
        ]}
        data={list.map((r: any, i: number) => ({ ...r, _key: `${r.name}-${i}` }))}
        keyExtractor={(r: any) => r._key}
        loading={loading}
        onRowClick={(r) => setDetails(r)}
        emptyTitle="No reports found"
        emptyDescription="System reports are generated on demand."
      />

      <Dialog open={details !== null} onOpenChange={(open) => { if (!open) setDetails(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" aria-hidden="true" /> {details?.name}
            </DialogTitle>
            <DialogDescription>
              {details?.type} report · {details?.period} · generated {details?.generated}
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
                    <tr><td className="px-4 py-6 text-center text-muted-foreground">No metrics in this report yet.</td></tr>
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
