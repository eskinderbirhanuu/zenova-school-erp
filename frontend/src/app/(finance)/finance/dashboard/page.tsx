"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useTrialBalance, useInvoices, usePayments, useInvoiceAging } from "@/hooks/queries"
import {
  TrendingDown, TrendingUp, Receipt, FileText, Wallet, Scale,
  DollarSign
} from "lucide-react"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { formatCurrency, toNumber } from "@/lib/currency"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import RevenueChartWidget from "@/components/dashboard/widgets/revenue-chart-widget"
import FeedCard from "@/components/dashboard/feed-card"
import FunnelCard from "@/components/dashboard/funnel-card"
import AlertCenterCard from "@/components/dashboard/alert-center-card"
import type { Invoice, Payment } from "@/types/api"

// Buckets as exposed by GET /finance/invoices/aging — invoice COUNTS per age
// bucket (per-bucket amounts are not returned; only total_overdue is an amount).
const agingBuckets: { key: string; label: string; color: string }[] = [
  { key: "current", label: "Current", color: "bg-emerald-500" },
  { key: "1_30", label: "1–30 Days", color: "bg-sky-500" },
  { key: "31_60", label: "31–60 Days", color: "bg-amber-500" },
  { key: "61_90", label: "61–90 Days", color: "bg-orange-500" },
  { key: "90_plus", label: "90+ Days", color: "bg-red-500" },
]

const DATA_SCOPE = "Most recent 200 invoices and 200 payments"

function shortDay(iso?: string): string {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

function monthKey(iso?: string): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short" })
}

function invoiceAmount(inv: Invoice): number {
  return toNumber(inv.total_amount ?? inv.amount)
}

function invoiceBadge(status: string) {
  if (status === "paid") return { text: "Paid", variant: "success" as const }
  if (status === "partial") return { text: "Partial", variant: "warning" as const }
  if (status === "cancelled" || status === "void") return { text: "Cancelled", variant: "default" as const }
  return { text: "Pending", variant: "info" as const }
}

function paymentBadge(status: string) {
  if (["completed", "paid", "success", "approved"].includes(status)) return { text: "Success", variant: "success" as const }
  if (status === "pending" || status === "partial") return { text: "Pending", variant: "warning" as const }
  if (status === "failed" || status === "rejected") return { text: "Failed", variant: "destructive" as const }
  return { text: "Info", variant: "info" as const }
}

/** Monthly invoiced vs collected, from real invoice/payment timestamps (last 6 active months). */
function buildMonthlySeries(invoices: Invoice[], payments: Payment[]) {
  const buckets = new Map<string, { invoiced: number; collected: number }>()
  const ensure = (k: string) => {
    let b = buckets.get(k)
    if (!b) { b = { invoiced: 0, collected: 0 }; buckets.set(k, b) }
    return b
  }
  for (const inv of invoices) {
    const k = monthKey(inv.created_at ?? inv.due_date)
    if (k) ensure(k).invoiced += invoiceAmount(inv)
  }
  for (const p of payments) {
    const k = monthKey(p.payment_date)
    if (k) ensure(k).collected += toNumber(p.amount)
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([k, v]) => ({ month: monthLabel(k), revenue: v.invoiced, expenses: v.collected }))
}

export default function FinanceDashboard() {
  const { data: tb, isLoading: tbLoading } = useTrialBalance()
  const { data: invoices, isLoading: invLoading } = useInvoices({ limit: 200 } as any)
  const { data: payments, isLoading: payLoading } = usePayments({ limit: 200 } as any)
  const { data: aging, isLoading: agingLoading } = useInvoiceAging()

  const loading = tbLoading || invLoading || payLoading || agingLoading
  const invoicesList = (invoices || []) as Invoice[]
  const paymentsList = (payments || []) as Payment[]
  const agingData = aging ?? { buckets: {}, total_overdue: 0 }

  const trialBalance = tb as any
  const debit = toNumber(trialBalance?.total_debit)
  const credit = toNumber(trialBalance?.total_credit)
  const balanced = debit === credit

  // ── Recent activity: real invoices + payments, newest first ──
  const feedItems = [
    ...paymentsList.map((p: Payment) => ({
      ts: p.payment_date ?? "",
      label: "Payment received",
      detail: formatCurrency(toNumber(p.amount)),
      time: shortDay(p.payment_date),
      badge: paymentBadge(p.status ?? ""),
    })),
    ...invoicesList.map((inv: Invoice) => ({
      ts: inv.created_at ?? inv.due_date ?? "",
      label: `Invoice ${inv.invoice_number} issued`,
      detail: formatCurrency(invoiceAmount(inv)),
      time: shortDay(inv.created_at ?? inv.due_date),
      badge: invoiceBadge(inv.status ?? ""),
    })),
  ]
    .sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0))
    .slice(0, 6)

  // ── Collections funnel: invoiced → collected → outstanding (from invoices) ──
  const invoicedTotal = invoicesList.reduce((s: number, inv: Invoice) => s + invoiceAmount(inv), 0)
  const collectedTotal = invoicesList.reduce((s: number, inv: Invoice) => s + toNumber(inv.paid_amount), 0)
  const outstandingTotal = Math.max(invoicedTotal - collectedTotal, 0)
  const funnelStages = [
    { name: "Invoiced", count: invoicedTotal, color: "bg-primary" },
    { name: "Collected", count: collectedTotal, color: "bg-emerald-500" },
    { name: "Outstanding", count: outstandingTotal, color: "bg-amber-500" },
  ]

  // ── Alerts derived from real data ──
  const pendingCount = invoicesList.filter((inv: Invoice) => inv.status === "pending" || inv.status === "partial").length
  const overdueCount = agingBuckets
    .filter((b) => b.key !== "current")
    .reduce((s, b) => s + toNumber(agingData.buckets[b.key] ?? 0), 0)
  const alertItems = [
    ...(pendingCount > 0
      ? [{ message: `Open invoices: ${pendingCount} awaiting full payment`, severity: "warning" as const, time: "Active" }]
      : []),
    ...(overdueCount > 0
      ? [{ message: `Overdue invoices: ${overdueCount} past due date`, severity: "destructive" as const, time: "Active" }]
      : []),
  ]

  // ── Aging card: counts per bucket + the one real amount the API returns ──
  const totalInAging = agingBuckets.reduce((s, b) => s + toNumber(agingData.buckets[b.key] ?? 0), 0)
  const monthlySeries = buildMonthlySeries(invoicesList, paymentsList)

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <PageHeader
          title="Finance Hub"
          description={`Real-time financial overview and transaction monitoring. ${DATA_SCOPE}.`}
        />
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StaggerItem><KPICard title="Total Debit" value={formatCurrency(debit)} icon={TrendingDown} /></StaggerItem>
            <StaggerItem><KPICard title="Total Credit" value={formatCurrency(credit)} icon={TrendingUp} iconColor="text-success" /></StaggerItem>
            <StaggerItem><KPICard title="Accounts" value={trialBalance?.rows?.length ?? 0} icon={Receipt} /></StaggerItem>
            <StaggerItem><KPICard title="Invoices" value={invoicesList.length} icon={FileText} /></StaggerItem>
            <StaggerItem><KPICard title="Payments" value={paymentsList.length} icon={Wallet} /></StaggerItem>
            <StaggerItem>
              <KPICard
                title="Balance"
                value={balanced ? "Balanced" : formatCurrency(Math.abs(debit - credit))}
                icon={Scale}
                iconColor={balanced ? "text-success" : "text-destructive"}
              />
            </StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title="Financial Analytics" description="Monthly billing and collections from real records" /></FadeInUp>,
        <div key="mid" className="grid gap-6 lg:grid-cols-7">
          <div className="lg:col-span-4">
            <RevenueChartWidget
              widgetId="finance-revenue-chart"
              data={monthlySeries}
              title="Invoiced vs Collected"
              description={`Monthly billing and collections (${DATA_SCOPE.toLowerCase()})`}
              seriesNames={["Invoiced", "Collected"]}
            />
          </div>
          <FeedCard
            title="Recent Transactions"
            description="Latest invoices and payments"
            items={feedItems}
            emptyMessage="No invoices or payments yet"
            delay={0.4}
          />
        </div>,
        <div key="bottom" className="grid gap-6 lg:grid-cols-7">
          <FunnelCard
            title="Collections Funnel"
            description={`Invoiced to collected conversion (${DATA_SCOPE.toLowerCase()})`}
            stages={funnelStages}
            delay={0.5}
          />
          <AlertCenterCard
            title="Action Alerts"
            description="Items requiring attention"
            alerts={alertItems}
            emptyMessage="No alerts — nothing open or overdue"
            delay={0.6}
          />
        </div>,
        <FadeInUp delay={0.7} key="receivables">
          <Card shadow="default">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><DollarSign className="h-4 w-4 text-primary" /> Receivables by Age</CardTitle>
              <CardDescription>
                Open invoices by days past due. The API returns invoice counts per bucket — only the total
                overdue amount is an exact figure.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {totalInAging === 0 ? (
                <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">
                  No open invoices — receivables are clear
                </div>
              ) : (
                <div className="space-y-4" aria-label="Open invoices aging breakdown">
                  {agingBuckets.map((item) => {
                    const count = toNumber(agingData.buckets[item.key] ?? 0)
                    const pct = totalInAging > 0 ? (count / totalInAging) * 100 : 0
                    return (
                      <div key={item.key} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-muted-foreground">{item.label}</span>
                          <span className="font-semibold tabular-nums">{count} {count === 1 ? "invoice" : "invoices"}</span>
                        </div>
                        <div className="h-3 rounded-full bg-muted/30 overflow-hidden" role="meter" aria-valuenow={count} aria-valuemin={0} aria-valuemax={totalInAging} aria-label={`${item.label}: ${count} open invoices`}>
                          <div className={`h-full rounded-full ${item.color} transition-all duration-700 ease-out`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                  <div className="flex items-center justify-between border-t border-border/50 pt-3 text-sm">
                    <span className="font-semibold">Total overdue amount</span>
                    <span className="text-lg font-bold tabular-nums">{formatCurrency(toNumber(agingData.total_overdue))}</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </FadeInUp>,
      ]}
    />
  )
}
