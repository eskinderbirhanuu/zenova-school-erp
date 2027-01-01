"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { formatCurrency } from "@/lib/currency"
import { usePlatformAdminDashboard, useAuditLogs } from "@/hooks/queries"
import {
  Building2, Users, Key, Activity, DollarSign,
  Plus, Zap, Clock, CheckCircle2
} from "lucide-react"
import Link from "next/link"
import { useLanguage } from "@/lib/i18n"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import ChartsGrid from "@/components/dashboard/charts-grid"
import MetricBadgesRow from "@/components/dashboard/metric-badges-row"
import AlertCenterCard from "@/components/dashboard/alert-center-card"
import ActivityTableCard from "@/components/dashboard/activity-table-card"

const formatNumber = (n: number) =>
  new Intl.NumberFormat("en-US").format(n)

export default function SuperAdminDashboard() {
  const { t } = useLanguage()
  const { data: dashboard, isLoading } = usePlatformAdminDashboard()
  const { data: rawLogs } = useAuditLogs({ limit: 8 })
  const d = (dashboard || {}) as Record<string, any>
  const totals = (d.totals || {}) as Record<string, number>

  const schoolsGrowth = ((d.schools_growth || []) as any[])
  const revenueTrend = ((d.revenue_trend || []) as any[])
  const revenueSpark = revenueTrend.map((r) => r.revenue)
  const schoolsSpark = schoolsGrowth.map((r) => r.schools)

  // Real heartbeat staleness alerts — no synthetic alerts.
  const alerts = ((d.heartbeat_alerts || []) as any[]).map((a) => ({
    message: a.message as string,
    severity: (a.severity === "critical" ? "destructive" : "warning") as "destructive" | "warning",
    time: "heartbeat",
  }))

  const feeTotal = Number(d.total_revenue ?? 0) || 0
  const feeRows = [
    { id: "paid", label: t("Paid"), amount: Number(d.paid_fees ?? 0), icon: CheckCircle2, tone: "text-green-600 dark:text-green-400" },
    { id: "invoiced", label: t("Invoiced"), amount: Number(d.invoiced_fees ?? 0), icon: Clock, tone: "text-blue-600 dark:text-blue-400" },
    { id: "pending", label: t("Pending"), amount: Number(d.pending_fees ?? 0), icon: Zap, tone: "text-amber-600 dark:text-amber-400" },
  ]

  // Real platform audit trail (audit-logs endpoint; superuser sees all logs).
  const activity = (((rawLogs as any)?.logs) || (rawLogs as any) || []) as any[]
  const activityRows = activity.map((l: any) => ({
    id: l.id,
    action: l.action,
    table_name: l.resource,
    created_at: l.created_at,
    user_id: l.user,
  }))

  const stats = {
    schools: totals.schools_total != null ? formatNumber(totals.schools_total) : "—",
    schoolsActive: totals.schools_active != null ? formatNumber(totals.schools_active) : "—",
    licenses: totals.licenses_total != null ? formatNumber(totals.licenses_total) : "—",
    licensesActive: totals.licenses_active != null ? formatNumber(totals.licenses_active) : "—",
    revenue: d.total_revenue != null ? formatCurrency(d.total_revenue) : "—",
    users: totals.users_total != null ? formatNumber(totals.users_total) : "—",
  }

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <FadeInUp>
          <PageHeader
            title={t("Mission Control")}
            description={t("Platform-wide overview, system health, and key performance indicators at a glance.")}
            actions={
              <>
                <Link href="/super-admin/schools/new">
                  <Button variant="outline"><Plus className="h-4 w-4 mr-2" /> {t("Add School")}</Button>
                </Link>
                <Link href="/super-admin/licenses/new">
                  <Button><Key className="h-4 w-4 mr-2" /> {t("New License")}</Button>
                </Link>
              </>
            }
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StaggerItem><KPICard title={t("Total Schools")} value={stats.schools} icon={Building2} sparklineData={schoolsSpark.length ? schoolsSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t("Active Schools")} value={stats.schoolsActive} icon={Activity} /></StaggerItem>
            <StaggerItem><KPICard title={t("Licenses")} value={stats.licenses} icon={Key} description={stats.licensesActive !== "—" ? t("{count} active", { count: stats.licensesActive }) : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t("Platform Users")} value={stats.users} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title={t("Revenue MTD")} value={stats.revenue} icon={DollarSign} sparklineData={revenueSpark.length ? revenueSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t("Transactions MTD")} value={d.total_transactions != null ? formatNumber(d.total_transactions) : "—"} icon={Zap} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <MetricBadgesRow key="badges" metrics={[
          { label: t("Paid Fees"), value: formatCurrency(d.paid_fees ?? 0), icon: CheckCircle2 },
          { label: t("Invoiced Fees"), value: formatCurrency(d.invoiced_fees ?? 0), icon: Clock },
          { label: t("Pending Fees"), value: formatCurrency(d.pending_fees ?? 0), icon: Zap },
          { label: t("Fee Pipeline Total"), value: formatCurrency(feeTotal), icon: DollarSign },
        ]} />,
        <ChartsGrid key="charts">
          <BarChartCard
            title={t("School Growth")}
            description={t("Registered schools per month (last 12 months)")}
            data={schoolsGrowth}
            xKey="month"
            dataKey="schools"
            name={t("Schools")}
            icon={Building2}
            delay={0.2}
            height={300}
          />
          <AreaChartCard
            title={t("Revenue Trend")}
            description={t("Paid platform fees per month (last 12 months)")}
            data={revenueTrend}
            xKey="month"
            series={[{ dataKey: "revenue", name: t("Revenue"), color: "hsl(var(--primary))" }]}
            delay={0.3}
            height={300}
          />
        </ChartsGrid>,
        <div className="grid gap-6 lg:grid-cols-7" key="health">
          <div className="lg:col-span-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <DollarSign className="h-4 w-4 text-primary" aria-hidden="true" /> {t("Platform Fee Pipeline")}
                </CardTitle>
                <CardDescription>
                  {t("Current month ({period}) commission status by state", { period: d.month ? `${d.year}-${String(d.month).padStart(2, "0")}` : "…" })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {feeRows.map((row) => {
                  const pct = feeTotal > 0 ? Math.round((row.amount / feeTotal) * 100) : 0
                  const Icon = row.icon
                  return (
                    <div key={row.id}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 font-medium">
                          <Icon className={`h-4 w-4 ${row.tone}`} aria-hidden="true" /> {row.label}
                        </span>
                        <span className="tabular-nums">{formatCurrency(row.amount)} <span className="text-muted-foreground">({pct}%)</span></span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
                <p className="text-xs text-muted-foreground">
                  {t("Total pipeline {amount} across {count} transactions this month.", { amount: formatCurrency(feeTotal), count: d.total_transactions ?? 0 })}
                </p>
              </CardContent>
            </Card>
          </div>
          <div className="lg:col-span-3">
            <AlertCenterCard
              title={t("Alert Center")}
              description={t("School servers silent for over 24 hours")}
              alerts={alerts}
              emptyMessage={t("All schools reporting on schedule")}
            />
          </div>
        </div>,
        <ActivityTableCard
          key="activity"
          title={t("Recent Activity")}
          description={t("Latest platform audit events")}
          columns={[
            { key: "action", label: t("Action") },
            { key: "table_name", label: t("Resource") },
            { key: "created_at", label: t("Time") },
            { key: "user_id", label: t("User") },
          ]}
          data={activityRows}
        />,
      ]}
    />
  )
}
