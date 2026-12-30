"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAuditLogs } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Audit Logs", description: "View system audit trail",
    action: "Action", user: "User", resource: "Resource", details: "Details", timestamp: "Timestamp",
    searchPlaceholder: "Search logs...", emptyTitle: "No audit logs found",
  },
  am: {
    title: "የኦዲት መዝገቦች", description: "የስርዓቱን የኦዲት መዝገብ ይመልከቱ",
    action: "ተግባር", user: "ተጠቃሚ", resource: "ሀብት", details: "ዝርዝሮች", timestamp: "የጊዜ ማህተም",
    searchPlaceholder: "መዝገቦችን ፈልግ...", emptyTitle: "የኦዲት መዝገቦች አልተገኙም",
  },
  om: {
    title: "Galmeewwan Oditii", description: "Hordaa oditii sirnaa ilaali",
    action: "Gocha", user: "Fayyadamaa", resource: "Qabeenya", details: "Ibsa", timestamp: "Mallattoo Yeroo",
    searchPlaceholder: "Galmeewwan barbaadi...", emptyTitle: "Galmeewwan oditii hin argamne",
  },
  ti: {
    title: "መዝገባት ኦዲት", description: "ስርዓታዊ መዝገብ ኦዲት ርአዩ",
    action: "ተግባር", user: "ተጠቃሚ", resource: "ሃብቲ", details: "ዝርዝር", timestamp: "ማህተም ግዜ",
    searchPlaceholder: "መዝገባት ድለዩ...", emptyTitle: "መዝገባት ኦዲት ኣይተረኽቡን",
  },
}

const actionColors: Record<string, string> = {
  CREATE: "bg-green-100 text-green-700", UPDATE: "bg-blue-100 text-blue-700",
  DELETE: "bg-red-100 text-red-700", LOGIN: "bg-purple-100 text-purple-700",
}

export default function AuditorLogs() {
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

  const filtered = logs.filter((l: any) => !search || l.action?.toLowerCase().includes(search.toLowerCase()) || l.user?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "action", header: t.action, render: (l) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${actionColors[l.action] || "bg-gray-100 text-gray-700"}`}>{l.action}</span> },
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
