"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { useCorporateDashboard, useCorporateEmployees } from "@/hooks/queries"
import type { CorporateEmployee } from "@/types/api"
import { Users, Building2, UserCheck, UserX, FileText, Download } from "lucide-react"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Corporate Reports", description: "Workforce and department analytics for your organization",
    export: "Export CSV", totalEmployees: "Total Employees", active: "Active", inactive: "Inactive",
    departments: "Departments", employeesByDept: "Employees by Department",
    headcount: "Headcount distribution across your organization",
    employees: "Employees", noDeptData: "No department data yet",
  },
  am: {
    title: "የኮርፖሬት ሪፖርቶች", description: "ለድርጅትዎ የሰራተኞችና የሥራ ክፍል ትንተና",
    export: "CSV አስወጣ", totalEmployees: "ጠቅላላ ሰራተኞች", active: "ንቁ", inactive: "ያልነቁ",
    departments: "የሥራ ክፍሎች", employeesByDept: "ሰራተኞች በሥራ ክፍል",
    headcount: "በድርጅትዎ ውስጥ የሰራተኞች ብዛት ስርጭት",
    employees: "ሰራተኞች", noDeptData: "እስካሁን የሥራ ክፍል መረጃ የለም",
  },
  om: {
    title: "Gabaasawwan Koorpooraatii", description: "Xiinxala hojjettootaa fi dameewwanii dhaabbata keessaniif",
    export: "CSV Baasi", totalEmployees: "Hojjettoota Waliigalaa", active: "Socho'aa", inactive: "Hin socho'ine",
    departments: "Dameewwan", employeesByDept: "Hojjettoota Dameettiin",
    headcount: "Raabsa lakkoofsa hojjettootaa dhaabbata keessan keessatti",
    employees: "Hojjettoota", noDeptData: "Ammaaf daataan dameewwan hin jiru",
  },
  ti: {
    title: "ጸብጻባት ኮርፖሬት", description: "ትንተና ሰራሕተኛታትን ክፍልታትን ንትካልካ",
    export: "CSV ኣውጽእ", totalEmployees: "ጠቅላላ ሰራሕተኛታት", active: "ንጡፍ", inactive: "ዘይንጡፍ",
    departments: "ክፍልታት", employeesByDept: "ሰራሕተኛታት ብክፍልታት",
    headcount: "ምስርጻፍ ቝጽሪ ሰራሕተኛታት ኣብ ትካልካ",
    employees: "ሰራሕተኛታት", noDeptData: "ክሳብ ሕጂ ናይ ክፍልታት ዳታ የለን",
  },
}

export default function CorporateReports() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
        title={t.title}
        description={t.description}
        actions={
          <button onClick={handleExportCsv} className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium hover:bg-muted">
            <Download className="h-4 w-4" aria-hidden="true" /> {t.export}
          </button>
        }
      />

      <StaggerContainer>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StaggerItem><KPICard title={t.totalEmployees} value={isLoading ? "…" : total} icon={Users} /></StaggerItem>
          <StaggerItem><KPICard title={t.active} value={isLoading ? "…" : active} icon={UserCheck} /></StaggerItem>
          <StaggerItem><KPICard title={t.inactive} value={isLoading ? "…" : inactive} icon={UserX} /></StaggerItem>
          <StaggerItem><KPICard title={t.departments} value={isLoading ? "…" : departments} icon={Building2} /></StaggerItem>
        </div>
      </StaggerContainer>

      <FadeInUp>
        <BarChartCard
          title={t.employeesByDept}
          description={t.headcount}
          data={byDept}
          xKey="department"
          dataKey="employees"
          name={t.employees}
          icon={Building2}
          emptyMessage={t.noDeptData}
        />
      </FadeInUp>
    </div>
  )
}
