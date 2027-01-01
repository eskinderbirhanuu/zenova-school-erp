"use client"

import { useState, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { StatusBadge } from "@/components/ui/status-badge"
import { TokenBadge } from "@/components/ui/token-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { KPICard } from "@/components/ui/kpi-card"
import { Key, KeyRound, Copy, AlertTriangle, ShieldCheck, Plus } from "lucide-react"
import { useLicenses, useSchoolList } from "@/hooks/queries"
import { timeAgo } from "@/lib/time-ago"
import { toast } from "@/hooks/use-toast"
import { useLanguage } from "@/lib/i18n"

const EXPIRY_WARN_DAYS = 30

function LicensesInner() {
  const router = useRouter()
  const { t } = useLanguage()
  const searchParams = useSearchParams()
  const schoolParam = searchParams.get("school") || ""
  const [search, setSearch] = useState(schoolParam)

  const { data, isLoading } = useLicenses()
  const { data: schoolsData } = useSchoolList({ limit: 200 } as any)
  const schools = ((schoolsData as any)?.schools ?? schoolsData ?? []) as any[]
  const schoolName = (id: string) => schools.find((s: any) => s.id === id)?.name || id || "—"

  const all = ((data as any)?.licenses || data || []) as any[]

  // Real KPI counts over the full license list
  const activeCount = all.filter((l) => l.status === "active").length
  const expiringCount = all.filter((l) => {
    if (!l.valid_until) return false
    const days = (new Date(l.valid_until).getTime() - Date.now()) / 86_400_000
    return days <= EXPIRY_WARN_DAYS && days > -1
  }).length

  const licenses = all.filter((l: any) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      String(l.key || "").toLowerCase().includes(q) ||
      schoolName(l.school_id).toLowerCase().includes(q) ||
      String(l.license_type || "").toLowerCase().includes(q) ||
      String(l.status || "").toLowerCase().includes(q)
    )
  })

  const expiryMeta = (validUntil: string | null | undefined) => {
    if (!validUntil) return { label: "—", variant: "neutral" as const }
    const days = Math.floor((new Date(validUntil).getTime() - Date.now()) / 86_400_000)
    if (days < 0) return { label: t("Expired"), variant: "destructive" as const }
    if (days <= EXPIRY_WARN_DAYS) return { label: t("{n}d left", { n: days }), variant: "warning" as const }
    return { label: new Date(validUntil).toLocaleDateString(), variant: "neutral" as const }
  }

  const copyKey = (key: string) => {
    navigator.clipboard?.writeText(key).catch(() => {})
    toast({ title: t("License key copied") })
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title={t("Total Licenses")} value={all.length} icon={Key} />
        <KPICard title={t("Active")} value={activeCount} icon={ShieldCheck} />
        <KPICard
          title={t("Expiring (≤{d}d)", { d: EXPIRY_WARN_DAYS })}
          value={expiringCount}
          icon={AlertTriangle}
          iconColor={expiringCount > 0 ? "text-amber-600" : undefined}
        />
      </div>

      <GenericListPage
        title={t("License Keys")}
        description={t("Manage all license keys across schools")}
        columns={[
          {
            key: "key",
            header: t("Key"),
            render: (l: any) => (
              <button
                className="inline-flex items-center gap-1.5 font-mono text-xs hover:text-primary"
                onClick={(e) => { e.stopPropagation(); copyKey(l.key) }}
                title={t("Click to copy")}
              >
                {l.key} <Copy className="h-3 w-3 opacity-50" aria-hidden="true" />
              </button>
            ),
          },
          { key: "school", header: t("School"), render: (l: any) => <span className="text-sm">{schoolName(l.school_id)}</span> },
          {
            key: "type",
            header: t("Type"),
            render: (l: any) => <TokenBadge variant="info" mono>{l.license_type}</TokenBadge>,
          },
          {
            key: "valid",
            header: t("Valid Until"),
            render: (l: any) => {
              const m = expiryMeta(l.valid_until)
              return <TokenBadge variant={m.variant}>{m.label}</TokenBadge>
            },
          },
          {
            key: "status",
            header: t("Status"),
            render: (l: any) => (
              <StatusBadge
                status={l.status === "active" ? "active" : l.status === "suspended" ? "inactive" : "warning"}
              />
            ),
          },
        ]}
        data={licenses}
        keyExtractor={(l: any) => l.id}
        loading={isLoading}
        searchPlaceholder={t("Search by key, school, or type...")}
        onSearch={setSearch}
        onCreateLabel={t("Create License")}
        onCreateClick={() => router.push("/super-admin/licenses/new")}
        emptyTitle={t("No licenses found")}
        emptyDescription={search ? t('No licenses match "{q}".', { q: search }) : t("Generate the first license key to onboard a school.")}
        extraFilters={
          schoolParam ? (
            <TokenBadge variant="info">
              {t("Filtered by school: {name}", { name: schoolParam })}
            </TokenBadge>
          ) : undefined
        }
      />
    </div>
  )
}

export default function SuperAdminLicenses() {
  return (
    <Suspense fallback={<div className="p-6"><KeyRound className="h-5 w-5 animate-pulse text-muted-foreground" /></div>}>
      <LicensesInner />
    </Suspense>
  )
}
