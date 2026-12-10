"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { formatCurrency } from "@/lib/currency"
import { useDashboardOverview, useClasses, useSubjects, useDashboardTrends } from "@/hooks/queries"
import Link from "next/link"
import {
  Users, GraduationCap, DollarSign, ScrollText, Building2, Activity,
  UserPlus, FileText, Eye, Award,
} from "lucide-react"
import { StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { Button } from "@/components/ui/button"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import ChartsGrid from "@/components/dashboard/charts-grid"
import FeedCard from "@/components/dashboard/feed-card"

/**
 * Director dashboard — every displayed figure comes from a real API response.
 *
 * Honesty rules enforced here (UI audit §4.1 C1–C3):
 *  - the enrollment chart renders the /dashboard/trends monthly counts and
 *    shows its empty state when the school has no enrollment data yet —
 *    synthesized numbers are never used;
 *  - "Recent Activity" renders the real audit log (overview.recent_activity)
 *    with an honest empty state — aggregate totals are never dressed up as
 *    individual events;
 *  - "Revenue Collected" is overview.finance.revenue (the sum of recorded
 *    payments), not a trial-balance debit+credit sum, which would have
 *    counted expenses and liabilities as income.
 */

/** "student.create" / "STUDENT_CREATED" → "Student create" — kept verbatim otherwise. */
function humanizeAction(action?: string | null): string {
  if (!action) return "Change recorded"
  const text = action.replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** ISO timestamp → "just now" / "5 minutes ago" / "3 days ago" / locale date. */
function formatActivityTime(iso?: string | null): string {
  if (!iso) return ""
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ""
  const diffMinutes = Math.round((Date.now() - then) / 60_000)
  if (diffMinutes < 1) return "just now"
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
  if (diffMinutes < 60) return rtf.format(-diffMinutes, "minute")
  const diffHours = Math.round(diffMinutes / 60)
  if (diffHours < 24) return rtf.format(-diffHours, "hour")
  const diffDays = Math.round(diffHours / 24)
  if (diffDays < 30) return rtf.format(-diffDays, "day")
  return new Date(iso).toLocaleDateString()
}

export default function DirectorDashboard() {
  const { data: overview, isLoading: overviewLoading } = useDashboardOverview()
  const { data: classes, isLoading: classesLoading } = useClasses()
  const { data: subjects, isLoading: subjectsLoading } = useSubjects()
  const { data: trends, isLoading: trendsLoading } = useDashboardTrends(12)

  const loading = overviewLoading || classesLoading || subjectsLoading || trendsLoading

  const studentsCount = overview?.totals?.students ?? 0
  const teachersCount = overview?.totals?.teachers ?? 0
  const staffCount = overview?.totals?.staff ?? 0
  const classData = Array.isArray(classes) ? classes : (classes as any)?.items ?? []
  const subjectData = Array.isArray(subjects) ? subjects : (subjects as any)?.items ?? []
  const classCount = classData.length
  const subjectCount = subjectData.length
  // Real revenue: sum of recorded payments (overview.finance.revenue) —
  // not the trial-balance debit+credit sum (UI audit C3).
  const totalRevenue = formatCurrency(overview?.finance?.revenue ?? 0)

  const directorQuickLinks = [
    { href: "/director/staff/new", label: "Add Staff", icon: UserPlus },
    { href: "/director/teachers/new", label: "Add Teacher", icon: GraduationCap },
    { href: "/director/reports", label: "View Reports", icon: FileText },
  ]

  const resourceData = [
    { name: "Students", value: studentsCount },
    { name: "Teachers", value: teachersCount },
    { name: "Staff", value: staffCount },
    { name: "Classes", value: classCount },
    { name: "Subjects", value: subjectCount },
  ]

  // Real monthly enrollment from /dashboard/trends (UI audit C1).
  const enrollmentTrend = trends?.enrollment_trend ?? []

  // Real audit-log entries from overview.recent_activity (UI audit C2).
  const recentActivity = (overview?.recent_activity ?? []).map((a) => ({
    label: humanizeAction(a.action),
    detail: a.table_name ? `in ${a.table_name}` : undefined,
    time: formatActivityTime(a.created_at) || undefined,
  }))

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <PageHeader
          title="Dashboard"
          description="High-level overview of institutional performance and departmental health."
          actions={
            <Link href="/director/reports">
              <Button variant="outline" size="sm"><Eye className="h-4 w-4 mr-2" /> View Reports</Button>
            </Link>
          }
        />
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StaggerItem><KPICard title="Students" value={studentsCount} icon={GraduationCap} iconColor="text-info" /></StaggerItem>
            <StaggerItem><KPICard title="Teachers" value={teachersCount} icon={Users} iconColor="text-success" /></StaggerItem>
            <StaggerItem><KPICard title="Staff" value={staffCount} icon={Building2} iconColor="text-primary" /></StaggerItem>
            <StaggerItem>
              <KPICard
                title="Revenue Collected"
                value={totalRevenue}
                icon={DollarSign}
                iconColor="text-success"
                description="All recorded payments"
              />
            </StaggerItem>
            <StaggerItem><KPICard title="Classes" value={classCount} icon={Activity} iconColor="text-warning" /></StaggerItem>
            <StaggerItem><KPICard title="Subjects" value={subjectCount} icon={ScrollText} iconColor="text-info" /></StaggerItem>
          </div>
        </StaggerContainer>,
        <div key="mid" className="grid gap-6 lg:grid-cols-7">
          <div className="lg:col-span-4">
            <ChartsGrid>
              <BarChartCard
                title="Resource Overview"
                description="Key institutional metrics"
                data={resourceData}
                xKey="name"
                dataKey="value"
                name="Count"
                delay={0.3}
                height={250}
              />
              <AreaChartCard
                title="Enrollment Trend"
                description="New students enrolled per month (last 12 months)"
                data={enrollmentTrend}
                xKey="month"
                series={[{ dataKey: "students", name: "Students", color: "hsl(var(--primary))" }]}
                delay={0.35}
                height={250}
                emptyMessage="No enrollment data recorded yet"
              />
            </ChartsGrid>
          </div>
          <div className="lg:col-span-3">
            <FeedCard
              title="Recent Activity"
              description="Latest recorded changes (audit log)"
              items={recentActivity}
              emptyMessage="No activity recorded yet"
            />
          </div>
        </div>,
        <div key="bottom" className="grid gap-6 lg:grid-cols-7">
          <div className="lg:col-span-3">
            <QuickActionsWidget widgetId="director-actions" links={directorQuickLinks} title="Management Tasks" description="Frequently used management tasks" icon={Award} />
          </div>
        </div>,
      ]}
    />
  )
}
