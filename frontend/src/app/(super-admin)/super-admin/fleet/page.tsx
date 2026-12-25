"use client"

import { PageHeader } from "@/components/ui/page-header"
import { KPICard } from "@/components/ui/kpi-card"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { usePlatformFleetHealth } from "@/hooks/queries"
import { Server, Wifi, WifiOff, ShieldAlert, Building2, RefreshCw, Activity, KeyRound } from "lucide-react"
import { timeAgo } from "@/lib/time-ago"
import { useState } from "react"

function CpuSparkline({ history, cpu }: { history: { cpu_percent: number | null }[]; cpu: number | null }) {
  const samples = history.filter((h) => h.cpu_percent != null).map((h) => h.cpu_percent as number)
  if (samples.length < 2) return null
  const W = 72
  const H = 20
  const min = Math.min(...samples, 0)
  const max = Math.max(...samples, 100)
  const pts = samples
    .map((v, i) => {
      const x = (i / (samples.length - 1)) * W
      const y = H - ((v - min) / (max - min)) * H
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")
  const color = (cpu ?? samples[samples.length - 1]) >= 80 ? "text-destructive" : (cpu ?? samples[samples.length - 1]) >= 60 ? "text-amber-500" : "text-emerald-500"
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={`inline-block ${color}`} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export default function SuperAdminFleet() {
  const { data, isLoading, refetch, isFetching } = usePlatformFleetHealth()
  const [search, setSearch] = useState("")

  const fleet = (data as any)?.schools ?? []
  const summary = (data as any)?.summary
  const filtered = fleet.filter((s: any) =>
    !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.code.toLowerCase().includes(search.toLowerCase())
  )

  const statusMeta = (s: any) => {
    if (s.online) return { label: "Online", variant: "success" as const, icon: Wifi }
    if (s.offline_for_hours != null && s.offline_for_hours <= 24)
      return { label: `${s.offline_for_hours}h silent`, variant: "warning" as const, icon: Activity }
    return { label: s.offline_for_hours == null ? "Never reported" : "Offline", variant: "destructive" as const, icon: WifiOff }
  }

  const licenseMeta = (s: any) => {
    const st = (s.license_status || "").toLowerCase()
    if (st === "active") return { variant: "success" as const }
    if (!st) return { variant: "neutral" as const }
    if (st === "suspended" || st === "expired") return { variant: "destructive" as const }
    return { variant: "warning" as const }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="School Fleet Health"
        description="Live telemetry from every school server — heartbeats, versions, and security signals"
        actions={
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4${isFetching ? " animate-spin" : ""}`} aria-hidden="true" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title="Total Schools" value={summary?.total_schools ?? 0} icon={Building2} />
        <KPICard title="Online Now" value={summary?.online ?? 0} icon={Wifi} iconColor="text-emerald-600" />
        <KPICard
          title="Silent >24h"
          value={summary?.offline_over_24h ?? 0}
          icon={Server}
          iconColor={(summary?.offline_over_24h ?? 0) > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600"}
        />
        <KPICard
          title="Security Events (24h)"
          value={summary?.security_events_24h ?? 0}
          icon={ShieldAlert}
          iconColor={(summary?.security_events_24h ?? 0) > 0 ? "text-amber-600" : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-lg">
            <span>Per-School Telemetry</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by name or code…"
              className="h-9 w-56 rounded-md border border-input bg-background px-3 text-sm"
              aria-label="Filter schools"
            />
          </CardTitle>
          <CardDescription>
            Online = heartbeat within 2 reporting intervals. Security events = failed logins / MFA failures in the last 24h.
            CPU and Backup come from the school's heartbeat telemetry — a dash means that server has not reported yet, never simulated.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Server className="h-6 w-6 animate-pulse text-muted-foreground" aria-hidden="true" /></div>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No schools match the filter.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">School</th>
                  <th className="px-4 py-3 font-medium">Heartbeat</th>
                  <th className="px-4 py-3 font-medium">Last Seen</th>
                  <th className="px-4 py-3 font-medium">Version</th>
                  <th className="px-4 py-3 font-medium">License</th>
                  <th className="px-4 py-3 text-right font-medium">CPU</th>
                  <th className="px-4 py-3 font-medium">Backup</th>
                  <th className="px-4 py-3 text-right font-medium">Active Users</th>
                  <th className="px-4 py-3 text-right font-medium">Security 24h</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s: any) => {
                  const m = statusMeta(s)
                  const Icon = m.icon
                  return (
                    <tr key={s.id} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-medium">{s.name}</p>
                          <p className="font-mono text-xs text-muted-foreground">{s.code}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <TokenBadge variant={m.variant}>
                          <Icon className="h-3 w-3" aria-hidden="true" /> {m.label}
                        </TokenBadge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap" title={s.last_seen ? new Date(s.last_seen).toLocaleString() : undefined}>
                        {timeAgo(s.last_seen)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{s.last_version || "—"}</td>
                      <td className="px-4 py-3">
                        {s.license_status ? (
                          <TokenBadge variant={licenseMeta(s).variant}>
                            <KeyRound className="h-3 w-3" aria-hidden="true" /> {s.license_status}
                          </TokenBadge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="flex items-center justify-end gap-2">
                          {s.cpu_percent != null ? (
                            <TokenBadge variant={s.cpu_percent >= 80 ? "destructive" : s.cpu_percent >= 60 ? "warning" : "success"}>
                              {s.cpu_percent}%
                            </TokenBadge>
                          ) : (
                            <span className="text-muted-foreground" title="This school's server has not reported CPU telemetry yet">—</span>
                          )}
                          {s.cpu_history?.length > 1 ? (
                            <span title="Recent CPU samples (oldest → newest)">
                              <CpuSparkline history={s.cpu_history} cpu={s.cpu_percent} />
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {s.backup_healthy == null ? (
                          <span className="text-muted-foreground" title="No backup telemetry received yet">—</span>
                        ) : s.backup_healthy ? (
                          <TokenBadge variant="success">Healthy</TokenBadge>
                        ) : (
                          <TokenBadge variant="destructive">Stale/Failed</TokenBadge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{s.active_users}</td>
                      <td className="px-4 py-3 text-right">
                        {s.security_events_24h > 0 ? (
                          <TokenBadge variant="destructive">{s.security_events_24h}</TokenBadge>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
