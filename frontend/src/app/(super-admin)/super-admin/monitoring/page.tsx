"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Cloud, Database, Gauge, Server, CheckCircle, XCircle, AlertTriangle, ClipboardList } from "lucide-react"
import { useIgaMetrics, useIgaHealthSummary } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"

export default function SuperAdminMonitoring() {
  const { data: metrics, isLoading: metricsLoading } = useIgaMetrics()
  const { data: health, isLoading: healthLoading } = useIgaHealthSummary()

  if (metricsLoading || healthLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="System Health" description="Platform-wide monitoring and performance metrics" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {[...Array(5)].map((_, i) => <div key={i} className="h-28 rounded-xl bg-muted/40 animate-pulse" />)}
        </div>
        <div className="h-64 rounded-xl bg-muted/40 animate-pulse" />
      </div>
    )
  }

  const s = (metrics as any)?.summary || {}
  const f = (metrics as any)?.finance || {}
  const u = (metrics as any)?.users || {}
  const servers = (health as any)?.servers || []
  const healthy = health?.status === "healthy"
  const expiring = s.expiring_within_30d || 0

  return (
    <div className="space-y-6">
      <PageHeader title="System Health" description="Platform-wide monitoring and performance metrics" />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <KPICard
          title="Server Status"
          value={healthy ? "Healthy" : "Degraded"}
          icon={Server}
          iconColor={healthy ? "text-emerald-600" : "text-amber-600"}
        />
        <KPICard
          title="Database"
          value={health?.checks?.database === "healthy" ? "Connected" : "Unhealthy"}
          icon={Database}
          iconColor={health?.checks?.database === "healthy" ? "text-emerald-600" : "text-red-600 dark:text-red-400"}
        />
        <KPICard
          title="Server Identity"
          value={health?.checks?.server_identity === "healthy" ? "Registered" : "Missing"}
          icon={Cloud}
          iconColor={health?.checks?.server_identity === "healthy" ? "text-emerald-600" : "text-red-600 dark:text-red-400"}
        />
        <KPICard title="Revenue (30d)" value={formatCurrency(f.revenue_last_30d || 0)} icon={Gauge} />
        <KPICard
          title="Licenses Expiring (30d)"
          value={expiring}
          icon={AlertTriangle}
          iconColor={expiring > 0 ? "text-amber-600" : "text-emerald-600"}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Registered Servers</CardTitle>
            <CardDescription>All server identities across the platform</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Server ID</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">VPS</th>
                  <th className="px-4 py-3 font-medium">Sync</th>
                </tr>
              </thead>
              <tbody>
                {servers.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">No servers registered</td></tr>
                )}
                {servers.map((sv: any, i: number) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3 font-mono text-xs font-medium">{sv.server_id?.slice(0, 12)}…</td>
                    <td className="px-4 py-3"><TokenBadge variant="info">{sv.role || "—"}</TokenBadge></td>
                    <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{sv.vps_url || "Local"}</td>
                    <td className="px-4 py-3">
                      {sv.sync_enabled
                        ? <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-label="Sync enabled" />
                        : <XCircle className="h-4 w-4 text-muted-foreground" aria-label="Sync disabled" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Platform Summary</CardTitle>
            <CardDescription>Aggregate platform metrics</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <tbody>
                {[
                  { name: "Total Schools", value: String(s.total_schools || 0) },
                  { name: "Active Licenses", value: String(s.active_licenses || 0) },
                  { name: "Expiring (30d)", value: String(expiring), warn: expiring > 0 },
                  { name: "Total Revenue", value: formatCurrency(f.total_revenue || 0) },
                  { name: "Students", value: String(u.students || 0) },
                  { name: "Teachers", value: String(u.teachers || 0) },
                  { name: "Staff", value: String(u.staff || 0) },
                  { name: "Parents", value: String(u.parents || 0) },
                  { name: "Branches", value: String(u.branches || 0) },
                ].map((m, i) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3 font-medium">{m.name}</td>
                    <td className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${m.warn ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                      {m.warn && <AlertTriangle className="mr-1 inline h-3 w-3" aria-hidden="true" />}
                      {m.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" /> Recent Audit Activity
          </CardTitle>
          <CardDescription>Latest 20 audit events across the platform</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Table</th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Time</th>
              </tr>
            </thead>
            <tbody>
              {(metrics?.activity?.recent_audit || []).length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">No audit events</td></tr>
              )}
              {(metrics?.activity?.recent_audit || []).map((a: any, i: number) => (
                <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="px-4 py-3"><TokenBadge variant="neutral" mono>{a.action || "—"}</TokenBadge></td>
                  <td className="px-4 py-3 font-mono text-xs">{a.table_name || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{a.user_id?.slice(0, 8) || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap" title={a.created_at ? new Date(a.created_at).toLocaleString() : undefined}>
                    {timeAgo(a.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
