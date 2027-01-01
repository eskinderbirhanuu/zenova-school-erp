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
import { pick, useLang } from "@/lib/i18n"

type Period = "this-month" | "last-month" | "this-quarter" | "this-year"

const COPY = {
  en: {
    thisMonth: "This Month", lastMonth: "Last Month", thisQuarter: "This Quarter", thisYear: "This Year",
    reportPeriod: "Report period",
    title: "Finance Hub", subtitle: "Real-time financial overview and transaction monitoring.",
    totalDebit: "Total Debit", totalCredit: "Total Credit", accounts: "Accounts", invoices: "Invoices",
    payments: "Payments", balance: "Balance", balanced: "Balanced",
    analytics: "Financial Analytics", analyticsDesc: "Revenue and expense trends over time",
    recentTransactions: "Recent Transactions", recentTransactionsDesc: "Latest financial activities",
    feePipeline: "Fee Pipeline", feePipelineDesc: "Invoiced → collected → outstanding (real invoice data)",
    actionAlerts: "Action Alerts", actionAlertsDesc: "Items requiring attention",
    outstandingReceivables: "Outstanding Receivables", receivablesDesc: "Aging breakdown of unpaid receivables",
    receivablesAging: "Outstanding receivables aging breakdown",
    noOutstanding: "No outstanding receivables — every invoice is settled.",
    receivableItemLabel: "{bucket} receivables: {amount}",
    totalOutstanding: "Total Outstanding",
    days0_30: "0–30 days", days31_60: "31–60 days", days61_90: "61–90 days", days90plus: "90+ days",
    payment: "Payment",
    invoiced: "Invoiced", collected: "Collected", outstanding: "Outstanding",
    pendingInvoices: "Pending invoices: {count}",
    overdueInvoices: "Overdue invoices: {count}",
    outstandingReceivablesAlert: "Outstanding receivables: {amount}",
    active: "Active",
  },
  am: {
    thisMonth: "በዚህ ወር", lastMonth: "በያለፈው ወር", thisQuarter: "በዚህ ሩብ ዓመት", thisYear: "በዚህ ዓመት",
    reportPeriod: "የሪፖርት ጊዜ",
    title: "የፋይናንስ ማዕከል", subtitle: "የገንዘብ አጠቃላይ እይታ እና የግብይት ክትትል በእውነተኛ ጊዜ።",
    totalDebit: "ጠቅላላ ዴቢት", totalCredit: "ጠቅላላ ክሬዲት", accounts: "ሂሳቦች", invoices: "ደረሰኝ ጥያቄዎች",
    payments: "ክፍያዎች", balance: "ቀሪ ሂሳብ", balanced: "ተመጣጣኝ",
    analytics: "የፋይናንስ ትንተና", analyticsDesc: "የገቢና ወጪ አዝማሚያ በጊዜ ሂደት",
    recentTransactions: "የቅርብ ጊዜ ግብይቶች", recentTransactionsDesc: "የቅርብ ጊዜ የፋይናንስ ተግባራት",
    feePipeline: "የክፍያ ፍሰት", feePipelineDesc: "የተደረሰበት → የተሰበሰበ → ያልተከፈለ (እውነተኛ የደረሰኝ መረጃ)",
    actionAlerts: "የእርምጃ ጥንቆጎች", actionAlertsDesc: "ትኩረት የሚሹ ነገሮች",
    outstandingReceivables: "ያልተከፈሉ ተቀባዮች", receivablesDesc: "ያልተከፈሉ ተቀባዮች የዕድሜ ክፍፍል",
    receivablesAging: "ያልተከፈሉ ተቀባዮች የዕድሜ ክፍፍል",
    noOutstanding: "ያልተከፈለ ተቀባይ የለም — ሁሉም ደረሰኝ ጥያቄ ተከፍሏል።",
    receivableItemLabel: "{bucket} ተቀባዮች፡ {amount}",
    totalOutstanding: "ጠቅላላ ያልተከፈለ",
    days0_30: "0–30 ቀናት", days31_60: "31–60 ቀናት", days61_90: "61–90 ቀናት", days90plus: "90+ ቀናት",
    payment: "ክፍያ",
    invoiced: "የተደረሰበት", collected: "የተሰበሰበ", outstanding: "ያልተከፈለ",
    pendingInvoices: "በመጠባበቅ ላይ ያሉ ደረሰኝ ጥያቄዎች፡ {count}",
    overdueInvoices: "ጊዜያቸው ያለፈ ደረሰኝ ጥያቄዎች፡ {count}",
    outstandingReceivablesAlert: "ያልተከፈሉ ተቀባዮች፡ {amount}",
    active: "ንቁ",
  },
  om: {
    thisMonth: "Ji'a Kana", lastMonth: "Ji'a Darbe", thisQuarter: "Kurmaana Kana", thisYear: "Waggaa Kana",
    reportPeriod: "Yeroo gabaasaa",
    title: "Giddu-gala Faayinaansii", subtitle: "Ilaalcha faayinaansii yeroo dhugaa fi hordoffii daldalaa.",
    totalDebit: "Debitii Waliigalaa", totalCredit: "Kireditii Waliigalaa", accounts: "Herregaawwan", invoices: "Gaafannoo Nagahee",
    payments: "Kaffaltiiwwan", balance: "Baqii", balanced: "Wal-madaalaa",
    analytics: "Xiinxala Faayinaansii", analyticsDesc: "Adeemsa galii fi baasii yeroo hunda",
    recentTransactions: "Daldalawwan Dhihoo", recentTransactionsDesc: "Tajaajila faayinaansii dhihoo",
    feePipeline: "Latee Kaffaltii", feePipelineDesc: "Gaafatame → walitti qabame → hafe (daataa nagahee dhugaa)",
    actionAlerts: "Akeekkachiisa Tarkaanfii", actionAlertsDesc: "Wantawwan xiyyeeffannoo barbaadan",
    outstandingReceivables: "Fudhatamaswwan Hin Kaffalamne", receivablesDesc: "Qoodinsa umurii fudhatamoota hin kaffalamne",
    receivablesAging: "Qoodinsa umurii fudhatamoota hin kaffalamne",
    noOutstanding: "Fudhatamni hin kaffalamne hin jiru — gaafannoon nagahee hundi xumurameera.",
    receivableItemLabel: "Fudhatamoota {bucket}: {amount}",
    totalOutstanding: "Waliigala Hin Kaffalamne",
    days0_30: "Guyyoota 0–30", days31_60: "Guyyoota 31–60", days61_90: "Guyyoota 61–90", days90plus: "Guyyoota 90+",
    payment: "Kaffaltii",
    invoiced: "Gaafatame", collected: "Walitti Qabame", outstanding: "Hafe",
    pendingInvoices: "Gaafannoo nagahee eegaa jiran: {count}",
    overdueInvoices: "Gaafannoo nagahee yeroon darbe: {count}",
    outstandingReceivablesAlert: "Fudhatamoota hin kaffalamne: {amount}",
    active: "Socho'aa",
  },
  ti: {
    thisMonth: "እዚ ወርሒ", lastMonth: "ዝሃለፈ ወርሒ", thisQuarter: "እዚ ርብዒ ዓመት", thisYear: "እዚ ዓመት",
    reportPeriod: "ናይ ጸብጻብ ግዜ",
    title: "ማዕከል ፋይናንስ", subtitle: "ናይ ፋይናንስ ቀጥሃ ኣረኣእያን ናይ ግብይታት ክትትልን።",
    totalDebit: "ጠቅላላ ዴቢት", totalCredit: "ጠቅላላ ክሬዲት", accounts: "ሕሳባት", invoices: "ደረሰኝቲ",
    payments: "ክፍሊታት", balance: "ቀሪ ሕሳብ", balanced: "ተመጣጠኒ",
    analytics: "ትንተና ፋይናንስ", analyticsDesc: "ኣንፈት ኣታዊን ወጻኢን ብግዜ",
    recentTransactions: "ናይ ቀረባ እዋን ግብይታት", recentTransactionsDesc: "እተን ናይ መወዳእታ ፋይናንስ ተግባራት",
    feePipeline: "መስመረ ክፍሊት", feePipelineDesc: "ዝተዋህቡ → ዝተኣከቡ → ዝሐረፉ (ናይ ሃቂ ደረሰኝ ሓበሬታ)",
    actionAlerts: "ማንቂያታት ተግባር", actionAlertsDesc: "ትክልር ዝደልዩ ነገራት",
    outstandingReceivables: "ዘይተዽፈሉ ተቀበልቲ", receivablesDesc: "ናይ ዘይተዽፈሉ ተቀበልቲ ብዕድሜ ምእሳብ",
    receivablesAging: "ናይ ዘይተዽፈሉ ተቀበልቲ ብዕድሜ ምእሳብ",
    noOutstanding: "ዘይተዽፈለ ተቀባሊ የለን — ኩሉ ደረሰኝ ተዽፊሉ ኣሎ።",
    receivableItemLabel: "ተቀበልቲ {bucket}: {amount}",
    totalOutstanding: "ጠቅላላ ዘይተዽፈለ",
    days0_30: "0–30 መዓልቲ", days31_60: "31–60 መዓልቲ", days61_90: "61–90 መዓልቲ", days90plus: "90+ መዓልቲ",
    payment: "ክፍሊት",
    invoiced: "ዝተዋህበ ደረሰኝ", collected: "ዝተኣከበ", outstanding: "ዘይተዽፈለ",
    pendingInvoices: "ኣብ ምጭባይ ዝለዉ ደረሰኝቲ: {count}",
    overdueInvoices: "ጊዜኦም ዝሃለፈ ደረሰኝቲ: {count}",
    outstandingReceivablesAlert: "ዘይተዽፈሉ ተቀበልቲ: {amount}",
    active: "ንጡፍ",
  },
}

const periodOrder: Period[] = ["this-month", "last-month", "this-quarter", "this-year"]

function PeriodSelector({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const periodLabels: Record<Period, string> = {
    "this-month": t.thisMonth,
    "last-month": t.lastMonth,
    "this-quarter": t.thisQuarter,
    "this-year": t.thisYear,
  }
  return (
    <div className="inline-flex rounded-lg border border-border/60 bg-muted/30 p-0.5" role="radiogroup" aria-label={t.reportPeriod}>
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
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
    // eslint-disable-next-line react-hooks/purity -- overdue check is relative to now at render time.
    return outstanding > 0 && !Number.isNaN(due) && due < Date.now()
  }).length

  // Real aging buckets on outstanding amounts (by due date, fallback created date)
  const buckets = [
    { label: t.days0_30, color: "bg-emerald-500/70", min: 0, max: 30 },
    { label: t.days31_60, color: "bg-amber-500/70", min: 31, max: 60 },
    { label: t.days61_90, color: "bg-orange-500/70", min: 61, max: 90 },
    { label: t.days90plus, color: "bg-red-500/70", min: 91, max: Infinity },
  ]
  const aging = buckets.map((b) => ({ ...b, value: 0 }))
  for (const i of invoicesList) {
    const outstanding = (Number(i.total_amount) || 0) - (Number(i.paid_amount) || 0)
    if (outstanding <= 0) continue
    // eslint-disable-next-line react-hooks/purity -- aging buckets are relative to now at render time.
    const ref = toDate(i.due_date) || toDate(i.created_at) || Date.now()
    // eslint-disable-next-line react-hooks/purity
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
        label: p.payer_name || p.student_name || p.reference || t.payment,
        detail: formatCurrency(p.amount || 0),
        time: timeAgo(p.created_at || p.payment_date || p.date),
        badge: { text: status.charAt(0).toUpperCase() + status.slice(1), variant },
      }
    })

  const funnelStages = [
    { name: t.invoiced, count: totalInvoiced, color: "bg-blue-500/70" },
    { name: t.collected, count: totalCollected, color: "bg-emerald-500/70" },
    { name: t.outstanding, count: totalOutstanding, color: "bg-amber-500/70" },
  ]

  const alertItems = [
    ...(pendingCount > 0 ? [{ message: t.pendingInvoices.replace("{count}", String(pendingCount)), severity: "warning" as const, time: t.active }] : []),
    ...(overdueCount > 0 ? [{ message: t.overdueInvoices.replace("{count}", String(overdueCount)), severity: "destructive" as const, time: t.active }] : []),
    ...(totalReceivable > 0 ? [{ message: t.outstandingReceivablesAlert.replace("{amount}", formatCurrency(totalReceivable)), severity: "info" as const, time: t.active }] : []),
  ]

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <PageHeader
          title={t.title}
          description={t.subtitle}
          actions={<PeriodSelector value={period} onChange={setPeriod} />}
        />
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StaggerItem><KPICard title={t.totalDebit} value={formatCurrency(debit)} icon={TrendingDown} /></StaggerItem>
            <StaggerItem><KPICard title={t.totalCredit} value={formatCurrency(credit)} icon={TrendingUp} accentColor="bg-emerald-500" /></StaggerItem>
            <StaggerItem><KPICard title={t.accounts} value={trialBalance?.rows?.length ?? 0} icon={Receipt} /></StaggerItem>
            <StaggerItem><KPICard title={t.invoices} value={invoicesList.length} icon={FileText} sparklineData={invoiceSpark.length > 1 ? invoiceSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t.payments} value={paymentsList.length} icon={Wallet} sparklineData={paymentSpark.length > 1 ? paymentSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t.balance} value={balanced ? t.balanced : formatCurrency(Number(balance))} icon={Scale} accentColor={balanced ? "bg-emerald-500" : "bg-red-500"} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title={t.analytics} description={t.analyticsDesc} /></FadeInUp>,
        <div key="mid" className="grid gap-6 lg:grid-cols-7">
          <div className="lg:col-span-4"><RevenueChartWidget widgetId="finance-revenue-chart" /></div>
          <FeedCard title={t.recentTransactions} description={t.recentTransactionsDesc} items={feedItems} delay={0.4} />
        </div>,
        <div key="bottom" className="grid gap-6 lg:grid-cols-7">
          <FunnelCard title={t.feePipeline} description={t.feePipelineDesc} stages={funnelStages} delay={0.5} />
          <AlertCenterCard title={t.actionAlerts} description={t.actionAlertsDesc} alerts={alertItems} delay={0.6} />
        </div>,
        <FadeInUp delay={0.7} key="receivables">
          <Card shadow="default">
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><DollarSign className="h-4 w-4 text-primary" /> {t.outstandingReceivables}</CardTitle><CardDescription>{t.receivablesDesc}</CardDescription></CardHeader>
            <CardContent>
              <div className="space-y-4" aria-label={t.receivablesAging}>
                {totalReceivable === 0 && (
                  <p className="text-sm text-muted-foreground">{t.noOutstanding}</p>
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
                      <div className="h-3 rounded-full bg-muted/30 overflow-hidden" role="meter" aria-valuenow={item.value} aria-valuemin={0} aria-valuemax={totalReceivable} aria-label={t.receivableItemLabel.replace("{bucket}", item.label).replace("{amount}", formatCurrency(item.value))}>
                        <div className={`h-full rounded-full ${item.color} transition-all duration-700 ease-out`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
                <div className="flex items-center justify-between border-t border-border/50 pt-3 text-sm">
                  <span className="font-semibold">{t.totalOutstanding}</span>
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
