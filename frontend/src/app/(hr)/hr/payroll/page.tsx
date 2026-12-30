"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useContracts } from "@/hooks/queries"
import { DollarSign } from "lucide-react"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Payroll",
    activeEmployees: "Active Employees",
    monthlyPayroll: "Monthly Payroll",
    averageSalary: "Average Salary",
    totalContracts: "Total Contracts",
    summary: "Payroll Summary",
    employee: "Employee", position: "Position", salary: "Salary", status: "Status",
    loading: "Loading...",
    active: "Active",
    noRecords: "No records found",
  },
  am: {
    title: "የደመወዝ ክፍያ",
    activeEmployees: "ንቁ ሰራተኞች",
    monthlyPayroll: "ወርሃዊ የደመወዝ ክፍያ",
    averageSalary: "አማካይ ደመወዝ",
    totalContracts: "ጠቅላላ ውሎች",
    summary: "የደመወዝ ክፍያ ማጠቃለያ",
    employee: "ሰራተኛ", position: "የስራ ደረጃ", salary: "ደመወዝ", status: "ሁኔታ",
    loading: "በመጫን ላይ...",
    active: "ንቁ",
    noRecords: "መዝገብ አልተገኘም",
  },
  om: {
    title: "Kaffaltii Mindaa",
    activeEmployees: "Hojjettoota Socho'aa",
    monthlyPayroll: "Kaffaltii Mindaa Ji'aa",
    averageSalary: "Mindaa Giddu-galeessaa",
    totalContracts: "Waliigala Waliigaltee",
    summary: "Cuunfaa Kaffaltii Mindaa",
    employee: "Hojjetaa", position: "Gahee", salary: "Mindaa", status: "Haala",
    loading: "Fe'aa jira...",
    active: "Socho'aa",
    noRecords: "Galmeen hin argamne",
  },
  ti: {
    title: "ክፍሊት ደሞዝ",
    activeEmployees: "ንጡፋት ሰራሕተኛታት",
    monthlyPayroll: "ወርሃዊ ክፍሊት ደሞዝ",
    averageSalary: "ማእኸላይ ደሞዝ",
    totalContracts: "ጠቕላላ ውልታት",
    summary: "ጥማር ክፍሊት ደሞዝ",
    employee: "ሰራሕተኛ", position: "ደረጃ", salary: "ደሞዝ", status: "ኩነታት",
    loading: "ይጽዕን ኣሎ...",
    active: "ንጡፍ",
    noRecords: "መዝገብ ኣይተረኽበን",
  },
}

export default function HrPayrollPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: contracts, isLoading } = useContracts({ limit: 100 } as any)

  const contractsList = contracts || []

  const activeContracts = contractsList.filter((c: any) => c.status === "active")
  const totalSalary = activeContracts.reduce((s: number, c: any) => s + Number(c.salary || c.monthly_salary || 0), 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.title}</h1>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">{t.activeEmployees}</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{isLoading ? "\u2014" : activeContracts.length}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">{t.monthlyPayroll}</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{isLoading ? "\u2014" : formatCurrency(totalSalary)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">{t.averageSalary}</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {isLoading || activeContracts.length === 0 ? "\u2014" : formatCurrency(totalSalary / activeContracts.length)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">{t.totalContracts}</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{isLoading ? "\u2014" : contractsList.length}</div></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>{t.summary}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.employee}</th><th className="p-4 font-medium">{t.position}</th><th className="p-4 font-medium">{t.salary}</th><th className="p-4 font-medium">{t.status}</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">{t.loading}</td></tr>}
              {!isLoading && activeContracts.map((c: any) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4 font-medium">{c.employee_name || c.employee_id || "\u2014"}</td>
                  <td className="p-4">{c.position || c.job_title || "\u2014"}</td>
                  <td className="p-4 font-mono">{formatCurrency(Number(c.salary || c.monthly_salary || 0))}</td>
                  <td className="p-4">
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">{t.active}</span>
                  </td>
                </tr>
              ))}
              {!isLoading && activeContracts.length === 0 && <tr><td colSpan={4} className="p-8 text-center text-muted-foreground"><DollarSign className="mx-auto h-8 w-8 mb-2 opacity-50" /><p>{t.noRecords}</p></td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
