"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  BadgeCheck,
  CircleDollarSign,
  Clock,
  GraduationCap,
  Radio,
  TrendingUp,
  Wallet,
  WifiOff,
} from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useSession } from "@/lib/session"
import { formatCompactMoney, formatMoney, formatMonth, formatNumber, formatRelative } from "@/lib/format"
import { AppShell } from "@/app/components/AppShell"
import { Badge, Banner, Card, CardHeader, EmptyState, ErrorState, PageHeader, Skeleton, StatCard, type Tone } from "@/app/components/ui"
import { ChartCard, Donut, GroupedBars, TrendArea } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"

const LICENCE_TONES: Record<string, Tone> = { active: "success", pending: "info", suspended: "warning", expired: "danger", revoked: "neutral" }

export default function DashboardPage() {
  const t = useT()
  const router = useRouter()
  const { me } = useSession()
  const { data, loading, error, status, reload } = useApi<any>("/admin/overview")

  useEffect(() => {
    if (me && !me.is_owner) router.replace(`/team/${me.team}`)
  }, [me, router])

  if (me && !me.is_owner) return null

  if (error && !loading) {
    return (
      <AppShell>
        <PageHeader title={t("dash.title")} />
        <ErrorState message={status === 403 ? t("common.forbidden") : error} onRetry={reload} />
      </AppShell>
    )
  }

  const kpis = data?.kpis || {}
  const growth = (data?.schools_growth || []).map((g: any) => ({ month: formatMonth(g.month), schools: g.schools }))
  const revenue = (data?.revenue || []).map((r: any) => ({ month: formatMonth(r.month), billed: r.billed, collected: r.collected }))
  const mix = (data?.licence_mix || []).filter((m: any) => m.count > 0).map((m: any) => ({ name: t(`lic.status.${m.status}`), value: m.count }))
  const risks: any[] = data?.risks || []
  const activity: any[] = data?.activity || []
  const fleet: any[] = data?.fleet || []

  const riskTone: Record<string, Tone> = { high: "danger", medium: "warning", low: "info" }

  return (
    <AppShell>
      <PageHeader title={t("dash.title")} subtitle={t("dash.subtitle")} badge={<span className="text-xs text-subtle">{t("dash.estimate")}</span>} />

      {kpis.test_schools > 0 ? (
        <Banner tone="neutral" className="mb-4">
          {t("dash.testHidden", { count: kpis.test_schools })}
        </Banner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("dash.kpi.schools")} value={formatNumber(kpis.schools)} icon={GraduationCap} tone="brand" loading={loading} hint={kpis.offline ? `${t("mon.offline")}: ${kpis.offline}` : undefined} />
        <StatCard label={t("dash.kpi.activeLicences")} value={formatNumber(kpis.active_licences)} icon={BadgeCheck} tone="success" loading={loading} hint={`${t("dash.kpi.expiring")}: ${formatNumber(kpis.expiring_30_days)}`} />
        <StatCard label={t("dash.kpi.online")} value={formatNumber(kpis.online_now)} icon={Radio} tone="info" loading={loading} />
        <StatCard label={t("dash.kpi.mrr")} value={formatCompactMoney(kpis.mrr_estimate)} icon={TrendingUp} tone="gold" loading={loading} />
        <StatCard label={t("dash.kpi.billed")} value={formatCompactMoney(kpis.billed)} icon={CircleDollarSign} loading={loading} />
        <StatCard label={t("dash.kpi.collected")} value={formatCompactMoney(kpis.collected)} icon={Wallet} tone="success" loading={loading} />
        <StatCard label={t("dash.kpi.outstanding")} value={formatCompactMoney(kpis.outstanding)} icon={Clock} tone="warning" loading={loading} hint={`${t("dash.kpi.overdue")}: ${formatNumber(kpis.overdue_count)}`} />
        <StatCard label={t("dash.kpi.netProfit")} value={formatCompactMoney(kpis.net_profit)} icon={TrendingUp} tone={Number(kpis.net_profit) >= 0 ? "success" : "danger"} loading={loading} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <ChartCard title={t("dash.chart.revenue")} className="lg:col-span-2">
          {loading ? (
            <Skeleton className="h-[240px] w-full" />
          ) : (
            <GroupedBars
              data={revenue}
              xKey="month"
              series={[
                { key: "billed", name: t("dash.kpi.billed") },
                { key: "collected", name: t("dash.kpi.collected"), color: "#0e9384" },
              ]}
            />
          )}
        </ChartCard>
        <ChartCard title={t("dash.chart.licenceMix")}>
          {loading ? <Skeleton className="h-[240px] w-full" /> : <Donut data={mix} height={240} />}
        </ChartCard>
        <ChartCard title={t("dash.chart.growth")} className="lg:col-span-3">
          {loading ? <Skeleton className="h-[220px] w-full" /> : <TrendArea data={growth} xKey="month" series={[{ key: "schools", name: t("dash.kpi.schools") }]} height={220} />}
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("dash.risks")} action={<Link href="/schools" className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">{t("common.viewAll")}</Link>} />
          {loading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : risks.length === 0 ? (
            <EmptyState title={t("dash.noRisks")} />
          ) : (
            <ul className="divide-y divide-line">
              {risks.map((r, i) => (
                <li key={i} className="flex items-start gap-3 px-5 py-3">
                  <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control ${r.severity === "high" ? "bg-danger-50 text-danger-600" : r.severity === "medium" ? "bg-warning-50 text-warning-700" : "bg-info-50 text-info-700"}`}>
                    {r.kind === "school_offline" ? <WifiOff className="h-3.5 w-3.5" aria-hidden /> : <AlertTriangle className="h-3.5 w-3.5" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{r.title}</p>
                    <p className="text-xs text-muted">{t(`dash.risk.${r.kind}`)}</p>
                  </div>
                  <Badge tone={riskTone[r.severity] || "neutral"}>{r.detail}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title={t("dash.activity")} action={<Link href="/settings" className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">{t("common.viewAll")}</Link>} />
          {loading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : activity.length === 0 ? (
            <EmptyState title={t("dash.noActivity")} />
          ) : (
            <ul className="divide-y divide-line">
              {activity.map((a) => (
                <li key={a.id} className="px-5 py-2.5">
                  <p className="text-sm text-ink">{a.sentence || a.action}</p>
                  <p className="mt-0.5 text-xs text-subtle">
                    {a.actor || "admin"} · {formatRelative(a.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <h2 className="mb-2 text-sm font-semibold text-ink">{t("dash.fleet")}</h2>
        <DataTable
          rows={fleet}
          rowKey={(r) => r.id}
          loading={loading}
          pageSize={10}
          emptyTitle={t("schools.emptyTitle")}
          mobileTitle={(r) => r.name}
          columns={[
            {
              key: "name",
              header: t("common.school"),
              render: (r) => (
                <Link href={`/schools/${r.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                  {r.name}
                </Link>
              ),
            },
            { key: "code", header: t("schools.code"), render: (r) => <span className="font-mono text-xs">{r.school_code}</span> },
            { key: "version", header: t("common.version"), render: (r) => <span className="tabular">{r.version || "—"}</span> },
            {
              key: "presence",
              header: t("schools.presence"),
              render: (r) => (
                <Badge tone={r.presence === "online" ? "success" : r.presence === "stale" ? "warning" : "danger"} dot>
                  {t(`ops.presence.${r.presence}`)}
                </Badge>
              ),
            },
            {
              key: "licence",
              header: t("schools.licence"),
              render: (r) => <Badge tone={LICENCE_TONES[r.licence_status] || "neutral"}>{t(`lic.status.${r.licence_status}`)}</Badge>,
            },
            { key: "seen", header: t("schools.lastSeen"), render: (r) => <span className="text-xs text-muted">{r.last_seen_at ? formatRelative(r.last_seen_at) : "—"}</span> },
          ]}
        />
      </div>
    </AppShell>
  )
}
