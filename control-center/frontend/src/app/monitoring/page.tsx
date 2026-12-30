"use client"

import { useCallback, useEffect, useState } from "react"
import { Activity, Database, Server, Wifi } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Monitoring", subtitle: "Service health and school connectivity",
    healthFailed: "Health check failed", noResponse: "The Control Center server did not respond.",
    backend: "Control Center backend", database: "Database", licenseServer: "License server",
    demo: "Demo environment", checking: "Checking…", responding: "API responding", unreachable: "Unreachable",
    notSeeded: "Not seeded — run backend/scripts/seed_local_demo.py", authenticated: "authenticated",
    onlineWindow: "Online (last {h} h)", reachable: "Reachable", down: "Down",
    serviceHealth: "Service Health", schools: "Registered Schools", activeLicenses: "Active Licenses",
    school: "School", code: "Code", version: "Version", lastSeen: "Last Seen", licence: "Licence", status: "Status",
    active: "Active", inactive: "Inactive", ok: "OK",
    loading: "Loading", pageSubtitle: "Service health, connectivity, and school heartbeats",
    schoolsReported: "Schools & Reported Versions", noSchools: "No schools yet",
    noSchoolsDesc: "Schools report heartbeats and versions after installation.",
    demoActive: " (active)", demoInactive: " (inactive)",
  },
  am: {
    title: "ክትትል", subtitle: "የአገልግሎት ጤናና የትምህርት ቤቶች ግንኙነት",
    healthFailed: "የጤና ምርመራ አልተሳካም", noResponse: "የቁጥጥር ማዕከል አገልጋይ ምላሽ አልሰጠም።",
    backend: "የቁጥጥር ማዕከል ባክኤንድ", database: "ዳታቤዝ", licenseServer: "የፍቃድ አገልጋይ",
    demo: "የሙከራ አካባቢ", checking: "በመመርመር ላይ…", responding: "API እየሰራ ነው", unreachable: "አይደረስበትም",
    notSeeded: "አልተዘጋጀም — backend/scripts/seed_local_demo.py ያሂዱ", authenticated: "ተረጋግጧል",
    onlineWindow: "በመስመር ላይ (ያለፉት {h} ሰዓት)", reachable: "ይደረስበታል", down: "ወድቋል",
    serviceHealth: "የአገልግሎት ጤና", schools: "የተመዘገቡ ትምህርት ቤቶች", activeLicenses: "ንቁ ፍቃዶች",
    school: "ትምህርት ቤት", code: "ኮድ", version: "ስሪት", lastSeen: "የመጨረሻ ንክኪ", licence: "ፍቃድ", status: "ሁኔታ",
    active: "ንቁ", inactive: "ያልነቃ", ok: "ጥሩ",
    loading: "በመጫን ላይ", pageSubtitle: "የአገልግሎት ጤና፣ ግንኙነትና የትምህርት ቤቶች የልብ ምት",
    schoolsReported: "ትምህርት ቤቶችና የተዘገቡ ስሪቶች", noSchools: "እስካሁን ትምህርት ቤት የለም",
    noSchoolsDesc: "ትምህርት ቤቶች ከተተከሉ በኋላ የልብ ምትና ስሪቶችን ይዘግባሉ።",
    demoActive: " (ንቁ)", demoInactive: " (ያልነቃ)",
  },
  om: {
    title: "Hordoffii", subtitle: "Fayyaa tajaajilaa fi walitti hidhamiinsa manneen barnootaa",
    healthFailed: "Sakatta'insi fayyaa hin milkoofne", noResponse: "Seervarri giddu-gala to'annoo deebii hin kennine.",
    backend: "Backend giddu-gala to'annoo", database: "Kuusaa Deetaa", licenseServer: "Seervara eeyyamaa",
    demo: "Naannoo yaalii", checking: "Sakatta'aa jira…", responding: "API deebisaa jira", unreachable: "Hin dhaqqabamu",
    notSeeded: "Hin qindeeffamne — backend/scripts/seed_local_demo.py fiigsi", authenticated: "mirkanaa'eera",
    onlineWindow: "Toora irra (sa'aatii {h} darbe)", reachable: "Dhaqqabama", down: "Gad bu'eera",
    serviceHealth: "Fayyaa Tajaajilaa", schools: "Manneen Barnootaa Galmaa'an", activeLicenses: "Eeyyama Hojii Irra Jiran",
    school: "Mana Barnootaa", code: "Koodii", version: "Fooyya'insa", lastSeen: "Nyaata dhumaa", licence: "Eeyyama", status: "Haala",
    active: "Hojii irra", inactive: "Hojii irra hin jiru", ok: "Gaarii",
    loading: "Fe'aa jira", pageSubtitle: "Fayyaa tajaajilaa, walitti hidhamiinsa fi dhirsa manneen barnootaa",
    schoolsReported: "Manneen Barnootaa fi Fooyya'insa Gabaafaman", noSchools: "Ammaaf mana barnootaa hin jiru",
    noSchoolsDesc: "Manneen barnootaa erga dhaabbatanii booda dhirsa fi fooyya'insa gabaasu.",
    demoActive: " (hojii irra)", demoInactive: " (hojii irra hin jiru)",
  },

  ti: {
    title: "ቁጥጥር", subtitle: "ጥዕና ኣገልግሎትን ርክብ ኣብያተ ትምህርትን",
    healthFailed: "ምርመራ ጥዕና ፈሺሉ", noResponse: "ኣገልጋሊ ማእከል ቁጥጥር መልሲ ኣይሃበን።",
    backend: "ባክኤንድ ማእከል ቁጥጥር", database: "ዳታቤዝ", licenseServer: "ኣገልጋሊ ፍቓድ",
    demo: "ኣካባቢ ማሳያ", checking: "ይምርምር ኣሎ…", responding: "API ይምልሽ ኣሎ", unreachable: "ዘይብጻሕ",
    notSeeded: "ኣይተዘርኤን — backend/scripts/seed_local_demo.py ኣጻውዕ", authenticated: "ተረጋጊጹ",
    onlineWindow: "ኣብ መስመር (ኣብ ዝሓለፈ {h} ሰዓት)", reachable: "ይበጽሕ", down: "ወዲቑ",
    serviceHealth: "ጥዕና ኣገልግሎት", schools: "ዝተመዝገቡ ኣብያተ ትምህርቲ", activeLicenses: "ንቑሓት ፍቓዳት",
    school: "ቤት ትምህርቲ", code: "ኮድ", version: "ስሪት", lastSeen: "ናይ መወዳእታ ምልከታ", licence: "ፍቓድ", status: "ኩነታት",
    active: "ንቑሕ", inactive: "ዘይንቑሕ", ok: "ጽቡቕ",
    loading: "ይጽዕን", pageSubtitle: "ጥዕና ኣገልግሎት፣ ርክብን ልበ-ምት ኣብያተ ትምህርትን",
    schoolsReported: "ኣብያተ ትምህርትን ዝተገለጹ ስሪታትን", noSchools: "ክሳብ ሕጂ ቤት ትምህርቲ የለን",
    noSchoolsDesc: "ኣብያተ ትምህርቲ ድሕሪ ምትካል ልበ-ምትን ስሪታትን ይገልጹ።",
    demoActive: " (ንቑሕ)", demoInactive: " (ዘይንቑሕ)",
  },
}
import { LoginScreen } from "../components/LoginScreen"
import { StatCard } from "../components/StatCard"
import { LastSeen, LicenseBadge } from "../components/FleetStatus"
import { useAuth } from "../hooks/useAuth"
import { useToast } from "../components/Toast"

interface ServiceHealth {
  status: string
  database: string
  license_server: { reachable: boolean; authenticated?: boolean; detail: string }
  demo: { configured: boolean; school_name: string | null; active: boolean }
}

interface CustomerRow {
  id: number
  name: string
  school_code: string
  version: string
  is_active: boolean
  last_seen_at: string | null
  license_status: string
}

function MonitoringContent() {
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const [health, setHealth] = useState<ServiceHealth | null>(null)
  const [stats, setStats] = useState<{ total_customers: number; active_licenses: number; online_now: number; online_window_minutes?: number } | null>(null)
  const [lang] = useLang()
  const copy = pick(COPY, lang)
  const t = { ...copy, online: copy.onlineWindow.replace("{h}", String(Math.round((stats?.online_window_minutes ?? 120) / 60))) }
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const [h, d, c] = await Promise.all([
      apiFetch("/health/services"),
      apiFetch("/monitoring/dashboard"),
      apiFetch("/customers?limit=200"),
    ])
    if (h && !h.__error) setHealth(h)
    else showToast({ type: "error", title: t.healthFailed, message: t.noResponse })
    if (d && !d.__error) setStats(d)
    if (c && !c.__error) setCustomers(c.items || [])
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  const rows = [
    { label: t.backend, icon: Server, ok: health?.status === "ok", detail: loading ? t.checking : health ? t.responding : t.unreachable },
    { label: t.database, icon: Database, ok: health?.database === "ok", detail: health?.database ?? "—" },
    {
      label: t.licenseServer, icon: Activity,
      ok: health?.license_server?.reachable ?? false,
      detail: [
        health?.license_server?.detail ?? "—",
        health?.license_server?.authenticated ? t.authenticated : undefined,
      ].filter(Boolean).join(" · "),
    },
    {
      label: t.demo, icon: Wifi,
      ok: health?.demo?.configured ?? false,
      detail: health?.demo?.configured
        ? `${health.demo.school_name ?? "ETA-DEMO"}${health.demo.active ? t.demoActive : t.demoInactive}`
        : t.notSeeded,
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h3">{t.title}</h1>
        <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{t.pageSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t.schools} value={stats?.total_customers ?? 0} loading={loading}
          icon={<Server />} color="text-brand-600" bg="bg-brand-50 dark:bg-brand-900/30" />
        <StatCard label={t.activeLicenses} value={stats?.active_licenses ?? 0} loading={loading}
          icon={<Activity />} color="text-success-600" bg="bg-success-50 dark:bg-success-900/30" />
        <StatCard label={t.online} value={stats?.online_now ?? 0} loading={loading}
          icon={<Wifi />} color="text-info-600" bg="bg-info-50 dark:bg-info-900/30" />
        <StatCard
          label={t.licenseServer}
          value={health?.license_server?.reachable ? t.reachable : t.down}
          loading={loading}
          icon={<Server />} color="text-brand-600" bg="bg-brand-50 dark:bg-brand-900/30"
        />
      </div>

      <div className="card">
        <div className="card-header"><h2 className="text-h4">{t.serviceHealth}</h2></div>
        <div className="card-body space-y-4">
          {rows.map(({ label, icon: Icon, ok, detail }) => (
            <div key={label} className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-body-sm font-medium text-slate-900 dark:text-white">{label}</p>
                  <p className="break-words text-caption text-slate-500 dark:text-slate-400">{detail}</p>
                </div>
              </div>
              <span className={`badge shrink-0 ${ok ? "badge-success" : "badge-error"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-success-500" : "bg-error-500"}`} aria-hidden="true" />
                {ok ? t.ok : t.down}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="card-header"><h2 className="text-h4">{t.schoolsReported}</h2></div>
        {/* Presence and licence come from the school's own heartbeat: a school
            that stops reporting reads as offline instead of frozen at "Active". */}
        {loading ? (
          <div className="p-8"><div className="skeleton h-24" /></div>
        ) : customers.length === 0 ? (
          <div className="empty-state">
            <Server className="empty-state-icon" />
            <p className="empty-state-title">{t.noSchools}</p>
            <p className="empty-state-desc">{t.noSchoolsDesc}</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr><th>{t.school}</th><th>{t.code}</th><th>{t.version}</th><th>{t.lastSeen}</th><th>{t.licence}</th><th>{t.status}</th></tr>
              </thead>
              <tbody>
                {customers.map(c => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.name}</td>
                    <td className="font-mono text-xs">{c.school_code || "—"}</td>
                    <td>{c.version || "—"}</td>
                    <td><LastSeen at={c.last_seen_at} dot /></td>
                    <td><LicenseBadge status={c.license_status} /></td>
                    <td>
                      <span className={`status-badge ${c.is_active ? "status-active" : "status-inactive"}`}>
                        {c.is_active ? t.active : t.inactive}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default function MonitoringPage() {
  const { token, ready } = useAuth()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label={t.loading} />
      </div>
    )
  }
  if (!token) return <LoginScreen />
  return (
    <AppShell title={t.title} subtitle={t.subtitle}>
      <MonitoringContent />
    </AppShell>
  )
}
