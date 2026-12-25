"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { usePayroll } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"

export default function PayrollPage() {
  const { data: records, isLoading } = usePayroll({ page_size: 200 })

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
      title="Payroll" description="Manage employee salaries and payments"
      columns={[
        { key: "employee", header: "Employee", render: (r) => <span className="font-medium">{r.employee}</span> },
        { key: "position", header: "Position", render: (r) => <span className="text-muted-foreground">{r.position}</span> },
        { key: "salary", header: "Salary", render: (r) => <span className="font-mono tabular-nums">{formatCurrency(r.salary)}</span> },
        { key: "deductions", header: "Deductions", render: (r) => <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">{r.deductions > 0 ? formatCurrency(r.deductions) : "—"}</span> },
        { key: "net", header: "Net Pay", render: (r) => <span className="font-mono font-medium tabular-nums">{formatCurrency(r.net)}</span> },
        { key: "period", header: "Period", render: (r) => <span className="text-muted-foreground">{r.period}</span> },
        { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
      ]}
      data={mapped} keyExtractor={(r) => r.id}
      loading={isLoading} emptyTitle="No payroll records"
    />
  )
}
