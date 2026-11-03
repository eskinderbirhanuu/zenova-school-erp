"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { useCorporateDashboard, useCorporateEmployees } from "@/hooks/queries"
import { Users, UserCheck, Building2, Clock } from "lucide-react"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import { Card, CardContent, CardHeader } from "@/components/ui/card"

export default function CorporateReportsPage() {
  const { data: dash, isLoading } = useCorporateDashboard()
  const { data: employees } = useCorporateEmployees()

  const chartData = (dash as any)?.employees_by_department || []
  const list = employees || []

  const byType: Record<string, number> = {}
  for (const e of list as any[]) {
    const t = e.employment_type || "unknown"
    byType[t] = (byType[t] || 0) + 1
  }
  const typeData = Object.entries(byType).map(([type, count]) => ({ type, count }))

  const recent = [...(list as any[])]
    .sort((a, b) =>
      (b.employment_date || b.created_at || "").localeCompare(a.employment_date || a.created_at || ""))
    .slice(0, 8)

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <PageHeader
          title="Corporate Reports"
          description="Workforce composition and hiring overview"
        />
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-4">
            <StaggerItem><KPICard title="Total Employees" value={String((dash as any)?.total_employees ?? "—")} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title="Active" value={String((dash as any)?.active_employees ?? "—")} icon={UserCheck} accentColor="bg-emerald-500" /></StaggerItem>
            <StaggerItem><KPICard title="Departments" value={String((dash as any)?.department_count ?? "—")} icon={Building2} /></StaggerItem>
            <StaggerItem><KPICard title="Recent Hires (30d)" value={String((list as any[]).filter(e => {
              const d = e.employment_date || (e.created_at || "").slice(0, 10)
              if (!d) return false
              // react-hooks/purity: the window is wall-clock relative and there is
              // no external store to subscribe to, so the clock is read here on
              // purpose. It is a read-only derivation for a KPI label.
              // eslint-disable-next-line react-hooks/purity
              return (Date.now() - new Date(d).getTime()) < 30 * 86400_000
            }).length)} icon={Clock} accentColor="bg-sky-500" /></StaggerItem>
          </div>
        </StaggerContainer>,
        <div key="charts" className="grid gap-4 md:grid-cols-2">
          <BarChartCard
            title="Employees by Department"
            description="Headcount distribution"
            data={chartData}
            xKey="department"
            dataKey="count"
            name="Employees"
            icon={Building2}
            height={288}
            emptyMessage="No department data yet"
          />
          <BarChartCard
            title="Employment Types"
            description="Contract composition"
            data={typeData}
            xKey="type"
            dataKey="count"
            name="Employees"
            icon={Users}
            height={288}
            emptyMessage="No employee data yet"
          />
        </div>,
        <Card key="recent">
          <CardHeader className="font-medium">Recent Hires</CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No employees yet</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 font-medium">Employee ID</th>
                    <th className="pb-2 font-medium">Name</th>
                    <th className="pb-2 font-medium">Department</th>
                    <th className="pb-2 font-medium">Position</th>
                    <th className="pb-2 font-medium">Start Date</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map(e => (
                    <tr key={e.id} className="border-b last:border-0">
                      <td className="py-2 font-mono text-xs">{e.employee_id}</td>
                      <td className="py-2 font-medium">{e.full_name}</td>
                      <td className="py-2">{e.department_name || "—"}</td>
                      <td className="py-2">{e.position || "—"}</td>
                      <td className="py-2">{e.employment_date || (e.created_at || "").slice(0, 10) || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>,
      ]}
    />
  )
}
