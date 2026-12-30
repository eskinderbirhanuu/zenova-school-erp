"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuditLogs } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Audit Logs", description: "Track all system activities and changes",
    action: "Action", user: "User", resource: "Resource", details: "Details", timestamp: "Timestamp",
    searchPlaceholder: "Search by action, user, or resource...",
    emptyTitle: "No audit logs found", export: "Export",
  },
  am: {
    title: "የኦዲት መዝገቦች", description: "ሁሉንም የስርዓት እንቅስቃሴዎችና ለውጦች ይከታተሉ",
    action: "ተግባር", user: "ተጠቃሚ", resource: "ሀብት", details: "ዝርዝሮች", timestamp: "የጊዜ ማህተም",
    searchPlaceholder: "በተግባር፣ በተጠቃሚ ወይም በሀብት ፈልግ...",
    emptyTitle: "የኦዲት መዝገቦች አልተገኙም", export: "ላክ",
  },
  om: {
    title: "Galmee Oditii", description: "Sochiiwwan fi jijjiirama sirnaa hunda hordofi",
    action: "Gocha", user: "Fayyadamaa", resource: "Qabeenya", details: "Bal'ina", timestamp: "Mallattoo Yeroo",
    searchPlaceholder: "Gocha, fayyadamaa yookaan qabeenyaan barbaadi...",
    emptyTitle: "Galleen oditii hin argamne", export: "Ergi",
  },
  ti: {
    title: "መዝገባት ኦዲት", description: "ኩሉ ንጥፈታትን ለውጥታትን ስርዓት ተኸታተል",
    action: "ተግባር", user: "ተጠቃሚ", resource: "ሃብቲ", details: "ዝርዝራት", timestamp: "ጊዜ ምልክት",
    searchPlaceholder: "ብተግባር፣ ብተጠቃሚ ወይ ብሃብቲ ድለ...",
    emptyTitle: "መዝገባት ኦዲት ኣይተረኽቡን", export: "ኣውጽእ",
  },
}

const actionColors: Record<string, string> = {
  CREATE: "bg-green-100 text-green-700 border border-green-200",
  UPDATE: "bg-blue-100 text-blue-700 border border-blue-200",
  DELETE: "bg-red-100 text-red-700 border border-red-200",
  LOGIN: "bg-purple-100 text-purple-700 border border-purple-200",
}

export default function AdminAudit() {
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: auditData, isLoading } = useAuditLogs({ limit: 100 })
  const logs: any[] = auditData || []

  const filtered = logs.filter((l: any) => !search || l.action?.toLowerCase().includes(search.toLowerCase()) || l.user?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "action", header: t.action, render: (l) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${actionColors[l.action] || "bg-gray-100 text-gray-700"}`}>{l.action}</span> },
        { key: "user", header: t.user, render: (l) => <span className="font-medium">{l.user}</span> },
        { key: "resource", header: t.resource, render: (l) => <span className="font-mono text-xs text-muted-foreground">{l.resource}</span> },
        { key: "details", header: t.details, render: (l) => <span className="text-muted-foreground max-w-[200px] truncate block">{l.details || "-"}</span> },
        { key: "timestamp", header: t.timestamp, render: (l) => <span className="text-muted-foreground whitespace-nowrap">{l.created_at ? new Date(l.created_at).toLocaleString() : "-"}</span> },
      ]}
      data={filtered} keyExtractor={(l) => l.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.emptyTitle}
      actions={<Button variant="outline" size="sm"><Download className="h-4 w-4 mr-2" /> {t.export}</Button>}
    />
  )
}
