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
    { label: "Paid", amount: Number(d.paid_fees ?? 0), icon: CheckCircle2, tone: "text-green-600 dark:text-green-400" },
    { label: "Invoiced", amount: Number(d.invoiced_fees ?? 0), icon: Clock, tone: "text-blue-600 dark:text-blue-400" },
    { label: "Pending", amount: Number(d.pending_fees ?? 0), icon: Zap, tone: "text-amber-600 dark:text-amber-400" },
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
            title="Mission Control"
            description="Platform-wide overview, system health, and key performance indicators at a glance."
            actions={
              <>
                <Link href="/super-admin/schools/new">
                  <Button variant="outline"><Plus className="h-4 w-4 mr-2" /> Add School</Button>
                </Link>
                <Link href="/super-admin/licenses/new">
                  <Button><Key className="h-4 w-4 mr-2" /> New License</Button>
                </Link>
              </>
            }
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StaggerItem><KPICard title="Total Schools" value={stats.schools} icon={Building2} sparklineData={schoolsSpark.length ? schoolsSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title="Active Schools" value={stats.schoolsActive} icon={Activity} /></StaggerItem>
            <StaggerItem><KPICard title="Licenses" value={stats.licenses} icon={Key} description={stats.licensesActive !== "—" ? `${stats.licensesActive} active` : undefined} /></StaggerItem>
            <StaggerItem><KPICard title="Platform Users" value={stats.users} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title="Revenue MTD" value={stats.revenue} icon={DollarSign} sparklineData={revenueSpark.length ? revenueSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title="Transactions MTD" value={d.total_transactions != null ? formatNumber(d.total_transactions) : "—"} icon={Zap} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <MetricBadgesRow key="badges" metrics={[
          { label: "Paid Fees", value: formatCurrency(d.paid_fees ?? 0), icon: CheckCircle2 },
          { label: "Invoiced Fees", value: formatCurrency(d.invoiced_fees ?? 0), icon: Clock },
          { label: "Pending Fees", value: formatCurrency(d.pending_fees ?? 0), icon: Zap },
          { label: "Fee Pipeline Total", value: formatCurrency(feeTotal), icon: DollarSign },
        ]} />,
        <ChartsGrid key="charts">
          <BarChartCard
            title="School Growth"
            description="Registered schools per month (last 12 months)"
            data={schoolsGrowth}
            xKey="month"
            dataKey="schools"
            name="Schools"
            icon={Building2}
            delay={0.2}
            height={300}
          />
          <AreaChartCard
            title="Revenue Trend"
            description="Paid platform fees per month (last 12 months)"
            data={revenueTrend}
            xKey="month"
            series={[{ dataKey: "revenue", name: "Revenue", color: "hsl(var(--primary))" }]}
            delay={0.3}
            height={300}
          />
        </ChartsGrid>,
        <div className="grid gap-6 lg:grid-cols-7" key="health">
          <div className="lg:col-span-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <DollarSign className="h-4 w-4 text-primary" aria-hidden="true" /> Platform Fee Pipeline
                </CardTitle>
                <CardDescription>
                  Current month ({d.month ? `${d.year}-${String(d.month).padStart(2, "0")}` : "…"}) commission status by state
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {feeRows.map((row) => {
                  const pct = feeTotal > 0 ? Math.round((row.amount / feeTotal) * 100) : 0
                  const Icon = row.icon
                  return (
                    <div key={row.label}>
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
                  Total pipeline {formatCurrency(feeTotal)} across {d.total_transactions ?? 0} transactions this month.
                </p>
              </CardContent>
            </Card>
          </div>
          <div className="lg:col-span-3">
            <AlertCenterCard
              title="Alert Center"
              description="School servers silent for over 24 hours"
              alerts={alerts}
              emptyMessage="All schools reporting on schedule"
            />
          </div>
        </div>,
        <ActivityTableCard
          key="activity"
          title="Recent Activity"
          description="Latest platform audit events"
          columns={[
            { key: "action", label: "Action" },
            { key: "table_name", label: "Resource" },
            { key: "created_at", label: "Time" },
            { key: "user_id", label: "User" },
          ]}
          data={activityRows}
        />,
      ]}
    />
  )
}
