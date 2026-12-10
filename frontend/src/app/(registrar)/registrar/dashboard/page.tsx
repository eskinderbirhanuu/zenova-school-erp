"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { Button } from "@/components/ui/button"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import {
  useStudents, useParents, useClasses, useSections,
  useDashboardOverview, useDashboardTrends,
} from "@/hooks/queries"
import Link from "next/link"
import {
  Users, UserPlus, BarChart3, CheckCircle,
} from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import ChartsGrid from "@/components/dashboard/charts-grid"
import type { Student, Parent } from "@/types/api"

/**
 * Registrar dashboard — every displayed figure comes from a real API response.
 * Honesty rules (same as the finance/HR dashboards):
 *  - the enrollment chart renders /dashboard/trends monthly counts, never
 *    synthesized month-by-month numbers;
 *  - "Recent Activity" renders the real audit log (overview.recent_activity)
 *    with an honest empty state;
 *  - "Students by Grade" is grouped from the student records themselves;
 *  - the admissions funnel is NOT faked — no admissions-pipeline data exists
 *    in the backend, so the card is omitted rather than filled with invented
 *    stage counts;
 *  - KPI trends/sparklines are omitted unless backed by real series.
 */

const DATA_SCOPE = "Most recent 200 student and parent records"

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

function studentGrade(s: Student): string {
  return s.grade_name || "Ungraded"
}

export default function RegistrarDashboard() {
  const { data: studentsData, isLoading: loadingStudents } = useStudents({ limit: 200 })
  const { data: parentsData, isLoading: loadingParents } = useParents({ limit: 200 })
  const { data: classes, isLoading: loadingClasses } = useClasses()
  const { data: sections, isLoading: loadingSections } = useSections()
  const { data: overview, isLoading: overviewLoading } = useDashboardOverview()
  const { data: trends, isLoading: trendsLoading } = useDashboardTrends(12)

  const loading =
    loadingStudents || loadingParents || loadingClasses || loadingSections || overviewLoading || trendsLoading

  const students = (studentsData || []) as Student[]
  const parents = (parentsData || []) as Parent[]
  const classArr = Array.isArray(classes) ? classes : ((classes as any)?.items ?? [])
  const sectionArr = Array.isArray(sections) ? sections : ((sections as any)?.items ?? [])

  const studentsCount = students.length
  const parentsCount = parents.length
  const classCount = classArr.length
  const sectionCount = sectionArr.length
  const academicYear = overview?.academic_year?.name ?? "—"

  // Students by grade: grouped from the real student records.
  const gradeMap = new Map<string, number>()
  for (const s of students) {
    const g = studentGrade(s)
    gradeMap.set(g, (gradeMap.get(g) ?? 0) + 1)
  }
  const byGrade = [...gradeMap.entries()]
    .map(([grade, count]) => ({ grade, count }))
    .sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric: true }))

  // Real monthly enrollment from /dashboard/trends.
  const enrollmentTrend = trends?.enrollment_trend ?? []

  // Real audit-log entries from overview.recent_activity.
  const recentActivity = (overview?.recent_activity ?? []).map((a) => ({
    label: humanizeAction(a.action),
    detail: a.table_name ? `in ${a.table_name}` : undefined,
    time: formatActivityTime(a.created_at) || undefined,
    badge: { text: "Log", variant: "info" as const },
  }))

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <FadeInUp>
          <PageHeader
            title="Registrar Workflow"
            description={`Student records, enrollment, and academic structure. ${DATA_SCOPE}.`}
            actions={
              <Link href="/registrar/students/new">
                <Button size="sm"><UserPlus className="h-4 w-4 mr-2" /> Register Student</Button>
              </Link>
            }
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title="Students" value={studentsCount} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title="Parents" value={parentsCount} icon={UserPlus} /></StaggerItem>
            <StaggerItem><KPICard title="Academic Year" value={academicYear} icon={CheckCircle} /></StaggerItem>
            <StaggerItem><KPICard title="Classes / Sections" value={`${classCount} / ${sectionCount}`} icon={BarChart3} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="enrollment-section">
          <SectionHeader title="Enrollment Analytics" description="Real enrollment and activity data from the school database" />
        </FadeInUp>,
        <ChartsGrid key="enrollment">
          <AreaChartCard
            title="Enrollment Trend"
            description="New students enrolled per month (last 12 months)"
            data={enrollmentTrend}
            xKey="month"
            series={[{ dataKey: "students", name: "Students", color: "hsl(var(--primary))" }]}
            delay={0.3}
            emptyMessage="No enrollment data recorded yet"
          />
          <FeedCard
            title="Recent Activity"
            description="Latest recorded changes (audit log)"
            items={recentActivity}
            icon={CheckCircle}
            delay={0.4}
            emptyMessage="No activity recorded yet"
          />
        </ChartsGrid>,
        <FadeInUp delay={0.5} key="grades-section">
          <SectionHeader title="Records by Grade" description="Students grouped by their recorded grade" />
        </FadeInUp>,
        <ChartsGrid key="grades">
          <BarChartCard
            title="Students by Grade"
            description={
              byGrade.length === 0
                ? `No students recorded yet — register one from the Register Student button.`
                : `Current students grouped by grade (${DATA_SCOPE.toLowerCase()})`
            }
            data={byGrade}
            xKey="grade"
            dataKey="count"
            name="Students"
            delay={0.3}
            emptyMessage="No students recorded yet"
          />
        </ChartsGrid>,
      ]}
    />
  )
}
