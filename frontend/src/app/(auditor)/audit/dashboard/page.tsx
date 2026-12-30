"use client"

import { useMemo } from "react"
import { KPICard } from "@/components/ui/kpi-card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useAuditLogs } from "@/hooks/queries"
import { ClipboardList, Shield, Search, Eye, Download, AlertTriangle, CheckCircle } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import PlaceholderCard from "@/components/dashboard/placeholder-card"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import ChartsGrid from "@/components/dashboard/charts-grid"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Compliance Hub",
    description: "Audit logs, security events, and compliance monitoring.",
    auditLogs: "Audit Logs",
    securityEvents: "Security Events",
    failedActions: "Failed Actions",
    usersInLog: "Users in Log",
    analytics: "Audit Analytics",
    analyticsDesc: "Activity distribution and trends",
    activityByType: "Activity by Type",
    activityByTypeDesc: "Audit events grouped by category",
    events: "Events",
    recentActivity: "Recent Activity",
    recentActivityDesc: "Latest audit events",
    complianceStatus: "Compliance Status",
    complianceStatusDesc: "Current compliance overview",
    quickActions: "Quick Actions",
    quickActionsDesc: "Common audit tasks",
    viewLogs: "View Logs",
    generateReport: "Generate Report",
    securityCheck: "Security Check",
    justNow: "just now",
    minAgo: "{mins} min ago",
    hourAgo: "{hours} hour ago",
    hoursAgo: "{hours} hours ago",
  },
  am: {
    title: "የተገዥነት ማዕከል",
    description: "የኦዲት መዝገቦች፣ የደህንነት ክስተቶች እና የተገዥነት ክትትል።",
    auditLogs: "የኦዲት መዝገቦች",
    securityEvents: "የደህንነት ክስተቶች",
    failedActions: "ያልተሳኩ እርምጃዎች",
    usersInLog: "በመዝገቡ ውስጥ ያሉ ተጠቃሚዎች",
    analytics: "የኦዲት ትንተና",
    analyticsDesc: "የእንቅስቃሴ ስርጭት እና አዝማሚያዎች",
    activityByType: "በዓይነት የተከፋፈለ እንቅስቃሴ",
    activityByTypeDesc: "በምድብ የተሰበሰቡ የኦዲት ክስተቶች",
    events: "ክስተቶች",
    recentActivity: "የቅርብ እንቅስቃሴ",
    recentActivityDesc: "የቅርብ ጊዜ የኦዲት ክስተቶች",
    complianceStatus: "የተገዥነት ሁኔታ",
    complianceStatusDesc: "አሁን ያለው የተገዥነት አጠቃላይ እይታ",
    quickActions: "ፈጣን እርምጃዎች",
    quickActionsDesc: "የተለመዱ የኦዲት ተግባራት",
    viewLogs: "መዝገቦችን ይመልከቱ",
    generateReport: "ሪፖርት ፍጠር",
    securityCheck: "የደህንነት ምርመራ",
    justNow: "አሁን",
    minAgo: "ከ{mins} ደቂቃ በፊት",
    hourAgo: "ከ{hours} ሰዓት በፊት",
    hoursAgo: "ከ{hours} ሰዓት በፊት",
  },
  om: {
    title: "Giddu-gala Kabajaa",
    description: "Galmeewwan odiitii, taateewwan nageenyaa fi hordoffii kabajaa.",
    auditLogs: "Galmeewwan Odiitii",
    securityEvents: "Taateewwan Nageenyaa",
    failedActions: "Gochawwan Hin Milkoofne",
    usersInLog: "Fayyadamtoota Galmee Keessaa",
    analytics: "Xiinxala Odiitii",
    analyticsDesc: "Raabsa sochii fi sadarkaa",
    activityByType: "Sochii Gosaan",
    activityByTypeDesc: "Taateewwan odiitii ramaddiin walitti qabaman",
    events: "Taateewwan",
    recentActivity: "Sochii Dhiyoo",
    recentActivityDesc: "Taateewwan odiitii dhiyoo",
    complianceStatus: "Haala Kabajaa",
    complianceStatusDesc: "Ilaalcha waliigalaa kabajaa ammaa",
    quickActions: "Gochawwan Ariifataan",
    quickActionsDesc: "Hojiiwwan odiitii baramaa",
    viewLogs: "Galmeewwan Ilaali",
    generateReport: "Gabaasa Uumi",
    securityCheck: "Sakatta'a Nageenyaa",
    justNow: "amma",
    minAgo: "daqiiqaa {mins} dura",
    hourAgo: "sa'aatii {hours} dura",
    hoursAgo: "sa'aatii {hours} dura",
  },
  ti: {
    title: "ማእከል ተገዝኦት",
    description: "መዝገብታት ኦዲት፣ ኹነታት ጸጥታን ክትትል ተገዝኦትን።",
    auditLogs: "መዝገብታት ኦዲት",
    securityEvents: "ኹነታት ጸጥታ",
    failedActions: "ዘይተዓወቱ ተግባራት",
    usersInLog: "ተጠቀምቲ ኣብ መዝገብ",
    analytics: "ትንተና ኦዲት",
    analyticsDesc: "ስርጭት ንጥፈታትን ኣንድራታትን",
    activityByType: "ንጥፈታት ብዓይነት",
    activityByTypeDesc: "ናይ ኦዲት ኹነታት ብምድብ ዝተኣከቡ",
    events: "ኹነታት",
    recentActivity: "ቀረባ ንጥፈታት",
    recentActivityDesc: "ናይ ቀረባ እዋን ናይ ኦዲት ኹነታት",
    complianceStatus: "ኩነታት ተገዝኦት",
    complianceStatusDesc: "ህሉው ሓፈሻዊ ትርኢት ተገዝኦት",
    quickActions: "ቅልጡፍ ተግባራት",
    quickActionsDesc: "ዝልመዱ ናይ ኦዲት ዕማማት",
    viewLogs: "መዝገብታት ርአ",
    generateReport: "ሪፖርት ፍጠር",
    securityCheck: "ምርመራ ጸጥታ",
    justNow: "ሕጂ",
    minAgo: "ቅድሚ {mins} ደቓይቕ",
    hourAgo: "ቅድሚ {hours} ሰዓት",
    hoursAgo: "ቅድሚ {hours} ሰዓት",
  },
}

interface AuditEntry {
  action: string; table_name?: string; user_id?: string; details?: string; created_at: string
}

function badgeForAction(action: string): "success" | "warning" | "info" | "purple" {
  const a = action.toUpperCase()
  if (["CREATE", "LOGIN"].includes(a)) return "success"
  if (["UPDATE", "MODIFY", "CHANGE"].includes(a)) return "warning"
  if (["DELETE", "FAILED"].includes(a)) return "purple"
  return "info"
}

function timeAgo(iso: string, t: typeof COPY.en): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const mins = Math.floor((Date.now() - then) / 60000)
  if (mins < 1) return t.justNow
  if (mins < 60) return t.minAgo.replace("{mins}", String(mins))
  const hours = Math.floor(mins / 60)
  return (hours === 1 ? t.hourAgo : t.hoursAgo).replace("{hours}", String(hours))
}

export default function AuditorDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: rawLogs, isLoading } = useAuditLogs({ limit: 100 })

  const data = useMemo(() => {
    // useAuditLogs returns a plain array (paginated unwrap); accept both shapes defensively.
    const logs: AuditEntry[] = Array.isArray(rawLogs)
      ? rawLogs
      : ((rawLogs as any)?.logs ?? [])
    const actionCounts: Record<string, number> = {}
    logs.forEach((l: any) => {
      if (!l.action) return
      const key = l.action.charAt(0).toUpperCase() + l.action.slice(1).toLowerCase()
      actionCounts[key] = (actionCounts[key] || 0) + 1
    })
    return {
      totalLogs: logs.length,
      securityEvents: logs.filter((l: any) => l.action === "SECURITY").length,
      failedEvents: logs.filter((l: any) => l.action === "FAILED").length,
      uniqueUsers: new Set(logs.map((l: any) => l.user_id).filter(Boolean)).size,
      auditTypes: Object.entries(actionCounts).map(([type, count]) => ({ type, count })),
      recent: logs.slice(0, 5),
    }
  }, [rawLogs])

  if (isLoading) {
    return <DashboardShell isLoading widgets={[]} />
  }

  return (
    <DashboardShell
      header={
        <FadeInUp>
          <PageHeader title={t.title} description={t.description} />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title={t.auditLogs} value={data?.totalLogs ?? 0} icon={ClipboardList} /></StaggerItem>
            <StaggerItem><KPICard title={t.securityEvents} value={data?.securityEvents ?? 0} icon={Shield} iconColor="text-success" /></StaggerItem>
            <StaggerItem><KPICard title={t.failedActions} value={data?.failedEvents ?? 0} icon={AlertTriangle} /></StaggerItem>
            <StaggerItem><KPICard title={t.usersInLog} value={data?.uniqueUsers ?? 0} icon={Eye} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title={t.analytics} description={t.analyticsDesc} /></FadeInUp>,
        <ChartsGrid key="charts">
          <BarChartCard
            title={t.activityByType}
            description={t.activityByTypeDesc}
            data={data?.auditTypes ?? []}
            xKey="type"
            dataKey="count"
            name={t.events}
            delay={0.3}
          />
          <FeedCard
            title={t.recentActivity}
            description={t.recentActivityDesc}
            items={(data?.recent ?? []).map((a: any) => ({
              label: `${a.action}${a.table_name ? ` - ${a.table_name}` : ""}`,
              time: timeAgo(a.created_at, t),
              detail: a.user_id || undefined,
              badge: { text: a.action, variant: badgeForAction(a.action) },
            }))}
            icon={AlertTriangle}
            delay={0.4}
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <PlaceholderCard title={t.complianceStatus} description={t.complianceStatusDesc} icon={CheckCircle} />
          <QuickActionsWidget
            widgetId="audit-quick-actions"
            title={t.quickActions}
            description={t.quickActionsDesc}
            icon={Eye}
            links={[
              { href: "/audit/logs", label: t.viewLogs, icon: Eye },
              { href: "/audit/reports", label: t.generateReport, icon: Download },
              { href: "/audit/security", label: t.securityCheck, icon: Shield },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
