"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { formatCurrency } from "@/lib/currency"
import { usePlatformAdminDashboard, usePlatformHealth } from "@/hooks/queries"
import {
  Building2, Key, DollarSign,
  Plus, Receipt, ReceiptText, CheckCircle2, AlertTriangle,
} from "lucide-react"
import Link from "next/link"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import ChartsGrid from "@/components/dashboard/charts-grid"

/**
 * Super-admin dashboard — every displayed figure comes from the real
 * /platform/admin/dashboard response (month, year, total_transactions,
 * pending/invoiced/paid fees, total_revenue, school_rankings).
 * Honesty rules (same as the registrar/finance dashboards):
 *  - no fabricated school-growth or revenue time series (no such series is
 *    returned by the API) — school growth is rendered as the real
 *    school_rankings revenue table instead;
 *  - health/alerts come from the real /platform/health endpoint (live DB,
 *    Redis, license-server, and license checks) — never invented client-side;
 *  - KPI trends/sparklines are omitted unless backed by real series.
 */

const formatNumber = (n: number) =>
  new Intl.NumberFormat("en-US").format(n)

export default function SuperAdminDashboard() {
  const { data: dashboard, isLoading } = usePlatformAdminDashboard()
  const { data: health } = usePlatformHealth()
  const d = (dashboard ?? {}) as Record<string, any>

  const rankings = Array.isArray(d.school_rankings) ? d.school_rankings : []
  const schoolsThisMonth = rankings.length
  const totalTransactions = typeof d.total_transactions === "number" ? d.total_transactions : 0

  // Real fee-status breakdown from the platform dashboard payload.
  // Zero-amount statuses are filtered so the chart's honest empty state can
  // show when no fees exist at all.
  const feesByStatus = [
    { status: "Pending", amount: typeof d.pending_fees === "number" ? d.pending_fees : 0 },
    { status: "Invoiced", amount: typeof d.invoiced_fees === "number" ? d.invoiced_fees : 0 },
    { status: "Paid", amount: typeof d.paid_fees === "number" ? d.paid_fees : 0 },
  ].filter((f) => f.amount > 0)

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <FadeInUp>
          <PageHeader
            title="Mission Control"
            description={`Platform-wide fee and revenue overview for ${d.month ? new Date(d.year ?? new Date().getFullYear(), d.month - 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "the current month"}.`}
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
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title="Schools This Month" value={formatNumber(schoolsThisMonth)} icon={Building2} /></StaggerItem>
            <StaggerItem><KPICard title="Transactions" value={formatNumber(totalTransactions)} icon={Receipt} /></StaggerItem>
            <StaggerItem><KPICard title="Revenue MTD" value={typeof d.total_revenue === "number" ? formatCurrency(d.total_revenue) : "—"} icon={DollarSign} iconColor="text-success" /></StaggerItem>
            <StaggerItem><KPICard title="Paid Fees" value={typeof d.paid_fees === "number" ? formatCurrency(d.paid_fees) : "—"} icon={CheckCircle2} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="revenue-section">
          <div className="px-1">
            <h2 className="text-lg font-semibold tracking-tight">Revenue Analytics</h2>
            <p className="text-sm text-muted-foreground">Real platform fee data from the current billing month</p>
          </div>
        </FadeInUp>,
        <ChartsGrid key="revenue">
          <BarChartCard
            title="School Revenue Rankings"
            description={
              rankings.length === 0
                ? "No school revenue recorded yet for this month"
                : `Revenue by school (${rankings.length} schools with transactions)`
            }
            data={rankings.map((r: any) => ({ school: r.school_name, revenue: r.revenue }))}
            xKey="school"
            dataKey="revenue"
            name="Revenue"
            icon={Building2}
            delay={0.2}
            height={300}
            emptyMessage="No school revenue recorded yet"
          />
          <BarChartCard
            title="Platform Fees by Status"
            description="Pending, invoiced, and paid fee amounts this month"
            data={feesByStatus}
            xKey="status"
            dataKey="amount"
            name="Fees"
            icon={ReceiptText}
            delay={0.3}
            height={300}
            emptyMessage="No fees recorded yet"
          />
        </ChartsGrid>,

        ...(health ? [
          <FadeInUp delay={0.2} key="health-section">
            <div className="px-1">
              <h2 className="text-lg font-semibold tracking-tight">System Health</h2>
              <p className="text-sm text-muted-foreground">Live infrastructure checks from /platform/health, auto-refreshed every 30s</p>
            </div>
          </FadeInUp>,
          <ChartsGrid key="health">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckCircle2 className="h-4 w-4 text-primary" /> Services
                  <span className="ml-auto text-xs font-normal text-muted-foreground">{String(health.status ?? "unknown")}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Array.isArray(health.services)
                    ? (health.services as Record<string, any>[]).map((s) => (
                        <div key={s.name} className="flex items-center justify-between text-sm">
                          <span>{s.name}</span>
                          <span className="flex items-center gap-2">
                            {s.detail && <span className="text-xs text-muted-foreground">{s.detail}</span>}
                            <span
                              className={
                                s.status === "operational"
                                  ? "text-success text-xs font-medium"
                                  : s.status === "down"
                                    ? "text-destructive text-xs font-medium"
                                    : "text-warning text-xs font-medium"
                              }
                            >
                              {s.status}
                            </span>
                          </span>
                        </div>
                      ))
                    : <p className="text-sm text-muted-foreground">No service checks available</p>}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 text-warning" /> Alerts
                </CardTitle>
              </CardHeader>
              <CardContent>
                {Array.isArray(health.alerts) && (health.alerts as Record<string, any>[]).length > 0 ? (
                  <div className="space-y-2">
                    {(health.alerts as Record<string, any>[]).map((a, i) => (
                      <div key={i} className="flex items-start gap-2 text-sm">
                        <span
                          className={
                            a.severity === "critical"
                              ? "text-destructive text-xs font-medium mt-0.5"
                              : "text-warning text-xs font-medium mt-0.5"
                          }
                        >
                          {a.severity}
                        </span>
                        <span>{a.message}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-success" /> No active alerts
                  </p>
                )}
              </CardContent>
            </Card>
          </ChartsGrid>,
        ] : []),
      ]}
    />
  )
}
