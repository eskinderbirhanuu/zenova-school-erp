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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    branches: "Branches", active: "Active", schoolsWithBranches: "Schools With Branches",
    allBranches: "All Branches", allBranchesDesc: "Branches across all registered schools",
    newBranch: "New Branch", colBranch: "Branch", colCode: "Code", colStatus: "Status",
    searchPlaceholder: "Search branches...", emptyTitle: "No branches found",
    emptyDescription: "Branches are sub-locations of a school. Create the first one.",
  },
  am: {
    branches: "ቅርንጫፎች", active: "ንቁ", schoolsWithBranches: "ቅርንጫፍ ያላቸው ትምህርት ቤቶች",
    allBranches: "ሁሉም ቅርንጫፎች", allBranchesDesc: "በሁሉም የተመዘገቡ ትምህርት ቤቶች ያሉ ቅርንጫፎች",
    newBranch: "አዲስ ቅርንጫፍ", colBranch: "ቅርንጫፍ", colCode: "ኮድ", colStatus: "ሁኔታ",
    searchPlaceholder: "ቅርንጫፎችን ፈልግ...", emptyTitle: "ቅርንጫፎች አልተገኙም",
    emptyDescription: "ቅርንጫፎች የትምህርት ቤት ንዑስ አካባቢዎች ናቸው። የመጀመሪያውን ይፍጠሩ።",
  },
  om: {
    branches: "Damee", active: "Hojiirra Jiru", schoolsWithBranches: "Manneen Barnootaa Damee Qaban",
    allBranches: "Damee Hunda", allBranchesDesc: "Dameewwan manneen barnootaa galmaa'an hunda keessatti",
    newBranch: "Damee Haaraa", colBranch: "Damee", colCode: "Koodii", colStatus: "Haala",
    searchPlaceholder: "Damee barbaadi...", emptyTitle: "Dameen hin argamne",
    emptyDescription: "Dameewwan iddoo xiqqaa mana barumsaa ti. Kan jalqabaa uumi.",
  },
  ti: {
    branches: "ጨንፈራት", active: "ንጡፍ", schoolsWithBranches: "ጨንፈራት ዘለዎም ኣብያተ ትምህርቲ",
    allBranches: "ኩሎም ጨንፈራት", allBranchesDesc: "ኣብ ኩሎም ዝተመዝገቡ ኣብያተ ትምህርቲ ዘለዉ ጨንፈራት",
    newBranch: "ሓድሽ ጨንፈር", colBranch: "ጨንፈር", colCode: "ኮድ", colStatus: "ኩነታት",
    searchPlaceholder: "ጨንፈራት ድለ...", emptyTitle: "ጨንፈራት ኣይተረኽቡን",
    emptyDescription: "ጨንፈራት ትሕቲ ቦታታት ቤት ትምህርቲ እዮም። ነቲ ቀዳማይ ፍጠር።",
  },
}

export default function SuperAdminBranches() {
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
        <KPICard title={t.branches} value={branches.length} icon={GitBranch} />
        <KPICard title={t.active} value={activeCount} icon={Activity} />
        <KPICard title={t.schoolsWithBranches} value={new Set(branches.map((b: any) => b.school_id).filter(Boolean)).size} icon={Building2} />
      </div>

      <GenericListPage
        title={t.allBranches}
        description={t.allBranchesDesc}
        actions={<Link href="/super-admin/branches/new"><Button><Plus className="h-4 w-4 mr-2" /> {t.newBranch}</Button></Link>}
        columns={[
          {
            key: "name",
            header: t.colBranch,
            render: (b: any) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{b.name}</p>
                <p className="text-xs text-muted-foreground">{schoolName(b.school_id)}</p>
              </div>
            ),
          },
          { key: "code", header: t.colCode, render: (b: any) => <TokenBadge variant="neutral" mono>{b.code}</TokenBadge> },
          {
            key: "status",
            header: t.colStatus,
            render: (b: any) => <StatusBadge status={b.is_active ? "active" : "inactive"} />,
          },
        ]}
        data={branches}
        keyExtractor={(b: any) => b.id}
        loading={isLoading}
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        emptyTitle={t.emptyTitle}
        emptyDescription={t.emptyDescription}
      />
    </div>
  )
}
