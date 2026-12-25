"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { useCorporateDashboard, useCorporateEmployees } from "@/hooks/queries"
import type { CorporateEmployee } from "@/types/api"
import { Users, Building2, UserCheck, UserX, FileText, Download } from "lucide-react"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"

export default function CorporateReports() {
  const { data: dash, isLoading } = useCorporateDashboard()
  const { data: employees } = useCorporateEmployees({})

  const d = (dash || {}) as Record<string, any>
  const total = Number(d.total_employees ?? 0)
  const active = Number(d.active_employees ?? 0)
  const departments = Number(d.department_count ?? 0)
  const inactive = Math.max(0, total - active)

  const byDept = ((d.employees_by_department || []) as any[]).map((row) => ({
    department: row.department || row.name || "—",
    employees: Number(row.employees ?? row.count ?? 0),
  }))

  const handleExportCsv = () => {
    const rows = (employees || []) as CorporateEmployee[]
    const header = "employee_id,first_name,last_name,email,phone,card_uid"
    const lines = rows.map((e) => {
      const cells = [e.employee_id || e.id, e.first_name, e.last_name, e.email ?? "", e.phone ?? "", e.card_uid ?? ""]
      return cells.map((c) => {
        const s = String(c ?? "")
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }).join(",")
    })
    const blob = new Blob(["\ufeff" + header + "\n" + lines.join("\n")], { type: "text/csv;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = "corporate-employees-report.csv"
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Corporate Reports"
        description="Workforce and department analytics for your organization"
        actions={
          <button onClick={handleExportCsv} className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted">
            <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
          </button>
        }
      />

      <StaggerContainer>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StaggerItem><KPICard title="Total Employees" value={isLoading ? "…" : total} icon={Users} /></StaggerItem>
          <StaggerItem><KPICard title="Active" value={isLoading ? "…" : active} icon={UserCheck} /></StaggerItem>
          <StaggerItem><KPICard title="Inactive" value={isLoading ? "…" : inactive} icon={UserX} /></StaggerItem>
          <StaggerItem><KPICard title="Departments" value={isLoading ? "…" : departments} icon={Building2} /></StaggerItem>
        </div>
      </StaggerContainer>

      <FadeInUp>
        <BarChartCard
          title="Employees by Department"
          description="Headcount distribution across your organization"
          data={byDept}
          xKey="department"
          dataKey="employees"
          name="Employees"
          icon={Building2}
          emptyMessage="No department data yet"
        />
      </FadeInUp>
    </div>
  )
}
