"use client"

import { useMemo, useState } from "react"
import { Activity, Globe2, MonitorSmartphone, Radio, Server } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi } from "@/lib/session"
import { formatDateTime, formatRelative } from "@/lib/format"
import { AppShell } from "@/app/components/AppShell"
import { Badge, Banner, Card, CardHeader, PageHeader, Segmented, StatCard, type Tone } from "@/app/components/ui"
import { DataTable } from "@/app/components/DataTable"

type Presence = "all" | "online" | "stale" | "offline"

export default function MonitoringPage() {
  const t = useT()
  const dash = useApi<any>("/monitoring/dashboard")
  const fleet = useApi<any>("/monitoring/schools")
  const services = useApi<any>("/health/services")
  const [filter, setFilter] = useState<Presence>("all")

  const windowMin = fleet.data?.online_window_minutes || dash.data?.online_window_minutes || 10

  const schools = useMemo(() => {
    const now = Date.now()
    const rows: any[] = fleet.data?.schools || []
    return rows.map((s) => {
      const seen = s.last_seen_at ? new Date(s.last_seen_at).getTime() : 0
      const ageMin = seen ? (now - seen) / 60000 : Infinity
      const presence = s.online ? "online" : !seen ? "never" : ageMin <= 24 * 60 ? "stale" : "offline"
      return { ...s, presence, ageMin }
    })
  }, [fleet.data])

  const filtered = schools.filter((s) => filter === "all" || s.presence === filter)
  const counts = {
    online: schools.filter((s) => s.presence === "online").length,
    stale: schools.filter((s) => s.presence === "stale").length,
    offline: schools.filter((s) => s.presence === "offline" || s.presence === "never").length,
  }

  const presenceBadge = (p: string) => {
    const map: Record<string, { tone: Tone; key: string }> = {
      online: { tone: "success", key: "mon.online" },
      stale: { tone: "warning", key: "mon.stale" },
      offline: { tone: "danger", key: "mon.offline" },
      never: { tone: "neutral", key: "mon.never" },
    }
    const item = map[p] || map.never
    return <Badge tone={item.tone} dot>{t(item.key)}</Badge>
  }

  const svc = services.data
  const ls = svc?.license_server || {}

  return (
    <AppShell>
      <PageHeader title={t("mon.title")} subtitle={t("mon.subtitle")} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("mon.online")} value={dash.data?.online_now ?? "—"} icon={Radio} tone="success" loading={dash.loading} hint={t("mon.window", { minutes: windowMin })} />
        <StatCard label={t("dash.kpi.schools")} value={dash.data?.total_customers ?? "—"} icon={Globe2} loading={dash.loading} />
        <StatCard label={t("dash.kpi.activeLicences")} value={dash.data?.active_licenses ?? "—"} icon={MonitorSmartphone} tone="brand" loading={dash.loading} />
        <StatCard label={t("mon.stale")} value={counts.stale} icon={Activity} tone="warning" loading={fleet.loading} hint={t("mon.offline") + ": " + counts.offline} />
      </div>

      {dash.error ? <Banner tone="danger" className="mt-4">{dash.error}</Banner> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title={t("mon.services")} />
          <div className="space-y-3 p-5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium text-ink">Control Center API</p>
                <p className="text-xs text-muted">{svc ? t("mon.servicesOk") : t("mon.servicesDown")}</p>
              </div>
              <Badge tone={svc ? "success" : "danger"} dot>{svc ? "API" : "—"}</Badge>
            </div>
            <div className="flex items-start justify-between gap-3 border-t border-line pt-3">
              <div>
                <p className="font-medium text-ink">{t("set.licenceServer")}</p>
                <p className="text-xs text-muted">{ls.detail || (ls.reachable ? t("mon.servicesOk") : t("mon.servicesDown"))}</p>
              </div>
              <Badge tone={ls.reachable ? (ls.authenticated ? "success" : "warning") : "danger"} dot>
                {ls.reachable ? (ls.authenticated ? "OK" : "!") : "—"}
              </Badge>
            </div>
            <div className="flex items-start justify-between gap-3 border-t border-line pt-3">
              <div>
                <p className="font-medium text-ink">{t("mon.demo")}</p>
                <p className="text-xs text-muted">{svc?.demo?.configured ? svc.demo.school_name : t("mon.demoNotConfigured")}</p>
              </div>
              {svc?.demo?.configured ? (
                <Badge tone={svc.demo.active ? "success" : "neutral"} dot>{svc.demo.active ? t("staff.active") : t("staff.inactive")}</Badge>
              ) : null}
            </div>
            <div className="flex items-center gap-2 border-t border-line pt-3 text-xs text-muted">
              <Server className="h-4 w-4 text-subtle" aria-hidden />
              {t("mon.window", { minutes: windowMin })}
            </div>
          </div>
        </Card>

        <div className="lg:col-span-2">
          <div className="card overflow-hidden">
            <CardHeader
              title={t("mon.fleet")}
              action={
                <Segmented
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { id: "all", label: `${t("mon.filterAll")} (${schools.length})` },
                    { id: "online", label: `${t("mon.online")} (${counts.online})` },
                    { id: "stale", label: `${t("mon.stale")} (${counts.stale})` },
                    { id: "offline", label: `${t("mon.offline")} (${counts.offline})` },
                  ]}
                />
              }
            />
            <div className="p-4">
              <DataTable
                rows={filtered}
                rowKey={(r) => r.id}
                loading={fleet.loading}
                error={fleet.error}
                onRetry={fleet.reload}
                pageSize={8}
                searchable={(r) => `${r.name} ${r.school_code} ${r.version || ""}`}
                emptyTitle={t("mon.empty")}
                mobileTitle={(r) => r.name}
                columns={[
                  {
                    key: "name",
                    header: t("common.school"),
                    render: (r) => (
                      <div>
                        <p className="font-medium text-ink">{r.name}</p>
                        <p className="text-xs text-subtle">{r.school_code}</p>
                      </div>
                    ),
                    sortValue: (r) => r.name,
                  },
                  { key: "version", header: t("common.version"), render: (r) => <span className="tabular">{r.version || "—"}</span>, sortValue: (r) => r.version || "" },
                  { key: "presence", header: t("schools.presence"), render: (r) => presenceBadge(r.presence), sortValue: (r) => r.presence },
                  {
                    key: "seen",
                    header: t("schools.lastSeen"),
                    render: (r) => <span title={formatDateTime(r.last_seen_at)}>{r.last_seen_at ? formatRelative(r.last_seen_at) : "—"}</span>,
                    sortValue: (r) => r.last_seen_at || "",
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
