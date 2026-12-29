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
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    totalSchools: "Total Schools",
    active: "Active",
    onlineNow: "Online Now",
    allSchools: "All Schools",
    allSchoolsDesc: "Manage all registered schools across the platform",
    school: "School",
    code: "Code",
    branches: "Branches",
    status: "Status",
    license: "License",
    connectivity: "Connectivity",
    lastSeen: "Last Seen",
    version: "Version",
    copyId: "Copy ID",
    details: "Details",
    viewLicenses: "View licenses",
    searchPlaceholder: "Search by name or code...",
    createSchool: "Create School",
    noSchools: "No schools found",
    noMatch: `No schools match "{search}". Try a different name or code.`,
    firstSchool: "Register your first school to get started.",
    all: "All",
    inactive: "Inactive",
    online: "Online",
    offline: "Offline",
    hoursAgo: "{hours}h ago",
    pending: "pending",
    dialogDesc: "School profile and platform status",
    copySchoolId: "Copy school ID",
    until: "until {date}",
    runningVersion: "Running version",
    registered: "Registered",
  },
  am: {
    totalSchools: "ጠቅላላ ትምህርት ቤቶች",
    active: "ንቁ",
    onlineNow: "በአሁኑ ጊዜ በመስመር ላይ",
    allSchools: "ሁሉም ትምህርት ቤቶች",
    allSchoolsDesc: "በመድረኩ ላይ የተመዘገቡትን ሁሉንም ትምህርት ቤቶች ያስተዳድሩ",
    school: "ትምህርት ቤት",
    code: "ኮድ",
    branches: "ቅርንጫፎች",
    status: "ሁኔታ",
    license: "ፈቃድ",
    connectivity: "የመስመር ግንኙነት",
    lastSeen: "መጨረሻ የታየበት",
    version: "ስሪት",
    copyId: "መለያ ቅዳ",
    details: "ዝርዝሮች",
    viewLicenses: "ፈቃዶችን ይመልከቱ",
    searchPlaceholder: "በስም ወይም በኮድ ፈልግ...",
    createSchool: "ትምህርት ቤት ፍጠር",
    noSchools: "ትምህርት ቤቶች አልተገኙም",
    noMatch: `ከ"{search}" ጋር የሚዛመድ ትምህርት ቤት አልተገኘም። ሌላ ስም ወይም ኮድ ይሞክሩ።`,
    firstSchool: "ለመጀመር የመጀመሪያዎን ትምህርት ቤት ይመዝግቡ።",
    all: "ሁሉም",
    inactive: "ያልነቃ",
    online: "በመስመር ላይ",
    offline: "ከመስመር ውጭ",
    hoursAgo: "ከ{hours} ሰዓት በፊት",
    pending: "በመጠባበቅ ላይ",
    dialogDesc: "የትምህርት ቤት መገለጫና የመድረክ ሁኔታ",
    copySchoolId: "የትምህርት ቤት መለያ ቅዳ",
    until: "እስከ {date}",
    runningVersion: "የሚሠራ ስሪት",
    registered: "የተመዘገበበት",
  },
  om: {
    totalSchools: "Manneen Barnootaa Waliigalaa",
    active: "Sochii jira",
    onlineNow: "Amma Interneetii irra jiru",
    allSchools: "Manneen Barnootaa Hunda",
    allSchoolsDesc: "Manneen barnootaa galmaa'an hunda waltajjii irratti bulchi",
    school: "Mana Barumsaa",
    code: "Koodii",
    branches: "Damee",
    status: "Haala",
    license: "Eeyyama",
    connectivity: "Walqunnamtii",
    lastSeen: "Yeroo Dhumaa Ilamu",
    version: "Versinii",
    copyId: "Eenyummaa Garagalchi",
    details: "Bal'ina",
    viewLicenses: "Eeyyamoota Ilaali",
    searchPlaceholder: "Maqaa yookaan koodiin barbaadi...",
    createSchool: "Mana Barumsaa Uumi",
    noSchools: "Manneen barnootaa hin argamne",
    noMatch: `Mana barumsaa "{search}" waliin wal simu hin argamne. Maqaa yookaan koodii biraa yaali.`,
    firstSchool: "Jalqabuuf mana barumsaa keessan isa duraa galmeessaa.",
    all: "Hunda",
    inactive: "Sochii hin jiru",
    online: "Interneetii irra",
    offline: "Interneetii ala",
    hoursAgo: "sa'aatii {hours} dura",
    pending: "Eegaa jira",
    dialogDesc: "Eenyummeessa mana barumsaa fi haala waltajjii",
    copySchoolId: "Eenyummaa mana barumsaa garagalchi",
    until: "hanga {date}",
    runningVersion: "Versinii hojjechaa jiru",
    registered: "Galmaa'eera",
  },
  ti: {
    totalSchools: "ጠቕላላ ኣብያተ ትምህርቲ",
    active: "ንጡፍ",
    onlineNow: "ሕጂ ኦንላይን",
    allSchools: "ኩሎም ኣብያተ ትምህርቲ",
    allSchoolsDesc: "ኣብ ብዘሎ መድረኽ ዝተመዝገቡ ኩሎም ኣብያተ ትምህርቲ ኣስተዳድር",
    school: "ቤት ትምህርቲ",
    code: "ኮድ",
    branches: "ጨናፍር",
    status: "ኩነታት",
    license: "ፍቓድ",
    connectivity: "ተሓላልንቲ",
    lastSeen: "ናይ መወዳእታ ዝተራእየሉ",
    version: "ቅጥዒ",
    copyId: "መለለዪ ቅዳ",
    details: "ዝርዝር",
    viewLicenses: "ፍቓዳት ርአ",
    searchPlaceholder: "ብስም ወይ ብኮድ ድለ...",
    createSchool: "ቤት ትምህርቲ ፍጠር",
    noSchools: "ኣብያተ ትምህርቲ ኣይተረኽቡን",
    noMatch: `እቲ "{search}" ዝመስል ቤት ትምህርቲ ኣይተረኽበን። ካልእ ስም ወይ ኮድ ፈትን።`,
    firstSchool: "ንምጅማር መጀመርታ ቤት ትምህርትኹም መዝግቡ።",
    all: "ኩሉ",
    inactive: "ዘይንጡፍ",
    online: "ኦንላይን",
    offline: "ኦፍላይን",
    hoursAgo: "ቅድሚ {hours} ሰዓት",
    pending: "ኣብ ትጽቢት",
    dialogDesc: "መግለጺ ቤት ትምህርትን ኩነታት መድረኽን",
    copySchoolId: "መለለዪ ቤት ትምህርቲ ቅዳ",
    until: "ክሳብ {date}",
    runningVersion: "ዝሰርሕ ዘሎ ቅጥዒ",
    registered: "ተመዝጊቡ",
  },
}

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
  const [lang] = useLang()
  const t = pick(COPY, lang)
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
    if (s.online) return { status: t.online, variant: "success" as const, icon: Wifi }
    if (s.offline_for_hours != null && s.offline_for_hours <= 48)
      return { status: t.hoursAgo.replace("{hours}", String(s.offline_for_hours)), variant: "warning" as const, icon: AlertCircle }
    return { status: t.offline, variant: "destructive" as const, icon: WifiOff }
  }

  const licenseLabel = (status: string) =>
    status === "active" ? t.active : status === "pending" ? t.pending : status

  const copyId = (id: string) => {
    navigator.clipboard?.writeText(id).catch(() => {})
  }

  return (
    <div className="space-y-5">
      {/* KPI summary — real counts from the loaded school list */}
      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title={t.totalSchools} value={total} icon={Building2} />
        <KPICard title={t.active} value={active} icon={Activity} />
        <KPICard title={t.onlineNow} value={online} icon={Wifi} />
      </div>

      <GenericListPage
        title={t.allSchools}
        description={t.allSchoolsDesc}
        columns={[
          {
            key: "name",
            header: t.school,
            render: (s) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.address || "—"}</p>
              </div>
            ),
          },
          {
            key: "code",
            header: t.code,
            render: (s) => <TokenBadge mono variant="neutral" title={t.copyId}>{s.code}</TokenBadge>,
          },
          { key: "branches", header: t.branches, render: (s) => <span className="tabular-nums">{s.branch_count}</span> },
          {
            key: "status",
            header: t.status,
            render: (s) => <StatusBadge status={s.is_active ? "active" : "inactive"} />,
          },
          {
            key: "license",
            header: t.license,
            render: (s) => {
              const m = licenseMeta(s)
              return <TokenBadge variant={m.variant}>{licenseLabel(m.status)}</TokenBadge>
            },
          },
          {
            key: "online",
            header: t.connectivity,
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
            header: t.lastSeen,
            render: (s) => <span className="text-muted-foreground whitespace-nowrap">{timeAgo(s.last_seen)}</span>,
          },
          {
            key: "version",
            header: t.version,
            render: (s) => <span className="font-mono text-xs text-muted-foreground">{s.last_version || "—"}</span>,
          },
          {
            key: "actions",
            header: "",
            render: (s) => (
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" title={t.details} onClick={(e) => { e.stopPropagation(); setDetails(s) }}>
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title={t.viewLicenses}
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
        searchPlaceholder={t.searchPlaceholder}
        onSearch={setSearch}
        onCreateLabel={t.createSchool}
        onCreateClick={() => router.push("/super-admin/schools/new")}
        emptyTitle={t.noSchools}
        emptyDescription={search ? t.noMatch.replace("{search}", search) : t.firstSchool}
        extraFilters={
          <div className="flex gap-2">
            {["All", "Active", "Inactive"].map((f) => (
              <Button key={f} variant={filter === f ? "default" : "outline"} size="sm" onClick={() => setFilter(f)}>
                {f === "All" ? t.all : f === "Active" ? t.active : t.inactive}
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
            <DialogDescription>{t.dialogDesc}</DialogDescription>
          </DialogHeader>
          {details && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.code}</span>
                <button
                  className="inline-flex items-center gap-1.5 font-mono hover:text-primary"
                  onClick={() => copyId(details.id)}
                  title={t.copySchoolId}
                >
                  {details.code} <Copy className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.status}</span>
                <StatusBadge status={details.is_active ? "active" : "inactive"} />
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.license}</span>
                <TokenBadge variant={licenseMeta(details).variant}>
                  {licenseLabel(licenseMeta(details).status)}
                  {details.license_valid_until
                    ? ` · ${t.until.replace("{date}", new Date(details.license_valid_until).toLocaleDateString())}`
                    : ""}
                </TokenBadge>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.connectivity}</span>
                <TokenBadge variant={onlineMeta(details).variant}>{onlineMeta(details).status}</TokenBadge>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.runningVersion}</span>
                <span className="font-mono text-xs">{details.last_version || "—"}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.branches}</span>
                <span className="tabular-nums">{details.branch_count}</span>
              </div>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-muted-foreground">{t.registered}</span>
                <span className="text-muted-foreground">{timeAgo(details.created_at)}</span>
              </div>
              <div className="pt-1">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => router.push(`/super-admin/licenses?school=${encodeURIComponent(details.name)}`)}
                >
                  <KeyRound className="h-4 w-4 mr-2" aria-hidden="true" /> {t.viewLicenses}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
