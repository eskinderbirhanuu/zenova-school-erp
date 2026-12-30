"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { usePayroll } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Payroll", description: "Manage employee salaries and payments",
    employee: "Employee", position: "Position", salary: "Salary", deductions: "Deductions",
    net: "Net Pay", period: "Period", status: "Status",
    emptyTitle: "No payroll records",
  },
  am: {
    title: "የደመወዝ ክፍያ", description: "የሰራተኞችን ደመወዝ እና ክፍያ ያስተዳድሩ",
    employee: "ሰራተኛ", position: "የስራ መደብ", salary: "ደመወዝ", deductions: "ቅናሾች",
    net: "የተጣራ ደመወዝ", period: "ጊዜ", status: "ሁኔታ",
    emptyTitle: "የደመወዝ መዝገቦች የሉም",
  },
  om: {
    title: "Kaffaltii Mindaa", description: "Mindaa fi kaffaltii hojjettootaa bulchi",
    employee: "Hojjetaa", position: "Gita Hojii", salary: "Mindaa", deductions: "Hir'isoonni",
    net: "Mindaa Qulqulluu", period: "Yeroo", status: "Haala",
    emptyTitle: "Galmeewwan kaffaltii mindaa hin jiran",
  },
  ti: {
    title: "ደሞዝ", description: "ናይ ሰራሕተኛታት ደሞዝን ክፍሊታትን ኣመሓድር",
    employee: "ሰራሕተኛ", position: "ደረጃ ስራሕ", salary: "ደሞዝ", deductions: "ቅናሽታት",
    net: "ናይ ኢድ ደሞዝ", period: "ግዜ", status: "ኩነታት",
    emptyTitle: "ናይ ደሞዝ መዝገባት የለዉን",
  },
}

export default function PayrollPage() {
  const { data: records, isLoading } = usePayroll({ page_size: 200 })
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const mapped = (records || []).map((p: any) => ({
    id: p.id,
    employee: p.employee_name || p.staff_name || "—",
    position: p.position || p.job_title || "—",
    salary: p.salary ?? 0,
    deductions: p.deductions ?? 0,
    net: p.net_pay ?? p.net ?? 0,
    status: p.status || "pending",
    period: p.period || "—",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "employee", header: t.employee, render: (r) => <span className="font-medium">{r.employee}</span> },
        { key: "position", header: t.position, render: (r) => <span className="text-muted-foreground">{r.position}</span> },
        { key: "salary", header: t.salary, render: (r) => <span className="font-mono tabular-nums">{formatCurrency(r.salary)}</span> },
        { key: "deductions", header: t.deductions, render: (r) => <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">{r.deductions > 0 ? formatCurrency(r.deductions) : "—"}</span> },
        { key: "net", header: t.net, render: (r) => <span className="font-mono font-medium tabular-nums">{formatCurrency(r.net)}</span> },
        { key: "period", header: t.period, render: (r) => <span className="text-muted-foreground">{r.period}</span> },
        { key: "status", header: t.status, render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={mapped} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
