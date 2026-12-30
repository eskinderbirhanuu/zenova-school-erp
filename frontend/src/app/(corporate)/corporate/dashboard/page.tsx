"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { useCorporateDashboard } from "@/hooks/queries"
import { Users, Building2, UserCheck } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import BarChartCard from "@/components/dashboard/bar-chart-card"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Corporate Dashboard", description: "ZENOVA Corporate employee overview",
    addEmployee: "Add Employee", newDepartment: "New Department",
    totalEmployees: "Total Employees", activeEmployees: "Active Employees", departments: "Departments",
    employeesByDept: "Employees by Department", deptDistribution: "Distribution across departments",
    employees: "Employees", noDeptData: "No department data yet",
  },
  am: {
    title: "የኮርፖሬት ዳሽቦርድ", description: "የZENOVA ኮርፖሬት ሰራተኞች አጠቃላይ እይታ",
    addEmployee: "ሰራተኛ አክል", newDepartment: "አዲስ የሥራ ክፍል",
    totalEmployees: "ጠቅላላ ሰራተኞች", activeEmployees: "ንቁ ሰራተኞች", departments: "የሥራ ክፍሎች",
    employeesByDept: "ሰራተኞች በሥራ ክፍል", deptDistribution: "በሥራ ክፍሎች ስርጭት",
    employees: "ሰራተኞች", noDeptData: "እስካሁን የሥራ ክፍል መረጃ የለም",
  },
  om: {
    title: "Daashboordii Koorpooraatii", description: "Ilaalcha waliigalaa hojjettoota Koorpooraatii ZENOVA",
    addEmployee: "Hojjetaa Dabali", newDepartment: "Damee Haaraa",
    totalEmployees: "Hojjettoota Waliigalaa", activeEmployees: "Hojjettoota Socho'aa", departments: "Dameewwan",
    employeesByDept: "Hojjettoota Dameettiin", deptDistribution: "Gara dameewwanitti raabsama",
    employees: "Hojjettoota", noDeptData: "Ammaaf daataan dameewwan hin jiru",
  },
  ti: {
    title: "ዳሽቦርድ ኮርፖሬት", description: "ሓፈሻዊ ትርኢት ሰራሕተኛታት ኮርፖሬት ZENOVA",
    addEmployee: "ሰራሕተኛ ወስኽ", newDepartment: "ሓድሽ ክፍሊ ስራሕ",
    totalEmployees: "ጠቕላላ ሰራሕተኛታት", activeEmployees: "ንጡፋት ሰራሕተኛታት", departments: "ክፍልታት ስራሕ",
    employeesByDept: "ሰራሕተኛታት ብክፍሊ ስራሕ", deptDistribution: "ስርጭት ብክፍልታት ስራሕ",
    employees: "ሰራሕተኛታት", noDeptData: "ክሳብ ሕጂ ናይ ክፍሊ ስራሕ ሓበሬታ የለን",
  },
}

export default function CorporateDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isLoading } = useCorporateDashboard()
  const chartData = (data as any)?.employees_by_department || []

  return (
    <DashboardShell
      isLoading={isLoading}
      header={
        <PageHeader
            title={t.title}
            description={t.description}
            actions={
              <>
                <Link href="/corporate/employees/new">
                  <Button variant="outline"><UserCheck className="h-4 w-4 mr-2" /> {t.addEmployee}</Button>
                </Link>
                <Link href="/corporate/departments/new">
                  <Button><Building2 className="h-4 w-4 mr-2" /> {t.newDepartment}</Button>
                </Link>
              </>
            }
          />
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-3">
            <StaggerItem><KPICard title={t.totalEmployees} value={String(data?.total_employees ?? "—")} icon={Users} /></StaggerItem>
            <StaggerItem><KPICard title={t.activeEmployees} value={String(data?.active_employees ?? "—")} icon={UserCheck} iconColor="text-success" /></StaggerItem>
            <StaggerItem><KPICard title={t.departments} value={String(data?.department_count ?? "—")} icon={Building2} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <BarChartCard
          key="chart"
          title={t.employeesByDept}
          description={t.deptDistribution}
          data={chartData}
          xKey="department"
          dataKey="count"
          name={t.employees}
          icon={Building2}
          height={288}
          emptyMessage={t.noDeptData}
        />,
      ]}
    />
  )
}
