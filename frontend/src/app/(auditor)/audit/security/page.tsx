"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useAuditLogs } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Security Events", description: "Monitor security-related events",
    event: "Event", source: "Source", user: "User", severity: "Severity", timestamp: "Timestamp",
    emptyTitle: "No security events",
  },
  am: {
    title: "የደህንነት ክስተቶች", description: "ከደህንነት ጋር የተያያዙ ክስተቶችን ይከታተሉ",
    event: "ክስተት", source: "ምንጭ", user: "ተጠቃሚ", severity: "ክብደት", timestamp: "የጊዜ ማህተም",
    emptyTitle: "የደህንነት ክስተቶች የሉም",
  },
  om: {
    title: "Ta'aanota Nageenyaa", description: "Ta'aanota nageenyaa hordofaa",
    event: "Ta'aa", source: "Madda", user: "Fayyadamaa", severity: "Cimina", timestamp: "Mallattoo Yeroo",
    emptyTitle: "Ta'aanota nageenyaa hin jiran",
  },
  ti: {
    title: "ክፍኣታት ድሕንነት", description: "ምስ ድሕንነት ዝተሓሓዙ ክፍኣታት ተኸታተሉ",
    event: "ክፍኣት", source: "ምንጪ", user: "ተጠቃሚ", severity: "ክብደት", timestamp: "ማህተም ግዜ",
    emptyTitle: "ክፍኣታት ድሕንነት የለዉን",
  },
}

export default function AuditorSecurity() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: raw, isLoading } = useAuditLogs({ limit: 200, type: "security" })

  const events = ((raw || []) as any[]).map((l: any) => ({
    id: l.id,
    event: l.action || l.event || l.description || "—",
    source: l.ip_address || l.source || "—",
    user: l.user || "—",
    severity: l.severity || "info",
    timestamp: l.created_at ? new Date(l.created_at).toLocaleString() : l.timestamp || "—",
  }))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "event", header: t.event, render: (e) => <span className="font-medium">{e.event}</span> },
        { key: "source", header: t.source, render: (e) => <span className="font-mono text-xs text-muted-foreground">{e.source}</span> },
        { key: "user", header: t.user, render: (e) => <span className="text-muted-foreground">{e.user}</span> },
        { key: "severity", header: t.severity, render: (e) => <StatusBadge status={e.severity === "high" ? "error" : e.severity === "medium" ? "warning" : "info"} /> },
        { key: "timestamp", header: t.timestamp, render: (e) => <span className="text-muted-foreground">{e.timestamp}</span> },
      ]}
      data={events} keyExtractor={(e) => e.id}
      loading={isLoading} emptyTitle={t.emptyTitle}
    />
  )
}
