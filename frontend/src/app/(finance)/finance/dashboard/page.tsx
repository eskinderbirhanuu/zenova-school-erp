"use client"

import { useState } from "react"
import { KPICard } from "@/components/ui/kpi-card"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useTrialBalance, useInvoices, usePayments } from "@/hooks/queries"
import {
  TrendingDown, TrendingUp, Receipt, FileText, Wallet, Scale,
  DollarSign
} from "lucide-react"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import RevenueChartWidget from "@/components/dashboard/widgets/revenue-chart-widget"
import FeedCard from "@/components/dashboard/feed-card"
import FunnelCard from "@/components/dashboard/funnel-card"
import AlertCenterCard from "@/components/dashboard/alert-center-card"

type Period = "this-month" | "last-month" | "this-quarter" | "this-year"

const periodLabels: Record<Period, string> = {
  "this-month": "This Month",
  "last-month": "Last Month",
  "this-quarter": "This Quarter",
  "this-year": "This Year",
}

const periodOrder: Period[] = ["this-month", "last-month", "this-quarter", "this-year"]

function PeriodSelector({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-border/60 bg-muted/30 p-0.5" role="radiogroup" aria-label="Report period">
      {periodOrder.map((p) => (
        <button
          key={p} role="radio" aria-checked={value === p} onClick={() => onChange(p)}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200 ${
            value === p ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >{periodLabels[p]}</button>
      ))}
    </div>
  )
}

function toDate(v: string | null | undefined): number {
  if (!v) return NaN
  const t = new Date(v).getTime()
  return Number.isNaN(t) ? NaN : t
}

export default function FinanceDashboard() {
  const [period, setPeriod] = useState<Period>("this-month")
  const { data: tb, isLoading: tbLoading } = useTrialBalance()
  const { data: invoices, isLoading: invLoading } = useInvoices({ limit: 200 } as any)
  const { data: payments, isLoading: payLoading } = usePayments({ limit: 200 } as any)

  const loading = tbLoading || invLoading || payLoading
  const invoicesList = (invoices || []) as any[]
  const paymentsList = (payments || []) as any[]
  const trialBalance = tb as any
  const debit = trialBalance?.total_debit ?? 0
  const credit = trialBalance?.total_credit ?? 0
  const balance = Math.abs(debit - credit).toFixed(2)
  const balanced = debit === credit

  // Real invoice pipeline
  const totalInvoiced = invoicesList.reduce((s, i) => s + (Number(i.total_amount) || 0), 0)
  const totalCollected = invoicesList.reduce((s, i) => s + (Number(i.paid_amount) || 0), 0)
  const totalOutstanding = Math.max(0, totalInvoiced - totalCollected)
  const pendingCount = invoicesList.filter((i) => ["pending", "partial", "unpaid"].includes(String(i.status || "").toLowerCase())).length
  const overdueCount = invoicesList.filter((i) => {
    const due = toDate(i.due_date)
    const outstanding = (Number(i.total_amount) || 0) - (Number(i.paid_amount) || 0)
    return outstanding > 0 && !Number.isNaN(due) && due < Date.now()
  }).length

  // Real aging buckets on outstanding amounts (by due date, fallback created date)
  const buckets = [
    { label: "0–30 days", color: "bg-emerald-500/70", min: 0, max: 30 },
    { label: "31–60 days", color: "bg-amber-500/70", min: 31, max: 60 },
    { label: "61–90 days", color: "bg-orange-500/70", min: 61, max: 90 },
    { label: "90+ days", color: "bg-red-500/70", min: 91, max: Infinity },
  ]
  const aging = buckets.map((b) => ({ ...b, value: 0 }))
  for (const i of invoicesList) {
    const outstanding = (Number(i.total_amount) || 0) - (Number(i.paid_amount) || 0)
    if (outstanding <= 0) continue
    const ref = toDate(i.due_date) || toDate(i.created_at) || Date.now()
    const days = Math.max(0, Math.floor((Date.now() - ref) / 86_400_000))
    const bucket = buckets.find((b) => days >= b.min && days <= b.max)
    if (bucket) aging[buckets.indexOf(bucket)].value += outstanding
  }
  const totalReceivable = aging.reduce((s, a) => s + a.value, 0)

  // Real sparklines: chronological amounts (latest 10)
  const byDate = (a: any, b: any) => (toDate(a.created_at || a.payment_date || a.date) || 0) - (toDate(b.created_at || b.payment_date || b.date) || 0)
  const invoiceSpark = [...invoicesList].sort(byDate).slice(-10).map((i) => Number(i.total_amount) || 0)
  const paymentSpark = [...paymentsList].sort(byDate).slice(-10).map((p) => Number(p.amount) || 0)

  // Real recent-activity feed from payments
  const feedItems = [...paymentsList]
    .sort(byDate)
    .reverse()
    .slice(0, 6)
    .map((p: any) => {
      const status = String(p.status || "completed").toLowerCase()
      const variant = (status === "completed" ? "success" : status === "failed" ? "destructive" : "warning") as
        "success" | "destructive" | "warning"
      return {
        label: p.payer_name || p.student_name || p.reference || "Payment",
        detail: formatCurrency(p.amount || 0),
        time: timeAgo(p.created_at || p.payment_date || p.date),
        badge: { text: status.charAt(0).toUpperCase() + status.slice(1), variant },
      }
    })

  const funnelStages = [
    { name: "Invoiced", count: totalInvoiced, color: "bg-blue-500/70" },
    { name: "Collected", count: totalCollected, color: "bg-emerald-500/70" },
    { name: "Outstanding", count: totalOutstanding, color: "bg-amber-500/70" },
  ]

  const alertItems = [
    ...(pendingCount > 0 ? [{ message: `Pending invoices: ${pendingCount}`, severity: "warning" as const, time: "Active" }] : []),
    ...(overdueCount > 0 ? [{ message: `Overdue invoices: ${overdueCount}`, severity: "destructive" as const, time: "Active" }] : []),
    ...(totalReceivable > 0 ? [{ message: `Outstanding receivables: ${formatCurrency(totalReceivable)}`, severity: "info" as const, time: "Active" }] : []),
  ]

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <PageHeader
          title="Finance Hub"
          description="Real-time financial overview and transaction monitoring."
          actions={<PeriodSelector value={period} onChange={setPeriod} />}
        />
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StaggerItem><KPICard title="Total Debit" value={formatCurrency(debit)} icon={TrendingDown} /></StaggerItem>
            <StaggerItem><KPICard title="Total Credit" value={formatCurrency(credit)} icon={TrendingUp} accentColor="bg-emerald-500" /></StaggerItem>
            <StaggerItem><KPICard title="Accounts" value={trialBalance?.rows?.length ?? 0} icon={Receipt} /></StaggerItem>
            <StaggerItem><KPICard title="Invoices" value={invoicesList.length} icon={FileText} sparklineData={invoiceSpark.length > 1 ? invoiceSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title="Payments" value={paymentsList.length} icon={Wallet} sparklineData={paymentSpark.length > 1 ? paymentSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title="Balance" value={balanced ? "Balanced" : formatCurrency(Number(balance))} icon={Scale} accentColor={balanced ? "bg-emerald-500" : "bg-red-500"} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title="Financial Analytics" description="Revenue and expense trends over time" /></FadeInUp>,
        <div key="mid" className="grid gap-6 lg:grid-cols-7">
          <div className="lg:col-span-4"><RevenueChartWidget widgetId="finance-revenue-chart" /></div>
          <FeedCard title="Recent Transactions" description="Latest financial activities" items={feedItems} delay={0.4} />
        </div>,
        <div key="bottom" className="grid gap-6 lg:grid-cols-7">
          <FunnelCard title="Fee Pipeline" description="Invoiced → collected → outstanding (real invoice data)" stages={funnelStages} delay={0.5} />
          <AlertCenterCard title="Action Alerts" description="Items requiring attention" alerts={alertItems} delay={0.6} />
        </div>,
        <FadeInUp delay={0.7} key="receivables">
          <Card shadow="default">
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><DollarSign className="h-4 w-4 text-primary" /> Outstanding Receivables</CardTitle><CardDescription>Aging breakdown of unpaid receivables</CardDescription></CardHeader>
            <CardContent>
              <div className="space-y-4" aria-label="Outstanding receivables aging breakdown">
                {totalReceivable === 0 && (
                  <p className="text-sm text-muted-foreground">No outstanding receivables — every invoice is settled.</p>
                )}
                {aging.map((item) => {
                  const pct = totalReceivable > 0 ? (item.value / totalReceivable) * 100 : 0
                  if (item.value === 0) return null
                  return (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-muted-foreground">{item.label}</span>
                        <span className="font-semibold tabular-nums">{formatCurrency(item.value)}</span>
                      </div>
                      <div className="h-3 rounded-full bg-muted/30 overflow-hidden" role="meter" aria-valuenow={item.value} aria-valuemin={0} aria-valuemax={totalReceivable} aria-label={`${item.label} receivables: ${formatCurrency(item.value)}`}>
                        <div className={`h-full rounded-full ${item.color} transition-all duration-700 ease-out`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
                <div className="flex items-center justify-between border-t border-border/50 pt-3 text-sm">
                  <span className="font-semibold">Total Outstanding</span>
                  <span className="text-lg font-bold tabular-nums">{formatCurrency(totalReceivable)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </FadeInUp>,
      ]}
    />
  )
}
