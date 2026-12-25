"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { StatusBadge } from "@/components/ui/status-badge"
import { TokenBadge } from "@/components/ui/token-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { KPICard } from "@/components/ui/kpi-card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Eye, Wifi, WifiOff, AlertCircle, Building2, Activity, Copy, KeyRound } from "lucide-react"
import { useSchoolList } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"

interface School {
  id: string
  name: string
  code: string
  address: string | null
  branch_count: number
  is_active: boolean
  is_setup_complete: boolean
  created_at: string | null
  license_status?: string
  license_type?: string
  license_valid_until?: string
  license_max_users?: number
  online?: boolean
  last_seen?: string | null
  last_version?: string | null
  offline_for_hours?: number | null
}

export default function SuperAdminSchools() {
  const router = useRouter()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("All")
  const [details, setDetails] = useState<School | null>(null)

  const { data: schoolData, isLoading } = useSchoolList(search ? { search } : undefined)
  const schools = (schoolData?.schools ?? []) as School[]

  const filtered = schools.filter((s) => {
    const matchSearch =
      !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.code.toLowerCase().includes(search.toLowerCase())
    const matchFilter =
      filter === "All" ||
      (filter === "Active" && s.is_active) ||
      (filter === "Inactive" && !s.is_active)
    return matchSearch && matchFilter
  })

  // KPI summary over the unfiltered server result (real counts)
  const total = schools.length
  const active = schools.filter((s) => s.is_active).length
  const online = schools.filter((s) => s.online).length

  const licenseMeta = (s: School) => {
    const status = s.license_status || (s.is_setup_complete ? "active" : "pending")
    const variant =
      status === "active" ? "success" : status === "pending" ? "warning" : "destructive"
    return { status, variant: variant as "success" | "warning" | "destructive" }
  }

  const onlineMeta = (s: School) => {
    if (s.online) return { status: "Online", variant: "success" as const, icon: Wifi }
    if (s.offline_for_hours != null && s.offline_for_hours <= 48)
      return { status: `${s.offline_for_hours}h ago`, variant: "warning" as const, icon: AlertCircle }
    return { status: "Offline", variant: "destructive" as const, icon: WifiOff }
  }

  const copyId = (id: string) => {
    navigator.clipboard?.writeText(id).catch(() => {})
  }

  return (
    <div className="space-y-5">
      {/* KPI summary — real counts from the loaded school list */}
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title="Total Schools" value={total} icon={Building2} />
        <KPICard title="Active" value={active} icon={Activity} />
        <KPICard title="Online Now" value={online} icon={Wifi} />
      </div>

      <GenericListPage
        title="All Schools"
        description="Manage all registered schools across the platform"
        columns={[
          {
            key: "name",
            header: "School",
            render: (s) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.address || "—"}</p>
              </div>
            ),
          },
          {
            key: "code",
            header: "Code",
            render: (s) => <TokenBadge mono variant="neutral" title="Copy ID">{s.code}</TokenBadge>,
          },
          { key: "branches", header: "Branches", render: (s) => <span className="tabular-nums">{s.branch_count}</span> },
          {
            key: "status",
            header: "Status",
            render: (s) => <StatusBadge status={s.is_active ? "active" : "inactive"} />,
          },
          {
            key: "license",
            header: "License",
            render: (s) => {
              const m = licenseMeta(s)
              return <TokenBadge variant={m.variant}>{m.status}</TokenBadge>
            },
          },
          {
            key: "online",
            header: "Connectivity",
            render: (s) => {
              const m = onlineMeta(s)
              const Icon = m.icon
              return (
                <TokenBadge variant={m.variant}>
                  <Icon className="h-3 w-3" aria-hidden="true" /> {m.status}
                </TokenBadge>
              )
            },
          },
          {
            key: "last_seen",
            header: "Last Seen",
            render: (s) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(s.last_seen)}</span>,
          },
          {
            key: "version",
            header: "Version",
            render: (s) => <span className="font-mono text-xs text-muted-foreground">{s.last_version || "—"}</span>,
          },
          {
            key: "actions",
            header: "",
            render: (s) => (
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" title="Details" onClick={(e) => { e.stopPropagation(); setDetails(s) }}>
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="View licenses"
                  onClick={(e) => { e.stopPropagation(); router.push(`/super-admin/licenses?school=${encodeURIComponent(s.name)}`) }}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                </Button>
              </div>
            ),
          },
        ]}
        data={filtered}
        keyExtractor={(s) => s.id}
        loading={isLoading}
        searchPlaceholder="Search by name or code..."
        onSearch={setSearch}
        onCreateLabel="Create School"
        onCreateClick={() => router.push("/super-admin/schools/new")}
        emptyTitle="No schools found"
        emptyDescription={search ? `No schools match "${search}". Try a different name or code.` : "Register your first school to get started."}
        extraFilters={
          <div className="flex gap-2">
            {["All", "Active", "Inactive"].map((f) => (
              <Button key={f} variant={filter === f ? "default" : "outline"} size="sm" onClick={() => setFilter(f)}>
                {f}
              </Button>
            ))}
          </div>
        }
      />

      {/* School details dialog — real data from the row */}
      <Dialog open={details !== null} onOpenChange={(open) => { if (!open) setDetails(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" aria-hidden="true" /> {details?.name}
            </DialogTitle>
            <DialogDescription>School profile and platform status</DialogDescription>
          </DialogHeader>
          {details && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Code</span>
                <button
                  className="inline-flex items-center gap-1.5 font-mono hover:text-primary"
                  onClick={() => copyId(details.id)}
                  title="Copy school ID"
                >
                  {details.code} <Copy className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Status</span>
                <StatusBadge status={details.is_active ? "active" : "inactive"} />
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">License</span>
                <TokenBadge variant={licenseMeta(details).variant}>
                  {licenseMeta(details).status}
                  {details.license_valid_until
                    ? ` · until ${new Date(details.license_valid_until).toLocaleDateString()}`
                    : ""}
                </TokenBadge>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Connectivity</span>
                <TokenBadge variant={onlineMeta(details).variant}>{onlineMeta(details).status}</TokenBadge>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Running version</span>
                <span className="font-mono text-xs">{details.last_version || "—"}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Branches</span>
                <span className="tabular-nums">{details.branch_count}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">Registered</span>
                <span className="text-muted-foreground">{timeAgo(details.created_at)}</span>
              </div>
              <div className="pt-1">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => router.push(`/super-admin/licenses?school=${encodeURIComponent(details.name)}`)}
                >
                  <KeyRound className="h-4 w-4 mr-2" aria-hidden="true" /> View licenses
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
