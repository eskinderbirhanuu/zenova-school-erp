"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { TokenBadge } from "@/components/ui/token-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { KPICard } from "@/components/ui/kpi-card"
import { Users, Activity, ShieldQuestion } from "lucide-react"
import { useUsers } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"

export default function SuperAdminUsers() {
  const [search, setSearch] = useState("")
  const { data: users = [], isLoading: loading } = useUsers({ search: search || undefined, limit: 200 } as any)

  const list = users as any[]
  const activeCount = list.filter((u) => u.is_active).length

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title="Total Users" value={list.length} icon={Users} />
        <KPICard title="Active" value={activeCount} icon={Activity} />
        <KPICard title="Roles Represented" value={new Set(list.map((u) => u.role_name).filter(Boolean)).size} icon={ShieldQuestion} />
      </div>

      <GenericListPage
        title="Users"
        description="All system users across the platform"
        columns={[
          {
            key: "name",
            header: "User",
            render: (u) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{u.full_name}</p>
                <p className="text-xs text-muted-foreground">{u.email || u.employee_id}</p>
              </div>
            ),
          },
          {
            key: "role",
            header: "Role",
            render: (u) => <TokenBadge variant="info">{u.role_name || "—"}</TokenBadge>,
          },
          {
            key: "lastLogin",
            header: "Last Login",
            render: (u) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(u.last_login_at)}</span>,
          },
          {
            key: "status",
            header: "Status",
            render: (u) => <StatusBadge status={u.is_active ? "active" : "inactive"} />,
          },
        ]}
        data={list}
        keyExtractor={(u) => u.id}
        loading={loading}
        searchPlaceholder="Search by name or email..."
        onSearch={setSearch}
        emptyTitle="No users found"
        emptyDescription="Users appear here once schools register them."
      />
    </div>
  )
}
