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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    financialControl: "Financial Control", financialControlDesc: "Revenue monitoring and financial oversight",
    revenueMtd: "Revenue MTD", paidFees: "Paid Fees", invoicedFees: "Invoiced Fees", pendingFees: "Pending Fees",
    revenueOverview: "Revenue Overview", revenueOverviewDesc: "Paid platform fees per month — ETB, last 12 months",
    revenueEtb: "Revenue (ETB)", trend: "Trend",
    schoolRankings: "School Revenue Rankings", schoolRankingsDesc: "Revenue by school — current month",
    noRevenue: "No school revenue recorded yet this month.",
    school: "School", revenue: "Revenue", transactions: "Transactions", top: "Top",
    revenueSummary: "Revenue Summary", revenueSummaryDesc: "Current period fee pipeline breakdown",
    totalPipeline: "Total Pipeline",
    rankingsLeader: "Rankings leader: {name} at {amount}. Last updated {time}.",
  },
  am: {
    financialControl: "የፋይናንስ ቁጥጥር", financialControlDesc: "የገቢ ክትትል እና የፋይናንስ ቁጥጥር",
    revenueMtd: "የወሩ ገቢ", paidFees: "የተከፈሉ ክፍያዎች", invoicedFees: "የተደረሰነ ክፍያዎች", pendingFees: "በመጠባበቅ ላይ ያሉ ክፍያዎች",
    revenueOverview: "የገቢ አጠቃላይ እይታ", revenueOverviewDesc: "በወር የተከፈሉ የመድረክ ክፍያዎች — ብር፣ ያለፉት 12 ወራት",
    revenueEtb: "ገቢ (ብር)", trend: "አዝማሚያ",
    schoolRankings: "የትምህርት ቤት ገቢ ደረጃ", schoolRankingsDesc: "በትምህርት ቤት የገቢ መጠን — የአሁኑ ወር",
    noRevenue: "በዚህ ወር እስካሁን የትምህርት ቤት ገቢ አልተመዘገበም።",
    school: "ትምህርት ቤት", revenue: "ገቢ", transactions: "ግብይቶች", top: "ከፍተኛ",
    revenueSummary: "የገቢ ማጠቃለያ", revenueSummaryDesc: "የአሁኑ ወቅት የክፍያ ፍሰት ክፍፍል",
    totalPipeline: "ጠቅላላ ፍሰት",
    rankingsLeader: "የደረጃ አስቀዳሚ: {name} በ{amount}። መጨረሻ የተሻሻለው {time}።",
  },
  om: {
    financialControl: "To'annoo Faayinaansii", financialControlDesc: "Hordoffii galii fi to'annoo faayinaansii",
    revenueMtd: "Galii Ji'a Kanaa", paidFees: "Kaffaltiiwwan Kaffalame", invoicedFees: "Kaffaltiiwwan Nagahee Bahe", pendingFees: "Kaffaltiiwwan Eegaa Jiran",
    revenueOverview: "Ilaalcha Waliigalaa Galii", revenueOverviewDesc: "Kaffaltiiwwan waltajjii ji'aan kaffalaman — ETB, ji'ooota 12 darban",
    revenueEtb: "Galii (ETB)", trend: "Adeemsa",
    schoolRankings: "Sadarkaa Galii Manneen Barnootaa", schoolRankingsDesc: "Galii mana barumsaadhaan — ji'a ammaa",
    noRevenue: "Ji'a kana keessa galii mana barumsaa hin galmeeffamne.",
    school: "Mana Barumsaa", revenue: "Galii", transactions: "Daldala", top: "Jalqaba",
    revenueSummary: "Cuunfaa Galii", revenueSummaryDesc: "Qoodinsi adeemsa kaffaltii yeroo ammaa",
    totalPipeline: "Waliigala Adeemsaa",
    rankingsLeader: "Dursaa sadarkaa: {name} {amount} irratti. Yeroo dhumaa haaromfame {time}.",
  },
  ti: {
    financialControl: "ፋይናንሳዊ ቁጽጽር", financialControlDesc: "ክትትል ኣታዊን ፋይናንሳዊ ቁጽጽርን",
    revenueMtd: "ኣታዊ ናይዚ ወርሒ", paidFees: "ዝተኸፍለ ክፍሊታት", invoicedFees: "ዝወጽኣሎም ክፍሊታት", pendingFees: "ኣብ ትጽቢት ዘለዉ ክፍሊታት",
    revenueOverview: "ሓፈሻዊ ኣረኣእያ ኣታዊ", revenueOverviewDesc: "በወርሒ ዝተኸፍሉ ክፍሊታት መድረኽ — ETB፣ ናይ መወዳእታ 12 ኣዋርሕ",
    revenueEtb: "ኣታዊ (ETB)", trend: "ኣንፈት",
    schoolRankings: "ደረጃ ኣታዊ ኣብያተ ትምህርቲ", schoolRankingsDesc: "ኣታዊ በቤት ትምህርቲ — ናይዚ ወርሒ",
    noRevenue: "ኣብዚ ወርሒ ክሳብ ሕጂ ኣታዊ ቤት ትምህርቲ ኣይተመዝገበን።",
    school: "ቤት ትምህርቲ", revenue: "ኣታዊ", transactions: "ግብይታት", top: "ቀዳማዊ",
    revenueSummary: "ጥሪት ኣታዊ", revenueSummaryDesc: "ናይዚ ክፍለ-ግዜ ክፍልፋል መስመር ክፍሊት",
    totalPipeline: "ጠቕላላ መስመር",
    rankingsLeader: "መራሒ ደረጃ: {name} ብ{amount}። ናይ መወዳእታ ዝተሓደሰ {time}።",
  },
}

export default function SuperAdminRevenue() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: dashboardData, isLoading: dashLoading } = usePlatformAdminDashboard()
  const { data: trendsData, isLoading: trendsLoading } = useDashboardTrends(12)
  const { data: schoolReport, isLoading: schoolsLoading } = usePlatformSchoolReport()
  const loading = dashLoading || trendsLoading || schoolsLoading
  const revenueTrend = (trendsData as any)?.revenue_trend || []
  const revenueSpark = revenueTrend.map((r: any) => r.revenue)

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.financialControl} description={t.financialControlDesc} />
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
      <PageHeader title={t.financialControl} description={t.financialControlDesc} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.revenueMtd} value={formatCurrency(monthly)} icon={DollarSign} sparklineData={revenueSpark.length ? revenueSpark : undefined} />
        <KPICard title={t.paidFees} value={formatCurrency(paid)} icon={TrendingUp} />
        <KPICard title={t.invoicedFees} value={formatCurrency(invoiced)} icon={Receipt} />
        <KPICard title={t.pendingFees} value={formatCurrency(pending)} icon={AlertCircle} iconColor={pending > 0 ? "text-amber-600" : "text-emerald-600"} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t.revenueOverview}</CardTitle>
          <CardDescription>{t.revenueOverviewDesc}</CardDescription>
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
              <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name={t.revenueEtb} />
              <Line type="monotone" dataKey="revenue" stroke="hsl(var(--chart-2))" strokeWidth={2} dot={false} name={t.trend} />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t.schoolRankings}</CardTitle>
            <CardDescription>{t.schoolRankingsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {rankings.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t.noRevenue}</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-4 py-3 font-medium">{t.school}</th>
                    <th className="px-4 py-3 text-right font-medium">{t.revenue}</th>
                    <th className="px-4 py-3 text-right font-medium">{t.transactions}</th>
                  </tr>
                </thead>
                <tbody>
                  {rankings.map((s: any, i: number) => (
                    <tr key={s.school_id ?? s.school_name} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-2">
                          {i === 0 && <TokenBadge variant="success">{t.top}</TokenBadge>}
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
            <CardTitle className="text-lg">{t.revenueSummary}</CardTitle>
            <CardDescription>{t.revenueSummaryDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              { label: t.totalPipeline, value: monthly, tone: "text-foreground" },
              { label: t.paidFees, value: paid, tone: "text-emerald-600 dark:text-emerald-400" },
              { label: t.invoicedFees, value: invoiced, tone: "text-blue-600 dark:text-blue-400" },
              { label: t.pendingFees, value: pending, tone: "text-amber-600 dark:text-amber-400" },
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
              {t.rankingsLeader.replace("{name}", rankings[0]?.school_name || "—").replace("{amount}", formatCurrency(topRevenue)).replace("{time}", timeAgo(new Date().toISOString()))}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
