"use client"

import { KPICard } from "@/components/ui/kpi-card"
import { PageHeader } from "@/components/ui/page-header"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Cloud, Database, Gauge, Server, CheckCircle, XCircle, AlertTriangle, ClipboardList } from "lucide-react"
import { useIgaMetrics, useIgaHealthSummary } from "@/hooks/queries"
import { formatCurrency } from "@/lib/currency"
import { timeAgo } from "@/lib/time-ago"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "System Health", description: "Platform-wide monitoring and performance metrics",
    serverStatus: "Server Status", database: "Database", serverIdentity: "Server Identity",
    revenue30: "Revenue (30d)", expiring30: "Licenses Expiring (30d)",
    healthy: "Healthy", degraded: "Degraded", connected: "Connected", unhealthy: "Unhealthy",
    registered: "Registered", missing: "Missing",
    serversTitle: "Registered Servers", serversDesc: "All server identities across the platform",
    serverId: "Server ID", role: "Role", vps: "VPS", sync: "Sync", noServers: "No servers registered",
    summaryTitle: "Platform Summary", summaryDesc: "Aggregate platform metrics",
    totalSchools: "Total Schools", activeLicenses: "Active Licenses", expiring: "Expiring (30d)",
    totalRevenue: "Total Revenue", students: "Students", teachers: "Teachers", staff: "Staff",
    parents: "Parents", branches: "Branches",
    auditTitle: "Recent Audit Activity", auditDesc: "Latest 20 audit events across the platform",
    action: "Action", table: "Table", user: "User", time: "Time", noAudit: "No audit events",
    local: "Local", syncEnabled: "Sync enabled", syncDisabled: "Sync disabled",
  },
  am: {
    title: "የስርዓት ጤና", description: "በመድረኩ ሁሉ ክትትልና የአፈጻጸም መለኪያዎች",
    serverStatus: "የአገልጋይ ሁኔታ", database: "ዳታቤዝ", serverIdentity: "የአገልጋይ መለያ",
    revenue30: "ገቢ (30 ቀን)", expiring30: "በ30 ቀን የሚያልቁ ፍቃዶች",
    healthy: "ጤናማ", degraded: "የተቀነሰ", connected: "ተገናኝቷል", unhealthy: "ያልጤናማ",
    registered: "ተመዝግቧል", missing: "የለም",
    serversTitle: "የተመዘገቡ አገልጋዮች", serversDesc: "በመድረኩ ሁሉ ያሉ የአገልጋይ መለያዎች",
    serverId: "የአገልጋይ መለያ", role: "ሚና", vps: "VPS", sync: "ማመሳሰል", noServers: "የተመዘገበ አገልጋይ የለም",
    summaryTitle: "የመድረክ ማጠቃለያ", summaryDesc: "የመድረኩ ጥቅል መለኪያዎች",
    totalSchools: "ጠቅላላ ትምህርት ቤቶች", activeLicenses: "ንቁ ፍቃዶች", expiring: "በ30 ቀን የሚያልቁ",
    totalRevenue: "ጠቅላላ ገቢ", students: "ተማሪዎች", teachers: "መምህራን", staff: "ሰራተኞች",
    parents: "ወላጆች", branches: "ቅርንጫፎች",
    auditTitle: "የቅርብ ጊዜ ኦዲት እንቅስቃሴ", auditDesc: "በመድረኩ ሁሉ የቅርብ ጊዜ 20 የኦዲት ክስተቶች",
    action: "እርምጃ", table: "ሰንጠረዥ", user: "ተጠቃሚ", time: "ሰዓት", noAudit: "የኦዲት ክስተት የለም",
    local: "አካባቢያዊ", syncEnabled: "ማመሳሰል ነቅቷል", syncDisabled: "ማመሳሰል ተሰናክሏል",
  },
  om: {
    title: "Fayyaa Sirnaa", description: "Hordoffii fi madaallii raawwii poolatformaa guutuu",
    serverStatus: "Haala Seervaraa", database: "Kuusaa Deetaa", serverIdentity: "Eenyummaa Seervaraa",
    revenue30: "Galii (guyyaa 30)", expiring30: "Eeyyama Guyyaa 30 Keessatti Xumuraman",
    healthy: "Fayya qaba", degraded: "Hir'ateera", connected: "Walqunnamteera", unhealthy: "Fayya hin qabu",
    registered: "Galmaa'eera", missing: "Hin jiru",
    serversTitle: "Seervaroota Galmaa'an", serversDesc: "Eenyummaa seervaraa poolatformaa hunda",
    serverId: "Eenyummeessa Seervaraa", role: "Gahee", vps: "VPS", sync: "Wal-simsiisuu", noServers: "Seervarri galmaa'e hin jiru",
    summaryTitle: "Cuunfaa Poolatformaa", summaryDesc: "Madaallii poolatformaa walitti qabame",
    totalSchools: "Manneen Barnootaa Waliigalaa", activeLicenses: "Eeyyama Hojii Irra Jiran", expiring: "Guyyaa 30 Keessatti Xumuraman",
    totalRevenue: "Galii Waliigalaa", students: "Barattoota", teachers: "Barsitoota", staff: "Hojjettoota",
    parents: "Maatii", branches: "Dameewwan",
    auditTitle: "Sochii Odiitii Dhihoo", auditDesc: "Taatteewwan odiitii 20 dhihoo poolatformaa hunda keessatti",
    action: "Gocha", table: "Gabatee", user: "Fayyadamaa", time: "Yeroo", noAudit: "Taatteen odiitii hin jiru",
    local: "Naannoo", syncEnabled: "Wal-simsiisuun banameera", syncDisabled: "Wal-simsiisuun cufameera",
  },
  ti: {
    title: "ጥዕና ስርዓን", description: "ብዘሎ መድረኽ ዝሽፍን ክትትልን መለክዒታት ኣፈጻጽማን",
    serverStatus: "ኩነታት ኣገልጋይ", database: "ዳታቤዝ", serverIdentity: "መንነት ኣገልጋይ",
    revenue30: "ኣታዊ (30 መዓልቲ)", expiring30: "ተወዲኡ ዝኸይድ ፍቓዳት (30 መዓልቲ)",
    healthy: "ጥዑይ", degraded: "ዝተጎድአ", connected: "ተኣሳሲሉ", unhealthy: "ዘይጥዑይ",
    registered: "ተመዝጊቡ", missing: "የለን",
    serversTitle: "ተመዝጊቦም ዘለዉ ኣገልጋያት", serversDesc: "ኣብ ብዘሎ መድረኽ ዘለዉ ኩሎም መንነታት ኣገልጋያት",
    serverId: "መለለዪ ኣገልጋይ", role: "ግደ", vps: "VPS", sync: "ምስምማዕ", noServers: "ተመዝጊቦም ዘለዉ ኣገልጋያት የለዉን",
    summaryTitle: "ጥሪት መድረኽ", summaryDesc: "ኣጠቃልላይ መለክዒታት መድረኽ",
    totalSchools: "ጠቕላላ ኣብያተ ትምህርቲ", activeLicenses: "ንጡፋት ፍቓዳት", expiring: "ዝውድኡ (30 መዓልቲ)",
    totalRevenue: "ጠቕላላ ኣታዊ", students: "ተማሃሮ", teachers: "መማህራን", staff: "ሰራሕተኛታት",
    parents: "ወለዲ", branches: "ጨናፍር",
    auditTitle: "ናይ ቀረባ ኦዲት ንጥፈት", auditDesc: "ኣብ ብዘሎ መድረኽ እቶም ናይ መወዳእታ 20 ኦዲት ፍጻመታት",
    action: "ተግባር", table: "ሰደቓ", user: "ተጠቃሚ", time: "ግዜ", noAudit: "ኦዲት ፍጻመታት የለዉን",
    local: "ኣካቢያዊ", syncEnabled: "ምስምማዕ ተኸፊቱ", syncDisabled: "ምስምማዕ ተዓጽዩ",
  },
}

export default function SuperAdminMonitoring() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: metrics, isLoading: metricsLoading } = useIgaMetrics()
  const { data: health, isLoading: healthLoading } = useIgaHealthSummary()

  if (metricsLoading || healthLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.title} description={t.description} />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {[...Array(5)].map((_, i) => <div key={i} className="h-28 rounded-xl bg-muted/40 animate-pulse" />)}
        </div>
        <div className="h-64 rounded-xl bg-muted/40 animate-pulse" />
      </div>
    )
  }

  const s = (metrics as any)?.summary || {}
  const f = (metrics as any)?.finance || {}
  const u = (metrics as any)?.users || {}
  const servers = (health as any)?.servers || []
  const healthy = health?.status === "healthy"
  const expiring = s.expiring_within_30d || 0

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <KPICard
          title={t.serverStatus}
          value={healthy ? t.healthy : t.degraded}
          icon={Server}
          iconColor={healthy ? "text-emerald-600" : "text-amber-600"}
        />
        <KPICard
          title={t.database}
          value={health?.checks?.database === "healthy" ? t.connected : t.unhealthy}
          icon={Database}
          iconColor={health?.checks?.database === "healthy" ? "text-emerald-600" : "text-red-600 dark:text-red-400"}
        />
        <KPICard
          title={t.serverIdentity}
          value={health?.checks?.server_identity === "healthy" ? t.registered : t.missing}
          icon={Cloud}
          iconColor={health?.checks?.server_identity === "healthy" ? "text-emerald-600" : "text-red-600 dark:text-red-400"}
        />
        <KPICard title={t.revenue30} value={formatCurrency(f.revenue_last_30d || 0)} icon={Gauge} />
        <KPICard
          title={t.expiring30}
          value={expiring}
          icon={AlertTriangle}
          iconColor={expiring > 0 ? "text-amber-600" : "text-emerald-600"}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t.serversTitle}</CardTitle>
            <CardDescription>{t.serversDesc}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{t.serverId}</th>
                  <th className="px-4 py-3 font-medium">{t.role}</th>
                  <th className="px-4 py-3 font-medium">{t.vps}</th>
                  <th className="px-4 py-3 font-medium">{t.sync}</th>
                </tr>
              </thead>
              <tbody>
                {servers.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">{t.noServers}</td></tr>
                )}
                {servers.map((sv: any, i: number) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3 font-mono text-xs font-medium">{sv.server_id?.slice(0, 12)}…</td>
                    <td className="px-4 py-3"><TokenBadge variant="info">{sv.role || "—"}</TokenBadge></td>
                    <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{sv.vps_url || t.local}</td>
                    <td className="px-4 py-3">
                      {sv.sync_enabled
                        ? <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-label={t.syncEnabled} />
                        : <XCircle className="h-4 w-4 text-muted-foreground" aria-label={t.syncDisabled} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t.summaryTitle}</CardTitle>
            <CardDescription>{t.summaryDesc}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <tbody>
                {[
                  { name: t.totalSchools, value: String(s.total_schools || 0) },
                  { name: t.activeLicenses, value: String(s.active_licenses || 0) },
                  { name: t.expiring, value: String(expiring), warn: expiring > 0 },
                  { name: t.totalRevenue, value: formatCurrency(f.total_revenue || 0) },
                  { name: t.students, value: String(u.students || 0) },
                  { name: t.teachers, value: String(u.teachers || 0) },
                  { name: t.staff, value: String(u.staff || 0) },
                  { name: t.parents, value: String(u.parents || 0) },
                  { name: t.branches, value: String(u.branches || 0) },
                ].map((m, i) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="px-4 py-3 font-medium">{m.name}</td>
                    <td className={`px-4 py-3 text-right font-mono text-xs tabular-nums ${m.warn ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                      {m.warn && <AlertTriangle className="mr-1 inline h-3 w-3" aria-hidden="true" />}
                      {m.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" /> {t.auditTitle}
          </CardTitle>
          <CardDescription>{t.auditDesc}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-4 py-3 font-medium">{t.action}</th>
                <th className="px-4 py-3 font-medium">{t.table}</th>
                <th className="px-4 py-3 font-medium">{t.user}</th>
                <th className="px-4 py-3 font-medium">{t.time}</th>
              </tr>
            </thead>
            <tbody>
              {(metrics?.activity?.recent_audit || []).length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">{t.noAudit}</td></tr>
              )}
              {(metrics?.activity?.recent_audit || []).map((a: any, i: number) => (
                <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="px-4 py-3"><TokenBadge variant="neutral" mono>{a.action || "—"}</TokenBadge></td>
                  <td className="px-4 py-3 font-mono text-xs">{a.table_name || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{a.user_id?.slice(0, 8) || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap" title={a.created_at ? new Date(a.created_at).toLocaleString() : undefined}>
                    {timeAgo(a.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
