"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { TokenBadge, actionBadgeVariant } from "@/components/ui/token-badge"
import { KPICard } from "@/components/ui/kpi-card"
import { ClipboardList, AlertTriangle, Clock } from "lucide-react"
import { useAuditLogs } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"

export default function SuperAdminAudit() {
  const [search, setSearch] = useState("")
  const { data, isLoading } = useAuditLogs({ search: search || undefined, limit: 200 })

  // useAuditLogs unwraps the paginated envelope — data may be the raw array or {logs}.
  const logs = (Array.isArray(data) ? data : (data as any)?.logs || []) as any[]
  const todayCount = logs.filter((l) => {
    if (!l.created_at) return false
    return new Date(l.created_at).toDateString() === new Date().toDateString()
  }).length
  const lastEvent = logs[0]?.created_at

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title="Events (latest 200)" value={logs.length} icon={ClipboardList} />
        <KPICard title="Today" value={todayCount} icon={Clock} />
        <KPICard
          title="Last Event"
          value={timeAgo(lastEvent)}
          icon={AlertTriangle}
          iconColor={lastEvent ? "text-emerald-600" : "text-muted-foreground"}
        />
      </div>

      <GenericListPage
        title="Audit Logs"
        description="Global audit trail across all schools"
        columns={[
          {
            key: "action",
            header: "Action",
            render: (l: any) => <TokenBadge variant={actionBadgeVariant(l.action)} mono>{l.action}</TokenBadge>,
          },
          {
            key: "user",
            header: "User",
            render: (l: any) => <span className="font-medium">{l.user}</span>,
          },
          {
            key: "resource",
            header: "Resource",
            render: (l: any) => <TokenBadge variant="neutral" mono>{l.resource || "—"}</TokenBadge>,
          },
          {
            key: "details",
            header: "Details",
            render: (l: any) => <span className="text-muted-foreground max-w-[220px] truncate block">{l.details || "-"}</span>,
          },
          {
            key: "timestamp",
            header: "When",
            render: (l: any) => (
              <span className="text-muted-foreground whitespace-nowrap" title={l.created_at ? new Date(l.created_at).toLocaleString() : undefined}>
                {timeAgo(l.created_at)}
              </span>
            ),
          },
        ]}
        data={logs}
        keyExtractor={(l: any) => l.id}
        loading={isLoading}
        searchPlaceholder="Search actions, users, resources..."
        onSearch={setSearch}
        emptyTitle="No audit logs found"
        emptyDescription="Platform activity will appear here as it happens."
      />
    </div>
  )
}
