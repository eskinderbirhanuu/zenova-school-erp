"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useContracts } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const statusOptions = ["active", "inactive", "suspended", "terminated"]

const COPY = {
  en: {
    title: "Employees", description: "Manage staff and contracts",
    employee: "Employee", department: "Department", position: "Position", status: "Status",
    searchPlaceholder: "Search by name or ID...", empty: "No employees found", allStatus: "All Status",
  },
  am: {
    title: "ሰራተኞች", description: "ሰራተኞችንና ውልዎችን ያስተዳድሩ",
    employee: "ሰራተኛ", department: "ክፍል", position: "የስራ መደብ", status: "ሁኔታ",
    searchPlaceholder: "በስም ወይም በመታወቂያ ፈልግ...", empty: "ሰራተኛ አልተገኘም", allStatus: "ሁሉም ሁኔታ",
  },
  om: {
    title: "Hojjettoota", description: "Hojjettoota fi waliigaltee bulchi",
    employee: "Hojjetaa", department: "Waajjira", position: "Gita", status: "Haala",
    searchPlaceholder: "Maqaa yookaan ID barbaadi...", empty: "Hojjetaan hin argamne", allStatus: "Haala Hunda",
  },
  ti: {
    title: "ሰራሕተኛታት", description: "ሰራሕተኛታትን ውዕላትን ኣካይድ",
    employee: "ሰራሕተኛ", department: "ክፍሊ", position: "ደረጃ ስራሕ", status: "ኩነታት",
    searchPlaceholder: "ብስም ወይ ብመለለዪ ድለስ...", empty: "ሰራሕተኛታት ኣይተረኽቡን", allStatus: "ኩሉ ኩነታት",
  },
}

export default function HrEmployeesPage() {
  const { data: employees, isLoading } = useContracts({ limit: 100 } as any)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const employeesList = employees || []

  const filtered = employeesList.filter((e: any) => {
    const name = `${e.employee_name || e.employee?.first_name || ""} ${e.employee?.last_name || ""}`.toLowerCase()
    const matchSearch = !search || name.includes(search.toLowerCase()) || e.employee_id?.includes(search)
    const matchStatus = !statusFilter || e.status === statusFilter
    return matchSearch && matchStatus
  })

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "name", header: t.employee, render: (e: any) => <span className="font-medium">{e.employee_name || `${e.employee?.first_name || ""} ${e.employee?.last_name || ""}` || e.id?.slice(0, 8)}</span> },
        { key: "dept", header: t.department, render: (e: any) => <span>{e.department || "\u2014"}</span> },
        { key: "position", header: t.position, render: (e: any) => <span>{e.position || e.job_title || "\u2014"}</span> },
        { key: "status", header: t.status, render: (e: any) => <StatusBadge status={e.status || "active"} /> },
      ]}
      data={filtered}
      keyExtractor={(e: any) => e.id}
      loading={isLoading}
      searchPlaceholder={t.searchPlaceholder}
      onSearch={setSearch}
      emptyTitle={t.empty}
      extraFilters={
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="">{t.allStatus}</option>
          {statusOptions.map((s: any) => <option key={s} value={s}>{s}</option>)}
        </select>
      }
    />
  )
}
