"use client"

import { useState } from "react"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { TokenBadge, actionBadgeVariant } from "@/components/ui/token-badge"
import { KPICard } from "@/components/ui/kpi-card"
import { ClipboardList, AlertTriangle, Clock } from "lucide-react"
import { useAuditLogs } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    eventsLatest: "Events (latest 200)", today: "Today", lastEvent: "Last Event",
    title: "Audit Logs", description: "Global audit trail across all schools",
    action: "Action", user: "User", resource: "Resource", details: "Details", when: "When",
    searchPlaceholder: "Search actions, users, resources...",
    emptyTitle: "No audit logs found",
    emptyDescription: "Platform activity will appear here as it happens.",
  },
  am: {
    eventsLatest: "ክስተቶች (የመጨረሻዎቹ 200)", today: "ዛሬ", lastEvent: "የመጨረሻ ክስተት",
    title: "የኦዲት መዝገቦች", description: "በሁሉም ትምህርት ቤቶች ላይ ያለ ዓለም አቀፍ የኦዲት አሻራ",
    action: "ድርጊት", user: "ተጠቃሚ", resource: "ሀብት", details: "ዝርዝሮች", when: "መቼ",
    searchPlaceholder: "ድርጊቶችን፣ ተጠቃሚዎችን፣ ሀብቶችን ፈልግ...",
    emptyTitle: "የኦዲት መዝገብ አልተገኘም",
    emptyDescription: "የመድረኩ እንቅስቃሴ በሚሆንበት ጊዜ እዚህ ይታያል።",
  },
  om: {
    eventsLatest: "Taateewwan (dhumarratti 200)", today: "Har'a", lastEvent: "Taatee Dhumaa",
    title: "Galmeewwan Oditii", description: "Hordaa oditii manneen barnootaa hunda keessa jiru",
    action: "Gocha", user: "Fayyadamaa", resource: "Qabeenya", details: "Bal'ina", when: "Yoom",
    searchPlaceholder: "Gochoolee, fayyadamtoota, qabeenya barbaadi...",
    emptyTitle: "Galmeen oditii hin argamne",
    emptyDescription: "Sochii waltajjii yeroo mudatu asitti mul'ata.",
  },
  ti: {
    eventsLatest: "ፍጻመታት (ናይ መወዳእታ 200)", today: "ሎሚ", lastEvent: "መወዳእታ ፍጻመ",
    title: "መዛግብቲ ኦዲት", description: "ኣሻራ ኦዲት ኣብ ኩሎም ኣብያተ ትምህርቲ",
    action: "ተግባር", user: "ተጠቃሚ", resource: "ሃብቲ", details: "ዝርዝር", when: "መዓስ",
    searchPlaceholder: "ተግባራት፣ ተጠቀምቲ፣ ሃብቲ ድለዩ...",
    emptyTitle: "መዝገብ ኦዲት ኣይተረኽበን",
    emptyDescription: "ንጥፈት መድረኽ ኣብ ዝፍጸምሉ ግዜ ኣብዚ ይራኣይ።",
  },
}

export default function SuperAdminAudit() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data, isLoading } = useAuditLogs({ search: search || undefined, limit: 200 })

  // useAuditLogs unwraps the paginated envelope — data may be the raw array or {logs}.
  const logs = (Array.isArray(data) ? data : (data as any)?.logs || []) as any[]
  const todayCount = logs.filter((l) => {
    if (!l.created_at) return false
    return new Date(l.created_at).toDateString() === new Date().toDateString()
  }).length
  const lastEvent = logs[0]?.created_at

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title={t.eventsLatest} value={logs.length} icon={ClipboardList} />
        <KPICard title={t.today} value={todayCount} icon={Clock} />
        <KPICard
          title={t.lastEvent}
          value={timeAgo(lastEvent)}
          icon={AlertTriangle}
          iconColor={lastEvent ? "text-emerald-600" : "text-muted-foreground"}
        />
      </div>

      <GenericListPage
        title={t.title}
        description={t.description}
        columns={[
          {
            key: "action",
            header: t.action,
            render: (l: any) => <TokenBadge variant={actionBadgeVariant(l.action)} mono>{l.action}</TokenBadge>,
          },
          {
            key: "user",
            header: t.user,
            render: (l: any) => <span className="font-medium">{l.user}</span>,
          },
          {
            key: "resource",
            header: t.resource,
            render: (l: any) => <TokenBadge variant="neutral" mono>{l.resource || "—"}</TokenBadge>,
          },
          {
            key: "details",
            header: t.details,
            render: (l: any) => <span className="text-muted-foreground max-w-[220px] truncate block">{l.details || "-"}</span>,
          },
          {
            key: "timestamp",
            header: t.when,
            render: (l: any) => (
              <span className="text-muted-foreground whitespace-nowrap" title={l.created_at ? new Date(l.created_at).toLocaleString() : undefined}>
                {timeAgo(l.created_at)}
              </span>
            ),
          },
        ]}
        data={logs}
        keyExtractor={(l: any) => l.id}
        loading={isLoading}
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
    </div>
  )
}
