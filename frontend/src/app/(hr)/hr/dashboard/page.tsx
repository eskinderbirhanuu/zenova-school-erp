"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useStaff, useContracts, useAttendance } from "@/hooks/queries"
import { Users, FileText, ClipboardCheck, DollarSign, BarChart3, UserPlus, Calendar, Award, Clock } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import ChartsGrid from "@/components/dashboard/charts-grid"
import type { Staff, Contract, Attendance } from "@/types/api"

const DATA_SCOPE = "Most recent 200 records per source"

function staffName(s: Staff): string {
  if (s.full_name) return s.full_name
  return [s.first_name, s.last_name].filter(Boolean).join(" ") || s.id
}

function staffDept(s: Staff): string {
  return s.department || s.role_name || s.role || "Unassigned"
}

function staffCreatedAt(s: Staff): string {
  return s.created_at ?? ""
}

function shortDay(iso?: string): string {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

function titleCase(s: string): string {
  const spaced = s.replace(/_/g, " ")
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export default function HrDashboard() {
  const { data: staff, isLoading: staffLoading } = useStaff({ limit: 200 } as any)
  const { data: contracts, isLoading: contractsLoading } = useContracts({ limit: 200 } as any)
  const today = new Date().toISOString().slice(0, 10)
  const { data: attendanceData, isLoading: attendanceLoading } = useAttendance({ date: today } as any)

  const loading = staffLoading || contractsLoading || attendanceLoading

  const staffList = (staff || []) as Staff[]
  const contractsList = (contracts || []) as Contract[]
  const attendanceRecords = (attendanceData || []) as Attendance[]

  const employees = staffList.length
  const activeContracts = contractsList.filter((c: Contract) => c.status === "active").length
  const attendance = attendanceRecords.length

  // ── Headcount by department: grouped from real staff records ──
  const headcountMap = new Map<string, number>()
  for (const s of staffList) {
    const d = staffDept(s)
    headcountMap.set(d, (headcountMap.get(d) ?? 0) + 1)
  }
  const headcount = [...headcountMap.entries()]
    .map(([dept, count]) => ({ dept, count }))
    .sort((a, b) => b.count - a.count)

  // ── Recent HR activity: newest staff additions + latest contracts ──
  const hrFeed = [
    ...staffList
      .filter((s: Staff) => staffCreatedAt(s))
      .map((s: Staff) => ({
        ts: staffCreatedAt(s),
        label: "New staff onboarded",
        detail: `${staffName(s)} — ${staffDept(s)}`,
        time: shortDay(staffCreatedAt(s)),
        badge: { text: "Success", variant: "success" as const },
      })),
    ...contractsList
      .map((c: Contract) => ({
        ts: c.start_date ?? "",
        label: c.end_date ? "Contract registered" : "Contract renewed",
        detail: `${titleCase(c.type)} contract — ${titleCase(c.status)}`,
        time: shortDay(c.start_date),
        badge: c.status === "active"
          ? { text: "Active", variant: "success" as const }
          : { text: titleCase(c.status), variant: "info" as const },
      })),
  ]
    .sort((a, b) => (Date.parse(b.ts) || 0) - (Date.parse(a.ts) || 0))
    .slice(0, 6)

  // ── Today's attendance by status: real records for the selected date ──
  const attendanceByStatus = (() => {
    const m = new Map<string, number>()
    for (const a of attendanceRecords) {
      const k = titleCase(a.status || "unknown")
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return [...m.entries()]
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count)
  })()

  return (
    <DashboardShell
      isLoading={loading}
      header={
        <FadeInUp>
          <PageHeader
            title="People Hub"
            description={`Workforce management, contracts, and attendance overview. ${DATA_SCOPE}.`}
          />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title="Employees" value={employees} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title="Active Contracts" value={activeContracts} icon={FileText} /></StaggerItem>
            <StaggerItem>
              <KPICard
                title="Today's Attendance"
                value={attendance}
                description={`${attendanceRecords.filter((a: Attendance) => a.status === "present").length} present of ${attendance} recorded`}
                icon={ClipboardCheck}
                iconColor="text-success"
              />
            </StaggerItem>
            <StaggerItem><KPICard title="Payroll Status" value={`${activeContracts} active`} icon={DollarSign} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title="Workforce Analytics" description="Headcount and attendance from real records" /></FadeInUp>,
        <ChartsGrid key="charts">
          <BarChartCard
            title="Headcount by Department"
            description={`Staff distribution across departments (${DATA_SCOPE.toLowerCase()})`}
            data={headcount}
            xKey="dept"
            dataKey="count"
            name="Staff"
            delay={0.3}
            icon={BarChart3}
          />
          <FeedCard
            title="Recent HR Activity"
            description="Latest hires and contract events"
            items={hrFeed}
            icon={Clock}
            emptyMessage="No staff or contract activity yet"
            delay={0.4}
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <BarChartCard
            title="Attendance Overview"
            description={attendanceByStatus.length === 0 ? `No attendance recorded for ${today}` : `Today's attendance by status (${today})`}
            data={attendanceByStatus}
            xKey="status"
            dataKey="count"
            name="Records"
            delay={0.3}
            icon={BarChart3}
          />
          <QuickActionsWidget
            widgetId="hr-quick-actions"
            title="Quick Actions"
            description="Common HR tasks"
            icon={Award}
            links={[
              { href: "/hr/employees", label: "Add Employee", icon: UserPlus },
              { href: "/hr/attendance", label: "Mark Attendance", icon: Calendar },
              { href: "/hr/payroll", label: "Process Payroll", icon: DollarSign },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
