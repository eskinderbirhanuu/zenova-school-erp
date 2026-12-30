"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAuditLogs } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Audit Logs",
    description: "Corporate account activity trail — employee, department, and card actions",
    action: "Action", user: "User", resource: "Resource", details: "Details", timestamp: "Timestamp",
    searchPlaceholder: "Search corporate logs...", emptyTitle: "No audit activity yet",
  },
  am: {
    title: "የኦዲት መዝገቦች",
    description: "የድርጅት መለያ እንቅስቃሴ ፈለግ — የሰራተኛ፣ የክፍል እና የካርድ ተግባራት",
    action: "ተግባር", user: "ተጠቃሚ", resource: "ሀብት", details: "ዝርዝር", timestamp: "የጊዜ ማህተም",
    searchPlaceholder: "የድርጅት መዝገቦችን ፈልግ...", emptyTitle: "እስካሁን የኦዲት እንቅስቃሴ የለም",
  },
  om: {
    title: "Galmeewwan Oditii",
    description: "Faana sochii herrega daldalaa — ta'aanota hojjetaa, muummee fi kaardii",
    action: "Gocha", user: "Fayyadamaa", resource: "Qabeenya", details: "Bal'ina", timestamp: "Mallattoo Yeroo",
    searchPlaceholder: "Galmeewwan daldalaa barbaadi...", emptyTitle: "Ammaaf sochiin oditii hin jiru",
  },
  ti: {
    title: "መዝገባት ኦዲት",
    description: "ናይ ድርጅት ሕሳብ ንጥፈት ሰንጠረዥ — ተግባራት ሰራሕተኛ፣ ክፍልን ካርድን",
    action: "ተግባር", user: "ተጠቃሚ", resource: "ሀብቲ", details: "ዝርዝር", timestamp: "ናይ ግዜ ማህተም",
    searchPlaceholder: "መዝገባት ድርጅት ድለ...", emptyTitle: "ክሳብ ሕጂ ንጥፈት ኦዲት የለን",
  },
}

const actionColors: Record<string, string> = {
  CREATE: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400",
  UPDATE: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400",
  DELETE: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
  LOGIN: "bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400",
}

export default function CorporateAudit() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data: raw, isLoading } = useAuditLogs({ limit: 200 })

  const rawData = (raw as any) || {}
  const logs = ((rawData.logs || raw || []) as any[]).map((l: any) => ({
    id: l.id,
    action: l.action || "—",
    user: l.user || "—",
    resource: l.resource || "—",
    details: l.details || l.description || "—",
    ip_address: l.ip_address || l.ip || "—",
    created_at: l.created_at || l.timestamp || null,
  }))

  const filtered = logs.filter((l: any) =>
    !search ||
    l.action?.toLowerCase().includes(search.toLowerCase()) ||
    l.user?.toLowerCase().includes(search.toLowerCase()) ||
    l.resource?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "action", header: t.action, render: (l) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${actionColors[l.action] || "bg-muted text-muted-foreground"}`}>{l.action}</span> },
        { key: "user", header: t.user, render: (l) => <span className="font-medium">{l.user}</span> },
        { key: "resource", header: t.resource, render: (l) => <span className="font-mono text-xs text-muted-foreground">{l.resource}</span> },
        { key: "details", header: t.details, render: (l) => <span className="text-muted-foreground max-w-[250px] truncate block">{l.details || "-"}</span> },
        { key: "timestamp", header: t.timestamp, render: (l) => <span className="text-muted-foreground whitespace-nowrap">{l.created_at ? new Date(l.created_at).toLocaleString() : "-"}</span> },
      ]}
      data={filtered} keyExtractor={(l) => l.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.emptyTitle}
    />
  )
}
