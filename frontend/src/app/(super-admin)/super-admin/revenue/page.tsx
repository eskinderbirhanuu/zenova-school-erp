"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DollarSign, TrendingUp, Receipt, AlertCircle } from "lucide-react"
import { Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Line, ComposedChart, Legend } from "recharts"
import { usePlatformAdminDashboard, useDashboardTrends, usePlatformSchoolReport } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"

export default function SuperAdminRevenue() {
  const { data: dashboardData, isLoading: dashLoading } = usePlatformAdminDashboard()
  const { data: trendsData, isLoading: trendsLoading } = useDashboardTrends(12)
  const { data: schoolReport, isLoading: schoolsLoading } = usePlatformSchoolReport()
  const loading = dashLoading || trendsLoading || schoolsLoading
  const revenueTrend = (trendsData as any)?.revenue_trend || []
  const revenueSpark = revenueTrend.map((r: any) => r.revenue)

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Financial Control" description="Revenue monitoring and financial oversight" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => <div key={i} className="h-28 rounded-xl bg-muted/40 animate-pulse" />)}
        </div>
        <div className="h-72 rounded-xl bg-muted/40 animate-pulse" />
      </div>
    )
  }

  const d = dashboardData as any
  const monthly = d?.total_revenue ?? 0
  const pending = d?.pending_fees ?? 0
  const invoiced = d?.invoiced_fees ?? 0
  const paid = d?.paid_fees ?? 0
  const rankings = (d?.school_rankings ?? schoolReport ?? []) as any[]
  const topRevenue = rankings[0]?.revenue ?? 0

  return (
    <div className="space-y-6">
      <PageHeader title="Financial Control" description="Revenue monitoring and financial oversight" />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title="Revenue MTD" value={formatCurrency(monthly)} icon={DollarSign} sparklineData={revenueSpark.length ? revenueSpark : undefined} />
        <KPICard title="Paid Fees" value={formatCurrency(paid)} icon={TrendingUp} />
        <KPICard title="Invoiced Fees" value={formatCurrency(invoiced)} icon={Receipt} />
        <KPICard title="Pending Fees" value={formatCurrency(pending)} icon={AlertCircle} iconColor={pending > 0 ? "text-amber-600" : "text-emerald-600"} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Revenue Overview</CardTitle>
          <CardDescription>Paid platform fees per month — ETB, last 12 months</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={350}>
            <ComposedChart data={revenueTrend}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="month" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} fontSize={11} />
              <YAxis tick={{ fill: "hsl(var(--muted-foreground))" }} fontSize={11} width={70} />
              <Tooltip
                formatter={(value) => formatCurrency(Number(value))}
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, color: "hsl(var(--card-foreground))" }}
              />
              <Legend />
              <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Revenue (ETB)" />
              <Line type="monotone" dataKey="revenue" stroke="hsl(var(--chart-2))" strokeWidth={2} dot={false} name="Trend" />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">School Revenue Rankings</CardTitle>
            <CardDescription>Revenue by school — current month</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {rankings.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">No school revenue recorded yet this month.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-4 py-3 font-medium">School</th>
                    <th className="px-4 py-3 text-right font-medium">Revenue</th>
                    <th className="px-4 py-3 text-right font-medium">Transactions</th>
                  </tr>
                </thead>
                <tbody>
                  {rankings.map((s: any, i: number) => (
                    <tr key={s.school_id ?? s.school_name} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-2">
                          {i === 0 && <TokenBadge variant="success">Top</TokenBadge>}
                          <span className="font-medium">{s.school_name}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">{formatCurrency(s.revenue ?? 0)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{s.transactions ?? s.transaction_count ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Revenue Summary</CardTitle>
            <CardDescription>Current period fee pipeline breakdown</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              { label: "Total Pipeline", value: monthly, tone: "text-foreground" },
              { label: "Paid Fees", value: paid, tone: "text-emerald-600 dark:text-emerald-400" },
              { label: "Invoiced Fees", value: invoiced, tone: "text-blue-600 dark:text-blue-400" },
              { label: "Pending Fees", value: pending, tone: "text-amber-600 dark:text-amber-400" },
            ].map((item) => (
              <div key={item.label} className="border-b pb-3 last:border-0">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-muted-foreground">{item.label}</span>
                  <span className={`font-semibold tabular-nums ${item.tone}`}>{formatCurrency(item.value)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${monthly > 0 ? Math.min(100, (item.value / monthly) * 100) : 0}%` }}
                  />
                </div>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Rankings leader: {rankings[0]?.school_name || "—"} at {formatCurrency(topRevenue)}. Last updated {timeAgo(new Date().toISOString())}.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
