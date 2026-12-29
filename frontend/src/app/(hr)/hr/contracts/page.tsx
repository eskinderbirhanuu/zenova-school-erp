"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useContracts } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Contracts", description: "Manage employee contracts",
    employee: "Employee", type: "Type", startDate: "Start Date", endDate: "End Date", status: "Status",
    searchPlaceholder: "Search employee...", empty: "No contracts found",
  },
  am: {
    title: "ውሎች", description: "የሰራተኛ ውሎችን ያስተዳድሩ",
    employee: "ሰራተኛ", type: "ዓይነት", startDate: "የመጀመሪያ ቀን", endDate: "የመጨረሻ ቀን", status: "ሁኔታ",
    searchPlaceholder: "ሰራተኛ ፈልግ...", empty: "ውሎች አልተገኙም",
  },
  om: {
    title: "Waliigalteewwan", description: "Waliigaltee hojjettootaa bulchi",
    employee: "Hojjetaa", type: "Gosa", startDate: "Guyyaa Jalqabaa", endDate: "Guyyaa Xumuraa", status: "Haala",
    searchPlaceholder: "Hojjetaa barbaadi...", empty: "Waliigalteen hin argamne",
  },
  ti: {
    title: "ውዕላት", description: "ውዕላት ሰራሕተኛታት ኣካይድ",
    employee: "ሰራሕተኛ", type: "ዓይነት", startDate: "መጀመርታ ዕለት", endDate: "መወዳእታ ዕለት", status: "ኩነታት",
    searchPlaceholder: "ሰራሕተኛ ድለስ...", empty: "ውዕላት ኣይተረኽቡን",
  },
}

export default function HrContractsPage() {
  const { data: contracts, isLoading } = useContracts({ limit: 100 } as any)
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const contractsList = contracts || []

  const filtered = contractsList.filter((c: any) => !search || c.employee_name?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "employee", header: t.employee, render: (c: any) => <span className="font-medium">{c.employee_name || c.employee?.first_name || "\u2014"}</span> },
        { key: "type", header: t.type, render: (c: any) => <span>{c.contract_type || c.type || "\u2014"}</span> },
        { key: "start", header: t.startDate, render: (c: any) => <span className="text-muted-foreground">{c.start_date || "\u2014"}</span> },
        { key: "end", header: t.endDate, render: (c: any) => <span className="text-muted-foreground">{c.end_date || "\u2014"}</span> },
        { key: "status", header: t.status, render: (c: any) => <StatusBadge status={c.status || "active"} /> },
      ]}
      data={filtered} keyExtractor={(c: any) => c.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.empty}
    />
  )
}
