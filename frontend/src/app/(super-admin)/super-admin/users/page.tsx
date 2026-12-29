"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { TokenBadge } from "@/components/ui/token-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { KPICard } from "@/components/ui/kpi-card"
import { Users, Activity, ShieldQuestion } from "lucide-react"
import { useUsers } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    totalUsers: "Total Users",
    active: "Active",
    rolesRepresented: "Roles Represented",
    users: "Users",
    usersDesc: "All system users across the platform",
    user: "User",
    role: "Role",
    lastLogin: "Last Login",
    status: "Status",
    searchPlaceholder: "Search by name or email...",
    emptyTitle: "No users found",
    emptyDescription: "Users appear here once schools register them.",
  },
  am: {
    totalUsers: "ጠቅላላ ተጠቃሚዎች",
    active: "ንቁ",
    rolesRepresented: "የተወከሉ ሚናዎች",
    users: "ተጠቃሚዎች",
    usersDesc: "በመድረኩ ውስጥ ያሉ ሁሉም የስርዓቱ ተጠቃሚዎች",
    user: "ተጠቃሚ",
    role: "ሚና",
    lastLogin: "የመጨረሻ መግቢያ",
    status: "ሁኔታ",
    searchPlaceholder: "በስም ወይም በኢሜይል ፈልግ...",
    emptyTitle: "ምንም ተጠቃሚ አልተገኘም",
    emptyDescription: "ትምህርት ቤቶች ካስመዘገቡዋቸው በኋላ ተጠቃሚዎች እዚህ ይታያሉ።",
  },
  om: {
    totalUsers: "Fayyadamtoota Waliigalaa",
    active: "Socho'aa",
    rolesRepresented: "Gahee Bakka Bu'an",
    users: "Fayyadamtoota",
    usersDesc: "Fayyadamtoota sirnaa marsariitii hunda",
    user: "Fayyadamaa",
    role: "Gahee",
    lastLogin: "Seensa Dhumaa",
    status: "Haala",
    searchPlaceholder: "Maqaa yookaan imeeliin barbaadi...",
    emptyTitle: "Fayyadamtoonni hin argamne",
    emptyDescription: "Manni barumsaa galmeessee booda fayyadamtoonni asitti mul'atu.",
  },
  ti: {
    totalUsers: "ጠቕላላ ተጠቀምቲ",
    active: "ንጡፋት",
    rolesRepresented: "ዝተወከሉ ግደታት",
    users: "ተጠቀምቲ",
    usersDesc: "ኣብ ብዘሎ መድረኽ ዘለዉ ኩሎም ተጠቀምቲ ስርዓን",
    user: "ተጠቃሚ",
    role: "ግደ",
    lastLogin: "ናይ መወዳእታ እቶት",
    status: "ኩነታት",
    searchPlaceholder: "ብስም ወይ ብኢመይል ድለ...",
    emptyTitle: "ተጠቀምቲ ኣይተረኽቡን",
    emptyDescription: "ኣብያተ ትምህርቲ ምስ መዝገቡዎም ተጠቀምቲ ኣብዚ ይርአዩ።",
  },
}

export default function SuperAdminUsers() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [search, setSearch] = useState("")
  const { data: users = [], isLoading: loading } = useUsers({ search: search || undefined, limit: 200 } as any)

  const list = users as any[]
  const activeCount = list.filter((u) => u.is_active).length

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title={t.totalUsers} value={list.length} icon={Users} />
        <KPICard title={t.active} value={activeCount} icon={Activity} />
        <KPICard title={t.rolesRepresented} value={new Set(list.map((u) => u.role_name).filter(Boolean)).size} icon={ShieldQuestion} />
      </div>

      <GenericListPage
        title={t.users}
        description={t.usersDesc}
        columns={[
          {
            key: "name",
            header: t.user,
            render: (u) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{u.full_name}</p>
                <p className="text-xs text-muted-foreground">{u.email || u.employee_id}</p>
              </div>
            ),
          },
          {
            key: "role",
            header: t.role,
            render: (u) => <TokenBadge variant="info">{u.role_name || "—"}</TokenBadge>,
          },
          {
            key: "lastLogin",
            header: t.lastLogin,
            render: (u) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(u.last_login_at)}</span>,
          },
          {
            key: "status",
            header: t.status,
            render: (u) => <StatusBadge status={u.is_active ? "active" : "inactive"} />,
          },
        ]}
        data={list}
        keyExtractor={(u) => u.id}
        loading={loading}
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
    </div>
  )
}
