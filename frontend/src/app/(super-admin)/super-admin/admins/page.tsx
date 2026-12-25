"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { TokenBadge } from "@/components/ui/token-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { KPICard } from "@/components/ui/kpi-card"
import { ShieldCheck, Users, Activity } from "lucide-react"
import { useUsers, useSchoolList } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"

export default function SuperAdminAdmins() {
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
        <KPICard title="Administrators" value={list.length} icon={Users} />
        <KPICard title="Active" value={activeCount} icon={Activity} />
        <KPICard title="Schools Covered" value={new Set(list.map((a) => a.school_id).filter(Boolean)).size} icon={ShieldCheck} />
      </div>

      <GenericListPage
        title="Administrators"
        description="School administrators across the platform"
        columns={[
          {
            key: "name",
            header: "Name",
            render: (a) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{a.full_name}</p>
                <p className="text-xs text-muted-foreground">{a.email}</p>
              </div>
            ),
          },
          {
            key: "school",
            header: "School",
            render: (a) => <span className="text-sm">{schoolName(a.school_id)}</span>,
          },
          {
            key: "role",
            header: "Role",
            render: (a) => <TokenBadge variant="info">{a.role_name || "ADMIN"}</TokenBadge>,
          },
          {
            key: "lastLogin",
            header: "Last Login",
            render: (a) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(a.last_login_at)}</span>,
          },
          {
            key: "status",
            header: "Status",
            render: (a) => <StatusBadge status={a.is_active ? "active" : "inactive"} />,
          },
        ]}
        data={list}
        keyExtractor={(a) => a.id}
        loading={loading}
        searchPlaceholder="Search admins..."
        onSearch={setSearch}
        emptyTitle="No administrators found"
        emptyDescription="School admins appear here once they are created."
      />
    </div>
  )
}
