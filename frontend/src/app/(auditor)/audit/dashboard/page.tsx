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

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const mins = Math.floor((Date.now() - then) / 60000)
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  return `${hours} hour${hours > 1 ? "s" : ""} ago`
}

export default function AuditorDashboard() {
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
          <PageHeader title="Compliance Hub" description="Audit logs, security events, and compliance monitoring." />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title="Audit Logs" value={data?.totalLogs ?? 0} icon={ClipboardList} /></StaggerItem>
            <StaggerItem><KPICard title="Security Events" value={data?.securityEvents ?? 0} icon={Shield} iconColor="text-success" /></StaggerItem>
            <StaggerItem><KPICard title="Failed Actions" value={data?.failedEvents ?? 0} icon={AlertTriangle} /></StaggerItem>
            <StaggerItem><KPICard title="Users in Log" value={data?.uniqueUsers ?? 0} icon={Eye} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title="Audit Analytics" description="Activity distribution and trends" /></FadeInUp>,
        <ChartsGrid key="charts">
          <BarChartCard
            title="Activity by Type"
            description="Audit events grouped by category"
            data={data?.auditTypes ?? []}
            xKey="type"
            dataKey="count"
            name="Events"
            delay={0.3}
          />
          <FeedCard
            title="Recent Activity"
            description="Latest audit events"
            items={(data?.recent ?? []).map((a: any) => ({
              label: `${a.action}${a.table_name ? ` - ${a.table_name}` : ""}`,
              time: timeAgo(a.created_at),
              detail: a.user_id || undefined,
              badge: { text: a.action, variant: badgeForAction(a.action) },
            }))}
            icon={AlertTriangle}
            delay={0.4}
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <PlaceholderCard title="Compliance Status" description="Current compliance overview" icon={CheckCircle} />
          <QuickActionsWidget
            widgetId="audit-quick-actions"
            title="Quick Actions"
            description="Common audit tasks"
            icon={Eye}
            links={[
              { href: "/audit/logs", label: "View Logs", icon: Eye },
              { href: "/audit/reports", label: "Generate Report", icon: Download },
              { href: "/audit/security", label: "Security Check", icon: Shield },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
