"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { TokenBadge } from "@/components/ui/token-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { KPICard } from "@/components/ui/kpi-card"
import { ShieldCheck, Users, Activity } from "lucide-react"
import { useUsers, useSchoolList } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    admins: "Administrators", active: "Active", schoolsCovered: "Schools Covered",
    description: "School administrators across the platform",
    name: "Name", school: "School", role: "Role", lastLogin: "Last Login", status: "Status",
    searchPlaceholder: "Search admins...",
    emptyTitle: "No administrators found",
    emptyDescription: "School admins appear here once they are created.",
  },
  am: {
    admins: "አስተዳዳሪዎች", active: "ንቁ", schoolsCovered: "የተሸፈኑ ትምህርት ቤቶች",
    description: "በመድረኩ ሁሉ ያሉ የትምህርት ቤት አስተዳዳሪዎች",
    name: "ስም", school: "ትምህርት ቤት", role: "ሚና", lastLogin: "የመጨረሻ መግቢያ", status: "ሁኔታ",
    searchPlaceholder: "አስተዳዳሪዎችን ፈልግ...",
    emptyTitle: "አስተዳዳሪ አልተገኘም",
    emptyDescription: "የትምህርት ቤት አስተዳዳሪዎች ሲፈጠሩ እዚህ ይታያሉ።",
  },
  om: {
    admins: "Bulchitoota", active: "Hojii irra jira", schoolsCovered: "Manneen Barnootaa Hammatame",
    description: "Bulchitoota mana barumsaa waltajjii kanaa hunda",
    name: "Maqaa", school: "Mana Barumsaa", role: "Gahee", lastLogin: "Seensa Dhumaa", status: "Haala",
    searchPlaceholder: "Bulchitoota barbaadi...",
    emptyTitle: "Bulchitoonni hin argamne",
    emptyDescription: "Bulchitoonni mana barumsaa yeroo uumaman asitti mul'atu.",
  },
  ti: {
    admins: "ኣማሓድሮት", active: "ንጡፍ", schoolsCovered: "ዝተሸፈኑ ኣብያተ ትምህርቲ",
    description: "ኣማሓድሮት ኣብያተ ትምህርቲ ኣብ ምሉእ መድረኽ",
    name: "ስም", school: "ቤት ትምህርቲ", role: "ሚና", lastLogin: "መወዳእታ ምእታው", status: "ኩነታት",
    searchPlaceholder: "ኣማሓድሮት ድለዩ...",
    emptyTitle: "ኣማሓድሮት ኣይተረኽቡን",
    emptyDescription: "ኣማሓድሮት ቤት ትምህርቲ ምስ ተፈጥሩ ኣብዚ ይራኣዩ።",
  },
}

export default function SuperAdminAdmins() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data: admins = [], isLoading: loading } = useUsers({ role: "ADMIN", search: search || undefined, limit: 200 } as any)
  const { data: schoolsData } = useSchoolList({ limit: 200 } as any)
  const schools = ((schoolsData as any)?.schools ?? schoolsData ?? []) as any[]
  const schoolName = (id: string | null | undefined) =>
    (id && schools.find((s: any) => s.id === id)?.name) || "—"

  const list = admins as any[]
  const activeCount = list.filter((a) => a.is_active).length

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title={t.admins} value={list.length} icon={Users} />
        <KPICard title={t.active} value={activeCount} icon={Activity} />
        <KPICard title={t.schoolsCovered} value={new Set(list.map((a) => a.school_id).filter(Boolean)).size} icon={ShieldCheck} />
      </div>

      <GenericListPage
        title={t.admins}
        description={t.description}
        columns={[
          {
            key: "name",
            header: t.name,
            render: (a) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{a.full_name}</p>
                <p className="text-xs text-muted-foreground">{a.email}</p>
              </div>
            ),
          },
          {
            key: "school",
            header: t.school,
            render: (a) => <span className="text-sm">{schoolName(a.school_id)}</span>,
          },
          {
            key: "role",
            header: t.role,
            render: (a) => <TokenBadge variant="info">{a.role_name || "ADMIN"}</TokenBadge>,
          },
          {
            key: "lastLogin",
            header: t.lastLogin,
            render: (a) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(a.last_login_at)}</span>,
          },
          {
            key: "status",
            header: t.status,
            render: (a) => <StatusBadge status={a.is_active ? "active" : "inactive"} />,
          },
        ]}
        data={list}
        keyExtractor={(a) => a.id}
        loading={loading}
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
    </div>
  )
}
