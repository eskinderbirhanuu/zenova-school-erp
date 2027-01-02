"use client"

import { AlertTriangle, BadgeCheck, Banknote, GraduationCap, Percent, Wallet } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi } from "@/lib/session"
import { formatMonth } from "@/lib/format"
import { Badge, Banner, Card, CardHeader, EmptyState, StatCard, type Tone } from "@/app/components/ui"
import { ChartCard, Donut, HBars, TrendArea } from "@/app/components/charts"
import { ReadOnlyBadge, TeamWorkspace, compact, pct } from "./common"

const RISK_TONE: Record<string, Tone> = { high: "danger", medium: "warning", low: "info" }

export function DirectorTeam() {
  const t = useT()
  const { data, loading, error, reload } = useApi<any>("/workspace/director/overview")
  const k = data?.kpis || {}
  const growth = (data?.growth || []).map((g: any) => ({ month: formatMonth(g.month), schools: g.schools, billed: g.billed, collected: g.collected }))
  const mix = (data?.licence_mix || []).filter((m: any) => m.count > 0).map((m: any) => ({ name: t(`lic.status.${m.status}`), value: m.count }))
  const risks: any[] = data?.risks || []

  return (
    <TeamWorkspace teamKey="director" badge={<ReadOnlyBadge />}>
      <Banner tone="info" className="mb-4">
        {t("dir.readOnly")} — {t("dir.estimateNote")}
      </Banner>
      {error ? <Banner tone="danger" className="mb-4">{error}</Banner> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("dir.kpiArr")} value={compact(k.arr_estimate)} icon={Banknote} tone="gold" loading={loading} />
        <StatCard label={t("dir.kpiMrr")} value={compact(k.mrr_estimate)} loading={loading} />
        <StatCard label={t("dir.kpiSchoolsActive")} value={k.schools_active ?? 0} icon={GraduationCap} tone="brand" loading={loading} hint={`${t("common.total")}: ${k.schools_total ?? 0}`} />
        <StatCard label={t("dir.kpiAtRisk")} value={k.schools_at_risk ?? 0} tone={Number(k.schools_at_risk) > 0 ? "warning" : "neutral"} loading={loading} hint={`${t("dir.churned")}: ${k.schools_churned ?? 0}`} />
        <StatCard label={t("dash.kpi.billed")} value={compact(k.billed)} loading={loading} />
        <StatCard label={t("dash.kpi.collected")} value={compact(k.collected)} icon={Wallet} tone="success" loading={loading} hint={`${t("dir.kpiCollection")}: ${pct(k.collection_rate)}`} />
        <StatCard label={t("dir.kpiOutstanding")} value={compact(k.outstanding)} tone="warning" loading={loading} hint={`${t("dash.kpi.overdue")}: ${compact(k.overdue_amount)}`} />
        <StatCard label={t("dir.kpiNetProfit")} value={compact(k.net_profit)} icon={Percent} tone={Number(k.net_profit) >= 0 ? "success" : "danger"} loading={loading} hint={`${t("dash.kpi.expiring")}: ${k.expiring_30_days ?? 0}`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <ChartCard title={t("dir.growth")} className="lg:col-span-2">
          <TrendArea
            data={growth}
            xKey="month"
            series={[
              { key: "schools", name: t("dash.kpi.schools") },
              { key: "billed", name: t("dash.kpi.billed"), color: "#e8a317" },
              { key: "collected", name: t("dash.kpi.collected"), color: "#0e9384" },
            ]}
            height={260}
          />
        </ChartCard>
        <ChartCard title={t("dir.licenceMix")}>
          <Donut data={mix} height={260} />
        </ChartCard>
        <ChartCard title={t("dir.topSchools")}>
          <HBars items={(data?.top_schools || []).map((s: any) => ({ label: s.school, value: s.revenue }))} format={(n) => compact(n)} />
        </ChartCard>
        <Card className="lg:col-span-2">
          <CardHeader title={t("dir.risks")} action={<Badge tone={risks.length ? "warning" : "success"}>{risks.length}</Badge>} />
          {risks.length === 0 ? (
            <EmptyState title={t("dir.noRisks")} icon={BadgeCheck} />
          ) : (
            <ul className="divide-y divide-line">
              {risks.slice(0, 12).map((r, i) => (
                <li key={i} className="flex items-start gap-3 px-5 py-3">
                  <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control ${r.severity === "high" ? "bg-danger-50 text-danger-600" : r.severity === "medium" ? "bg-warning-50 text-warning-700" : "bg-info-50 text-info-700"}`}>
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{r.title}</p>
                    <p className="text-xs text-muted">{t(`dir.risk.${r.kind}`)}</p>
                  </div>
                  <Badge tone={RISK_TONE[r.severity] || "neutral"}>{r.detail}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </TeamWorkspace>
  )
}
