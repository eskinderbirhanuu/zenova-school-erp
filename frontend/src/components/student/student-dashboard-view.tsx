"use client"

import Link from "next/link"
import { ArrowUpRight, Award, CalendarDays, CircleAlert, ClipboardCheck, Wallet } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useStudentPortalDashboard } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"

function formatDueDate(value: string): string {
  if (!value) return "No due date"
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

function SummaryCard({
  href,
  title,
  value,
  detail,
  icon: Icon,
}: {
  href: string
  title: string
  value: string
  detail: string
  icon: LucideIcon
}) {
  return (
    <Link href={href} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full transition-colors hover:border-primary/40 hover:bg-accent/30">
        <CardContent className="flex items-start justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
            <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
          </div>
          <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        </CardContent>
      </Card>
    </Link>
  )
}

export function StudentDashboardView() {
  const { data, isLoading, isError, error, refetch } = useStudentPortalDashboard()
  const grades = data?.subject_grades ?? []
  const schedule = data?.today_schedule ?? []
  const assignments = data?.upcoming_assignments ?? []
  const hasAttendance = (data?.total_days ?? 0) > 0

  const widgets = isError
    ? [
        <Card key="error" role="alert" className="border-destructive/30">
          <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CircleAlert className="mt-0.5 h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium">Your dashboard could not be loaded</p>
                <p className="text-sm text-muted-foreground">
                  {error instanceof Error ? error.message : "Check your connection and try again."}
                </p>
              </div>
            </div>
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          </CardContent>
        </Card>,
      ]
    : [
        <Card key="profile" className="border-border/70">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar className="h-14 w-14 shrink-0">
                {data?.photo_url && <AvatarImage src={data.photo_url} alt={`${data.student_name || "Student"} profile`} />}
                <AvatarFallback>
                  {(data?.student_name || "S").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Student profile</p>
                <h2 className="mt-2 truncate text-2xl font-semibold tracking-tight">{data?.student_name || "Student"}</h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  {data?.student_id && <span className="font-mono">{data.student_id}</span>}
                  {data?.grade_name && <span>{data.grade_name}</span>}
                  {data?.section_name && <span>Section {data.section_name}</span>}
                  {data?.admission_date && <span>Enrolled {formatDueDate(data.admission_date)}</span>}
                </div>
              </div>
            </div>
            <Link href="/student/profile" className="inline-flex items-center gap-2 text-sm font-medium text-primary">
              View profile <ArrowUpRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>,
        <section key="overview" aria-labelledby="student-overview-heading" className="space-y-3">
          <h2 id="student-overview-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Academic overview
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              href="/student/attendance"
              title="Attendance"
              value={hasAttendance ? `${data?.attendance_pct ?? 0}%` : "—"}
              detail={hasAttendance
                ? `${data?.present_days ?? 0} present of ${data?.total_days} recorded days`
                : "No attendance records yet"}
              icon={ClipboardCheck}
            />
            <SummaryCard
              href="/student/results"
              title="Exam results"
              value={String(grades.length)}
              detail="Recorded subject results"
              icon={Award}
            />
            <SummaryCard
              href="/student/timetable"
              title="Today's timetable"
              value={String(schedule.length)}
              detail={schedule.length === 1 ? "Class period" : "Class periods"}
              icon={CalendarDays}
            />
            <SummaryCard
              href="/student/wallet"
              title="Wallet balance"
              value={data?.wallet_balance == null ? "—" : formatCurrency(data.wallet_balance)}
              detail={data?.wallet_balance == null ? "No wallet account on record" : "Current available balance"}
              icon={Wallet}
            />
          </div>
        </section>,
        <div key="academic-records" className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Recent exam results</CardTitle>
                <CardDescription>Latest recorded result for each subject</CardDescription>
              </div>
              <Link href="/student/results" className="text-sm font-medium text-primary">All results</Link>
            </CardHeader>
            <CardContent>
              {grades.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No exam results are available yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {grades.slice(0, 6).map((grade, index) => (
                    <li key={`${grade.subject}-${index}`} className="flex items-center justify-between gap-3 py-3">
                      <p className="truncate text-sm font-medium">{grade.subject}</p>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-sm font-semibold tabular-nums">
                          {grade.score} / {grade.max_score}
                        </p>
                        {grade.grade && <p className="text-xs text-muted-foreground">Grade {grade.grade}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Upcoming assignments</CardTitle>
                <CardDescription>Work assigned to your class or section</CardDescription>
              </div>
              <Link href="/student/assignments" className="text-sm font-medium text-primary">All assignments</Link>
            </CardHeader>
            <CardContent>
              {assignments.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No upcoming assignments are available.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {assignments.slice(0, 5).map((assignment, index) => (
                    <li key={`${assignment.title}-${index}`} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{assignment.title}</p>
                        <p className="text-xs text-muted-foreground">{assignment.subject || "General"}</p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatDueDate(assignment.due_date)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>,
        <Card key="schedule">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">Today&apos;s timetable</CardTitle>
              <CardDescription>Class periods from your assigned section timetable</CardDescription>
            </div>
            <Link href="/student/timetable" className="text-sm font-medium text-primary">Full timetable</Link>
          </CardHeader>
          <CardContent>
            {schedule.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No timetable entries are available for today.</p>
            ) : (
              <ul className="divide-y divide-border">
                {schedule.map((entry, index) => (
                  <li key={`${entry.time}-${entry.subject}-${index}`} className="flex items-center justify-between gap-4 py-3">
                    <span className="w-16 shrink-0 font-mono text-sm font-medium tabular-nums">{entry.time || "—"}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.subject || "Class"}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{entry.room || "Room not assigned"}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>,
      ]

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <PageHeader
          title={`Welcome${data?.student_name ? `, ${data.student_name}` : ""}`}
          description="Your school progress and upcoming work, in one place."
        />
      }
      widgets={widgets}
    />
  )
}
