"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { TokenBadge } from "@/components/ui/token-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { KPICard } from "@/components/ui/kpi-card"
import { Plus, GitBranch, Building2, Activity } from "lucide-react"
import Link from "next/link"
import { useBranches, useSchoolList } from "@/hooks/queries"

export default function SuperAdminBranches() {
  const [search, setSearch] = useState("")
  const { data, isLoading } = useBranches({ search: search || undefined })
  const { data: schoolsData } = useSchoolList({ limit: 200 } as any)
  const schools = ((schoolsData as any)?.schools ?? schoolsData ?? []) as any[]
  const schoolName = (id: string | null | undefined) =>
    (id && schools.find((s: any) => s.id === id)?.name) || "—"

  const branches = data || []
  const activeCount = branches.filter((b: any) => b.is_active).length

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title="Branches" value={branches.length} icon={GitBranch} />
        <KPICard title="Active" value={activeCount} icon={Activity} />
        <KPICard title="Schools With Branches" value={new Set(branches.map((b: any) => b.school_id).filter(Boolean)).size} icon={Building2} />
      </div>

      <GenericListPage
        title="All Branches"
        description="Branches across all registered schools"
        actions={<Link href="/super-admin/branches/new"><Button><Plus className="h-4 w-4 mr-2" /> New Branch</Button></Link>}
        columns={[
          {
            key: "name",
            header: "Branch",
            render: (b: any) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{b.name}</p>
                <p className="text-xs text-muted-foreground">{schoolName(b.school_id)}</p>
              </div>
            ),
          },
          { key: "code", header: "Code", render: (b: any) => <TokenBadge variant="neutral" mono>{b.code}</TokenBadge> },
          {
            key: "status",
            header: "Status",
            render: (b: any) => <StatusBadge status={b.is_active ? "active" : "inactive"} />,
          },
        ]}
        data={branches}
        keyExtractor={(b: any) => b.id}
        loading={isLoading}
        searchPlaceholder="Search branches..."
        onSearch={setSearch}
        emptyTitle="No branches found"
        emptyDescription="Branches are sub-locations of a school. Create the first one."
      />
    </div>
  )
}
