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
import { pick, useLang } from "@/lib/i18n"

const EXPIRY_WARN_DAYS = 30

const COPY = {
  en: {
    totalLicenses: "Total Licenses",
    active: "Active",
    expiring: "Expiring (≤{days}d)",
    licenseKeys: "License Keys",
    licenseKeysDesc: "Manage all license keys across schools",
    key: "Key",
    school: "School",
    type: "Type",
    validUntil: "Valid Until",
    status: "Status",
    expired: "Expired",
    daysLeft: "{days}d left",
    copied: "License key copied",
    clickToCopy: "Click to copy",
    searchPlaceholder: "Search by key, school, or type...",
    createLicense: "Create License",
    noLicenses: "No licenses found",
    noMatch: 'No licenses match "{search}".',
    emptyDesc: "Generate the first license key to onboard a school.",
    filteredBy: "Filtered by school: {school}",
  },
  am: {
    totalLicenses: "ጠቅላላ ፈቃዶች",
    active: "ንቁ",
    expiring: "የሚያበቃ (≤{days} ቀናት)",
    licenseKeys: "የፈቃድ ቁልፎች",
    licenseKeysDesc: "በሁሉም ትምህርት ቤቶች ያሉ የፈቃድ ቁልፎችን ያስተዳድሩ",
    key: "ቁልፍ",
    school: "ትምህርት ቤት",
    type: "ዓይነት",
    validUntil: "የሚያበቃበት",
    status: "ሁኔታ",
    expired: "ጊዜው አልፏል",
    daysLeft: "{days} ቀናት ቀርተዋል",
    copied: "የፈቃድ ቁልፍ ተቀድቷል",
    clickToCopy: "ለመቅዳት ጠቅ ያድርጉ",
    searchPlaceholder: "በቁልፍ፣ በትምህርት ቤት ወይም በዓይነት ፈልግ...",
    createLicense: "ፈቃድ ፍጠር",
    noLicenses: "ምንም ፈቃድ አልተገኘም",
    noMatch: '"{search}" ጋር የሚዛመድ ፈቃድ የለም።',
    emptyDesc: "ትምህርት ቤት ለማስገባት የመጀመሪያውን የፈቃድ ቁልፍ ይፍጠሩ።",
    filteredBy: "በትምህርት ቤት ተጣርቷል: {school}",
  },
  om: {
    totalLicenses: "Eeyyamawwan Waliigalaa",
    active: "Socho'aa",
    expiring: "Kan xumuramaa jiru (≤{days} guyyaa)",
    licenseKeys: "Furtuu Eeyyamaa",
    licenseKeysDesc: "Furtuu eeyyamaa mana barumsaa hunda bulchi",
    key: "Furtuu",
    school: "Mana barumsaa",
    type: "Gosa",
    validUntil: "Hanga Guyyoota",
    status: "Haala",
    expired: "Yeroon darbeera",
    daysLeft: "{days} guyyaa hafe",
    copied: "Furtuun eeyyamaa koppii ta'eera",
    clickToCopy: "Koppii gochuuf tuqi",
    searchPlaceholder: "Furtuu, mana barumsaa yookaan gosaan barbaadi...",
    createLicense: "Eeyyama Uumi",
    noLicenses: "Eeyyamni hin argamne",
    noMatch: '"{search}" waliin kan walsimu eeyyamni hin jiru.',
    emptyDesc: "Mana barumsaa galchuuf furtuu eeyyamaa duraa uumi.",
    filteredBy: "Mana barumsaatiin calaqqifame: {school}",
  },
  ti: {
    totalLicenses: "ጠቅላላ ፈቃዳት",
    active: "ንጡፍ",
    expiring: "ዝውዳእ (≤{days} መዓልቲ)",
    licenseKeys: "ቁልፍታት ፈቃድ",
    licenseKeysDesc: "ኣብ ኩሎም ኣብያተ ትምህርቲ ዘለዉ ቁልፍታት ፈቃድ ኣማሓድር",
    key: "ቁልፊ",
    school: "ቤት ትምህርቲ",
    type: "ዓይነት",
    validUntil: "ክሳብ ዝቕንየሉ",
    status: "ኩነታት",
    expired: "ወይሉ",
    daysLeft: "{days} መዓልቲ ተሪፉ",
    copied: "ቁልፊ ፈቃድ ተቐዲሑ",
    clickToCopy: "ንምቅዳሕ ጠውቕ",
    searchPlaceholder: "ብቁልፊ፣ ብቤት ትምህርቲ ወይ ብዓይነት ድለ...",
    createLicense: "ፈቃድ ፍጠር",
    noLicenses: "ፈቃዳት ኣይተረኽቡን",
    noMatch: 'ምስ "{search}" ዝሰማማዕ ፈቃድ የለን።',
    emptyDesc: "ንቤት ትምህርቲ ንምስጋር ነቲ ቀዳማይ ቁልፊ ፈቃድ ፍጠር።",
    filteredBy: "ብቤት ትምህርቲ ተጻሪዩ: {school}",
  },
}

function LicensesInner() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
    // eslint-disable-next-line react-hooks/purity -- expiry warning is relative to now at render time.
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
    // eslint-disable-next-line react-hooks/purity -- days-left label is relative to now at render time.
    const days = Math.floor((new Date(validUntil).getTime() - Date.now()) / 86_400_000)
    if (days < 0) return { label: t.expired, variant: "destructive" as const }
    if (days <= EXPIRY_WARN_DAYS) return { label: t.daysLeft.replace("{days}", String(days)), variant: "warning" as const }
    return { label: new Date(validUntil).toLocaleDateString(), variant: "neutral" as const }
  }

  const copyKey = (key: string) => {
    navigator.clipboard?.writeText(key).catch(() => {})
    toast({ title: t.copied })
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title={t.totalLicenses} value={all.length} icon={Key} />
        <KPICard title={t.active} value={activeCount} icon={ShieldCheck} />
        <KPICard
          title={t.expiring.replace("{days}", String(EXPIRY_WARN_DAYS))}
          value={expiringCount}
          icon={AlertTriangle}
          iconColor={expiringCount > 0 ? "text-amber-600" : undefined}
        />
      </div>

      <GenericListPage
        title={t.licenseKeys}
        description={t.licenseKeysDesc}
        columns={[
          {
            key: "key",
            header: t.key,
            render: (l: any) => (
              <button
                className="inline-flex items-center gap-1.5 font-mono text-xs hover:text-primary"
                onClick={(e) => { e.stopPropagation(); copyKey(l.key) }}
                title={t.clickToCopy}
              >
                {l.key} <Copy className="h-3 w-3 opacity-50" aria-hidden="true" />
              </button>
            ),
          },
          { key: "school", header: t.school, render: (l: any) => <span className="text-sm">{schoolName(l.school_id)}</span> },
          {
            key: "type",
            header: t.type,
            render: (l: any) => <TokenBadge variant="info" mono>{l.license_type}</TokenBadge>,
          },
          {
            key: "valid",
            header: t.validUntil,
            render: (l: any) => {
              const m = expiryMeta(l.valid_until)
              return <TokenBadge variant={m.variant}>{m.label}</TokenBadge>
            },
          },
          {
            key: "status",
            header: t.status,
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
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        onCreateLabel={t.createLicense}
        onCreateClick={() => router.push("/super-admin/licenses/new")}
        emptyTitle={t.noLicenses}
        emptyDescription={search ? t.noMatch.replace("{search}", search) : t.emptyDesc}
        extraFilters={
          schoolParam ? (
            <TokenBadge variant="info">
              {t.filteredBy.replace("{school}", schoolParam)}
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
