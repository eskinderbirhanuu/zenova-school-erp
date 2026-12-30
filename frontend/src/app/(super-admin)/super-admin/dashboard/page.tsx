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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    missionControl: "Mission Control",
    missionDesc: "Platform-wide overview, system health, and key performance indicators at a glance.",
    addSchool: "Add School", newLicense: "New License",
    totalSchools: "Total Schools", activeSchools: "Active Schools", licenses: "Licenses",
    activeCount: "{count} active", platformUsers: "Platform Users",
    revenueMtd: "Revenue MTD", transactionsMtd: "Transactions MTD",
    paidFees: "Paid Fees", invoicedFees: "Invoiced Fees", pendingFees: "Pending Fees", pipelineTotal: "Fee Pipeline Total",
    schoolGrowth: "School Growth", schoolGrowthDesc: "Registered schools per month (last 12 months)", schools: "Schools",
    revenueTrend: "Revenue Trend", revenueTrendDesc: "Paid platform fees per month (last 12 months)", revenue: "Revenue",
    platformFeePipeline: "Platform Fee Pipeline",
    commissionStatus: "Current month ({month}) commission status by state",
    pipelineSummary: "Total pipeline {total} across {count} transactions this month.",
    paid: "Paid", invoiced: "Invoiced", pending: "Pending",
    alertCenter: "Alert Center", alertDesc: "School servers silent for over 24 hours",
    alertEmpty: "All schools reporting on schedule",
    recentActivity: "Recent Activity", recentActivityDesc: "Latest platform audit events",
    action: "Action", resource: "Resource", time: "Time", user: "User",
  },
  am: {
    missionControl: "የተልዕኮ መቆጣጠሪያ",
    missionDesc: "በመድረኩ ሁሉ ያለው አጠቃላይ እይታ፣ የስርዓት ጤና እና ዋና የአፈጻጸም አመልካቾች በአንድ እይታ።",
    addSchool: "ትምህርት ቤት ጨምር", newLicense: "አዲስ ፈቃድ",
    totalSchools: "ጠቅላላ ትምህርት ቤቶች", activeSchools: "ንቁ ትምህርት ቤቶች", licenses: "ፈቃዶች",
    activeCount: "{count} ንቁ", platformUsers: "የመድረክ ተጠቃሚዎች",
    revenueMtd: "የወሩ ገቢ", transactionsMtd: "የወሩ ግብይቶች",
    paidFees: "የተከፈሉ ክፍያዎች", invoicedFees: "የተደረሰነ ክፍያዎች", pendingFees: "በመጠባበቅ ላይ ያሉ ክፍያዎች", pipelineTotal: "ጠቅላላ የክፍያ ፍሰት",
    schoolGrowth: "የትምህርት ቤቶች እድገት", schoolGrowthDesc: "በወር የተመዘገቡ ትምህርት ቤቶች (ያለፉት 12 ወራት)", schools: "ትምህርት ቤቶች",
    revenueTrend: "የገቢ አዝማሚያ", revenueTrendDesc: "በወር የተከፈሉ የመድረክ ክፍያዎች (ያለፉት 12 ወራት)", revenue: "ገቢ",
    platformFeePipeline: "የመድረክ ክፍያ ፍሰት",
    commissionStatus: "የአሁኑ ወር ({month}) የኮሚሽን ሁኔታ በደረጃ",
    pipelineSummary: "ጠቅላላ ፍሰት {total} በዚህ ወር በ{count} ግብይቶች።",
    paid: "ተከፍሏል", invoiced: "ደረሰኝ ተፈጥሯል", pending: "በመጠባበቅ ላይ",
    alertCenter: "የማንቂያ ማዕከል", alertDesc: "ከ24 ሰዓት በላይ ዝምታ ያላቸው የትምህርት ቤት አገልጋዮች",
    alertEmpty: "ሁሉም ትምህርት ቤቶች በተያዘው ጊዜ ሪፖርት እያደረጉ ነው",
    recentActivity: "የቅርብ ጊዜ እንቅስቃሴ", recentActivityDesc: "የመድረኩ የቅርብ ጊዜ የኦዲት ክስተቶች",
    action: "ተግባር", resource: "ሀብት", time: "ጊዜ", user: "ተጠቃሚ",
  },
  om: {
    missionControl: "To'annoo Ergamaa",
    missionDesc: "Ilaalcha waltajjii guutuu, fayyummaa sirnaa fi agarsiistuu raawwii ijoo al-tokkotti.",
    addSchool: "Mana Barumsaa Dabali", newLicense: "Eeyyama Haaraa",
    totalSchools: "Waliigala Manneen Barnootaa", activeSchools: "Manneen Barnootaa Socho'an", licenses: "Eeyyamoota",
    activeCount: "{count} socho'aa jira", platformUsers: "Fayyadamtoota Waltajjii",
    revenueMtd: "Galii Ji'a Kanaa", transactionsMtd: "Daldala Ji'a Kanaa",
    paidFees: "Kaffaltiiwwan Kaffalame", invoicedFees: "Kaffaltiiwwan Nagahee Bahe", pendingFees: "Kaffaltiiwwan Eegaa Jiran", pipelineTotal: "Waliigala Kaffaltii Adeemsaa",
    schoolGrowth: "Guddina Manneen Barnootaa", schoolGrowthDesc: "Manneen barnootaa ji'aan galmaa'an (ji'ooota 12 darban)", schools: "Manneen Barnootaa",
    revenueTrend: "Adeemsa Galii", revenueTrendDesc: "Kaffaltiiwwan waltajjii ji'aan kaffalaman (ji'ooota 12 darban)", revenue: "Galii",
    platformFeePipeline: "Adeemsa Kaffaltii Waltajjii",
    commissionStatus: "Haala komiishinii ji'a ammaa ({month}) sadarkaadhaan",
    pipelineSummary: "Waliigala adeemsa {total} ji'a kana daldala {count} keessatti.",
    paid: "Kaffalame", invoiced: "Nagaheen Bahe", pending: "Eegaa jira",
    alertCenter: "Giddu-gala Akeekkachiisaa", alertDesc: "Tajaajiltoonni mana barumsaa sa'aatii 24 caalaaf callisan",
    alertEmpty: "Manneen barnootaa hundi yeroo isaanii eeguun gabaasaa jiru",
    recentActivity: "Sochii Dhiyoo", recentActivityDesc: "Ta'oota odiitii waltajjii dhiyoo",
    action: "Gochaa", resource: "Qabeenya", time: "Yeroo", user: "Fayyadamaa",
  },
  ti: {
    missionControl: "መቆጻጸሪ ዕላማ",
    missionDesc: "ሃፈሻዊ ትሕዝቶ ናይ መድረኽ፣ ጥዕና ስርዓትን ቀንድን ኣመልካኽቲ ኣፈጻጽማን ብሃደ እይታ።",
    addSchool: "ወስዝ ቤት ትምህርቲ", newLicense: "ሃድር ፍቃድ",
    totalSchools: "ጠቅላላ ኣብያተ ትምህርቲ", activeSchools: "ንጡፋታት ኣብያተ ትምህርቲ", licenses: "ፍቃዳት",
    activeCount: "{count} ንጡፍ", platformUsers: "ተጠቀምቲ መድረኽ",
    revenueMtd: "ኣታዊ ናይዚ ወርሒ", transactionsMtd: "ግብይታት ናይዚ ወርሒ",
    paidFees: "ዝተዽፈሉ ክፍሊታት", invoicedFees: "ደረሰኝ ዝተፈጠረሎም ክፍሊታት", pendingFees: "ኣብ ምጭባይ ዘለዉ ክፍሊታት", pipelineTotal: "ጠቅላላ መስመረ ክፍሊት",
    schoolGrowth: "ዕቤት ኣብያተ ትምህርቲ", schoolGrowthDesc: "ብወርሒ ዝተመዝገቡ ኣብያተ ትምህርቲ (ዝሃለፉ 12 ኣዋርሕ)", schools: "ኣብያተ ትምህርቲ",
    revenueTrend: "ኣንፈት ኣታዊ", revenueTrendDesc: "ብወርሒ ዝተዽፈሉ ናይ መድረኽ ክፍሊታት (ዝሃለፉ 12 ኣዋርሕ)", revenue: "ኣታዊ",
    platformFeePipeline: "መስመረ ክፍሊት መድረኽ",
    commissionStatus: "ኩነታት ኮሚሽን ናይዚ ወርሒ ({month}) ብደረጃ",
    pipelineSummary: "ጠቅላላ መስመረ {total} ኣብ {count} ግብይታት ናይዚ ወርሒ።",
    paid: "ተዽፊሉ", invoiced: "ደረሰኝ ተፈጢሩ", pending: "ኣብ ምጭባይ",
    alertCenter: "ማዕከል መጠንቀቅታ", alertDesc: "ናይ ኣብያተ ትምህርቲ ሰርቨራት ልዕሊ 24 ሰዓት ዝሕረት ዘለዉም",
    alertEmpty: "ኩሎም ኣብያተ ትምህርቲ ብእዋኑ ኣራጅጾም ኣለው",
    recentActivity: "ናይ ቀረባ እዋን ተግባር", recentActivityDesc: "እተን ናይ መወዳእታ ናይ መድረኽ ፍጻመታት ኦዲት",
    action: "ተግባር", resource: "ሃብቲ", time: "እዋን", user: "ተጠቃሚ",
  },
}

const formatNumber = (n: number) =>
  new Intl.NumberFormat("en-US").format(n)

export default function SuperAdminDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
    { label: t.paid, amount: Number(d.paid_fees ?? 0), icon: CheckCircle2, tone: "text-green-600 dark:text-green-400" },
    { label: t.invoiced, amount: Number(d.invoiced_fees ?? 0), icon: Clock, tone: "text-blue-600 dark:text-blue-400" },
    { label: t.pending, amount: Number(d.pending_fees ?? 0), icon: Zap, tone: "text-amber-600 dark:text-amber-400" },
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
            title={t.missionControl}
            description={t.missionDesc}
            actions={
              <>
                <Link href="/super-admin/schools/new">
                  <Button variant="outline"><Plus className="h-4 w-4 mr-2" /> {t.addSchool}</Button>
                </Link>
                <Link href="/super-admin/licenses/new">
                  <Button><Key className="h-4 w-4 mr-2" /> {t.newLicense}</Button>
                </Link>
              </>
            }
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <StaggerItem><KPICard title={t.totalSchools} value={stats.schools} icon={Building2} sparklineData={schoolsSpark.length ? schoolsSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t.activeSchools} value={stats.schoolsActive} icon={Activity} /></StaggerItem>
            <StaggerItem><KPICard title={t.licenses} value={stats.licenses} icon={Key} description={stats.licensesActive !== "—" ? t.activeCount.replace("{count}", stats.licensesActive) : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t.platformUsers} value={stats.users} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title={t.revenueMtd} value={stats.revenue} icon={DollarSign} sparklineData={revenueSpark.length ? revenueSpark : undefined} /></StaggerItem>
            <StaggerItem><KPICard title={t.transactionsMtd} value={d.total_transactions != null ? formatNumber(d.total_transactions) : "—"} icon={Zap} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <MetricBadgesRow key="badges" metrics={[
          { label: t.paidFees, value: formatCurrency(d.paid_fees ?? 0), icon: CheckCircle2 },
          { label: t.invoicedFees, value: formatCurrency(d.invoiced_fees ?? 0), icon: Clock },
          { label: t.pendingFees, value: formatCurrency(d.pending_fees ?? 0), icon: Zap },
          { label: t.pipelineTotal, value: formatCurrency(feeTotal), icon: DollarSign },
        ]} />,
        <ChartsGrid key="charts">
          <BarChartCard
            title={t.schoolGrowth}
            description={t.schoolGrowthDesc}
            data={schoolsGrowth}
            xKey="month"
            dataKey="schools"
            name={t.schools}
            icon={Building2}
            delay={0.2}
            height={300}
          />
          <AreaChartCard
            title={t.revenueTrend}
            description={t.revenueTrendDesc}
            data={revenueTrend}
            xKey="month"
            series={[{ dataKey: "revenue", name: t.revenue, color: "hsl(var(--primary))" }]}
            delay={0.3}
            height={300}
          />
        </ChartsGrid>,
        <div className="grid gap-6 lg:grid-cols-7" key="health">
          <div className="lg:col-span-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <DollarSign className="h-4 w-4 text-primary" aria-hidden="true" /> {t.platformFeePipeline}
                </CardTitle>
                <CardDescription>
                  {t.commissionStatus.replace("{month}", d.month ? `${d.year}-${String(d.month).padStart(2, "0")}` : "…")}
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
                  {t.pipelineSummary.replace("{total}", formatCurrency(feeTotal)).replace("{count}", String(d.total_transactions ?? 0))}
                </p>
              </CardContent>
            </Card>
          </div>
          <div className="lg:col-span-3">
            <AlertCenterCard
              title={t.alertCenter}
              description={t.alertDesc}
              alerts={alerts}
              emptyMessage={t.alertEmpty}
            />
          </div>
        </div>,
        <ActivityTableCard
          key="activity"
          title={t.recentActivity}
          description={t.recentActivityDesc}
          columns={[
            { key: "action", label: t.action },
            { key: "table_name", label: t.resource },
            { key: "created_at", label: t.time },
            { key: "user_id", label: t.user },
          ]}
          data={activityRows}
        />,
      ]}
    />
  )
}
