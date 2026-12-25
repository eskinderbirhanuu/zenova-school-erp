"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarCheck,
  CircleAlert,
  CreditCard,
  MessageSquare,
  Users,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useParentDashboard } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"

function amount(value: string | number | undefined): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function ChildSelector({
  linkedChildren,
  selectedId,
  onSelect,
}: {
  linkedChildren: Array<{
    id: string
    full_name: string
    student_id: string
  }>
  selectedId: string
  onSelect: (id: string) => void
}) {
  if (linkedChildren.length < 2) return null

  return (
    <div className="flex gap-2 overflow-x-auto pb-2" aria-label="Select a child">
      {linkedChildren.map((child) => (
        <button
          key={child.id}
          type="button"
          aria-pressed={selectedId === child.id}
          onClick={() => onSelect(child.id)}
          className={`shrink-0 rounded-lg border px-4 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            selectedId === child.id
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border bg-card text-muted-foreground hover:bg-accent"
          }`}
        >
          <span className="block text-sm font-medium">{child.full_name}</span>
          <span className="block text-xs">{child.student_id}</span>
        </button>
      ))}
    </div>
  )
}

function DashboardLinkCard({
  href,
  label,
  value,
  detail,
  icon: Icon,
}: {
  href: string
  label: string
  value: string
  detail: string
  icon: LucideIcon
}) {
  return (
    <Link href={href} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className="h-full transition-colors group-hover:border-primary/40 group-hover:bg-accent/40">
        <CardContent className="flex h-full items-start justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-2 truncate text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
          </div>
          <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        </CardContent>
      </Card>
    </Link>
  )
}

export function ParentDashboardView() {
  const [selectedChildId, setSelectedChildId] = useState("")
  const { data, isLoading, isError, error, refetch } = useParentDashboard()
  const children = data?.children ?? []
  const selectedChild = children.find((child) => child.id === selectedChildId) || children[0]
  const attendanceRecorded = Boolean(selectedChild && selectedChild.attendance_total > 0)
  const attendancePercent = attendanceRecorded
    ? Math.round((selectedChild.attendance_present / selectedChild.attendance_total) * 100)
    : null
  const balance = selectedChild?.fees.reduce(
    (total, fee) => total + Math.max(amount(fee.amount) - amount(fee.paid), 0),
    0,
  ) ?? 0

  const widgets = isError
    ? [
        <Card key="error" role="alert" className="border-destructive/30">
          <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CircleAlert className="mt-0.5 h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium">Parent dashboard could not be loaded</p>
                <p className="text-sm text-muted-foreground">
                  {error instanceof Error ? error.message : "Check your connection and try again."}
                </p>
              </div>
            </div>
            <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
          </CardContent>
        </Card>,
      ]
    : !selectedChild
      ? [
          <Card key="empty">
            <CardContent className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <Users className="h-8 w-8 text-muted-foreground" />
              <h2 className="text-lg font-semibold">No children are linked to this account</h2>
              <p className="max-w-md text-sm text-muted-foreground">
                Ask your school administrator to verify your parent profile and student links.
              </p>
            </CardContent>
          </Card>,
        ]
      : [
          <ChildSelector
            key="children"
            linkedChildren={children}
            selectedId={selectedChild.id}
            onSelect={setSelectedChildId}
          />,
          <Card key="profile" className="overflow-hidden border-border/70">
            <CardContent className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Selected student</p>
                <h2 className="mt-2 truncate text-2xl font-semibold tracking-tight">{selectedChild.full_name}</h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="font-mono">{selectedChild.student_id}</span>
                  {selectedChild.class_name && <span>{selectedChild.class_name}</span>}
                  {selectedChild.relationship && <span>{selectedChild.relationship}</span>}
                </div>
              </div>
              <Link href="/parent/children" className="inline-flex items-center gap-2 text-sm font-medium text-primary">
                View student profile <ArrowUpRight className="h-4 w-4" />
              </Link>
            </CardContent>
          </Card>,
          <section key="overview" aria-labelledby="parent-overview-heading" className="space-y-3">
            <h2 id="parent-overview-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              At a glance
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <DashboardLinkCard
                href="/parent/attendance"
                label="Attendance"
                value={attendancePercent === null ? "—" : `${attendancePercent}%`}
                detail={attendanceRecorded
                  ? `${selectedChild.attendance_present} present of ${selectedChild.attendance_total} recorded days`
                  : "No attendance records yet"}
                icon={CalendarCheck}
              />
              <DashboardLinkCard
                href="/parent/results"
                label="Exam results"
                value={String(selectedChild.grades.length)}
                detail="Recorded results"
                icon={BookOpen}
              />
              <DashboardLinkCard
                href="/parent/wallet"
                label="Outstanding fees"
                value={selectedChild.fees.length ? formatCurrency(balance) : "—"}
                detail={selectedChild.fees.length ? `${selectedChild.fees.length} invoices on record` : "No invoices on record"}
                icon={CreditCard}
              />
              <DashboardLinkCard
                href="/parent/messages"
                label="Teacher communication"
                value="Open messages"
                detail="View your school conversations"
                icon={MessageSquare}
              />
            </div>
          </section>,
          <div key="records" className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Recent grades</CardTitle>
                  <CardDescription>Results recorded for {selectedChild.full_name}</CardDescription>
                </div>
                <Link href="/parent/results" className="text-sm font-medium text-primary">All results</Link>
              </CardHeader>
              <CardContent>
                {selectedChild.grades.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No exam results are available yet.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {selectedChild.grades.slice(0, 5).map((grade, index) => (
                      <li key={`${grade.exam}-${grade.subject}-${index}`} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{grade.subject}</p>
                          <p className="truncate text-xs text-muted-foreground">{grade.exam}</p>
                        </div>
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
                  <CardTitle className="text-base">Fees and invoices</CardTitle>
                  <CardDescription>Amounts and status from the school ledger</CardDescription>
                </div>
                <Link href="/parent/wallet" className="text-sm font-medium text-primary">Wallet and payment history</Link>
              </CardHeader>
              <CardContent>
                {selectedChild.fees.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No invoices are available for this student.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {selectedChild.fees.slice(0, 5).map((fee, index) => (
                      <li key={`${fee.label}-${index}`} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{fee.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {fee.due ? `Due ${new Date(fee.due).toLocaleDateString()}` : "No due date"}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                          fee.status.toLowerCase() === "paid"
                            ? "bg-success/10 text-success"
                            : fee.status.toLowerCase() === "overdue"
                              ? "bg-destructive/10 text-destructive"
                              : "bg-warning/10 text-warning"
                        }`}>
                          {fee.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>,
          <section key="school-links" aria-labelledby="school-links-heading" className="space-y-3">
            <h2 id="school-links-heading" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Stay connected
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Link href="/parent/notifications" className="flex items-center justify-between rounded-xl border border-border bg-card p-4 text-sm font-medium transition-colors hover:bg-accent">
                <span className="flex items-center gap-3"><Bell className="h-4 w-4 text-primary" /> School notifications</span>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </Link>
              <Link href="/parent/messages" className="flex items-center justify-between rounded-xl border border-border bg-card p-4 text-sm font-medium transition-colors hover:bg-accent">
                <span className="flex items-center gap-3"><MessageSquare className="h-4 w-4 text-primary" /> Messages with teachers</span>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </div>
          </section>,
        ]

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <PageHeader
          title={`Welcome${data?.parent.full_name ? `, ${data.parent.full_name}` : ""}`}
          description="A clear view of your linked students' school progress."
        />
      }
      widgets={widgets}
    />
  )
}
