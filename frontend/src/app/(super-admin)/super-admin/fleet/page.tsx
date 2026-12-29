"use client"

import { PageHeader } from "@/components/ui/page-header"
import { KPICard } from "@/components/ui/kpi-card"
import { TokenBadge } from "@/components/ui/token-badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { usePlatformFleetHealth } from "@/hooks/queries"
import { Server, Wifi, WifiOff, ShieldAlert, Building2, RefreshCw, Activity, KeyRound } from "lucide-react"
import { timeAgo } from "@/lib/time-ago"
import { useState } from "react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    online: "Online", silentFor: "{hours}h silent", neverReported: "Never reported", offline: "Offline",
    title: "School Fleet Health",
    description: "Live telemetry from every school server — heartbeats, versions, and security signals",
    refresh: "Refresh",
    totalSchools: "Total Schools", onlineNow: "Online Now", silentOver24: "Silent >24h",
    securityEvents: "Security Events (24h)",
    perSchool: "Per-School Telemetry",
    filterPlaceholder: "Filter by name or code…",
    filterAria: "Filter schools",
    telemetryDesc: "Online = heartbeat within 2 reporting intervals. Security events = failed logins / MFA failures in the last 24h. CPU and Backup come from the school's heartbeat telemetry — a dash means that server has not reported yet, never simulated.",
    noMatch: "No schools match the filter.",
    colSchool: "School", colHeartbeat: "Heartbeat", colLastSeen: "Last Seen",
    colVersion: "Version", colLicense: "License", colCpu: "CPU", colBackup: "Backup",
    colActiveUsers: "Active Users", colSecurity24: "Security 24h",
    noCpuTitle: "This school's server has not reported CPU telemetry yet",
    cpuSamplesTitle: "Recent CPU samples (oldest → newest)",
    noBackupTitle: "No backup telemetry received yet",
    healthy: "Healthy", staleFailed: "Stale/Failed",
  },
  am: {
    online: "ኦንላይን", silentFor: "{hours}ሰ ዝም", neverReported: "በጭራሽ አልዘገበም", offline: "ከመስመር ውጭ",
    title: "የትምህርት ቤቶች መርከቦች ጤና",
    description: "ከእያንዳንዱ የትምህርት ቤት አገልጋይ የቀጥታ ቴሌሜትሪ — የሕይወት ምልክቶች፣ ስሪቶች እና የደህንነት ምልክቶች",
    refresh: "አድስ",
    totalSchools: "ጠቅላላ ትምህርት ቤቶች", onlineNow: "አሁን ኦንላይን", silentOver24: "ከ24ሰ በላይ ዝም",
    securityEvents: "የደህንነት ክስተቶች (24ሰ)",
    perSchool: "የእያንዳንዱ ትምህርት ቤት ቴሌሜትሪ",
    filterPlaceholder: "በስም ወይም በኮድ ማጣሪያ…",
    filterAria: "ትምህርት ቤቶችን አጣራ",
    telemetryDesc: "ኦንላይን = በ2 የሪፖርት ክፍተቶች ውስጥ የሕይወት ምልክት። የደህንነት ክስተቶች = ባለፉት 24ሰ የተሳናፉ መግቢያዎች / የMFA ውድቀቶች። CPU እና ምትኬ ከትምህርት ቤቱ የሕይወት ምልክት ቴሌሜትሪ ይመጣሉ — ሰረዝ ማለት አገልጋዩ እስካሁን አልዘገበም ማለት ነው፣ በፍጹም የተመሰለ አይደለም።",
    noMatch: "ከማጣሪያው ጋር የሚዛመድ ትምህርት ቤት የለም።",
    colSchool: "ትምህርት ቤት", colHeartbeat: "የሕይወት ምልክት", colLastSeen: "መጨረሻ የታየበት",
    colVersion: "ስሪት", colLicense: "ፈቃድ", colCpu: "CPU", colBackup: "ምትኬ",
    colActiveUsers: "ንቁ ተጠቃሚዎች", colSecurity24: "ደህንነት 24ሰ",
    noCpuTitle: "የዚህ ትምህርት ቤት አገልጋይ እስካሁን የCPU ቴሌሜትሪ አልዘገበም",
    cpuSamplesTitle: "የቅርብ CPU ናሙናዎች (ጊዜው ያለፈ → አዲስ)",
    noBackupTitle: "እስካሁን የምትኬ ቴሌሜትሪ አልተቀበልንም",
    healthy: "ጤናማ", staleFailed: "ያበላሸ/አልተሳካም",
  },
  om: {
    online: "Onlaayinii", silentFor: "{hours}h cal-edhaa", neverReported: "Gonkumaa hin gabaasne", offline: "Intarneetii ala",
    title: "Fayyaa Fleetii Manneen Barumsaa",
    description: "Teleemeetirii kallattii serverii mana barumsaa hunda irraa — mallattoo lubbuu, versionii fi mallattoo nageenyaa",
    refresh: "Haaromsi",
    totalSchools: "Waliigala Manneen Barumsaa", onlineNow: "Amma Onlaayinii", silentOver24: "Cal-edhaa >24h",
    securityEvents: "Taateewwan Nageenyaa (24h)",
    perSchool: "Teleemeetirii Mana Barumsaa tokko tokkoo",
    filterPlaceholder: "Maqaa yookaan koodiin filtarii…",
    filterAria: "Mana barumsaa filtarii",
    telemetryDesc: "Onlaayinii = mallattoo lubbuu keessatti yeroo gabaasaa 2 keessatti. Taateewwan nageenyaa = seenaa dhiibame / MFA dhiibame sa'aatii 24 darban keessatti. CPU fi Kuusaa dabalataa teleeemeetirii mallattoo lubbuu mana barumsaa irraa dhufu — tuqaa jechuun serverichi ammaaf hin gabaasne jechuudha, gonkumaa fakkaatee hin taane.",
    noMatch: "Mana barumsaa filtarii waliin wal gitu hin jiru.",
    colSchool: "Mana Barumsaa", colHeartbeat: "Mallattoo Lubbuu", colLastSeen: "Yeroo Dhumaa Ilaalame",
    colVersion: "Versionii", colLicense: "Eeyyama", colCpu: "CPU", colBackup: "Kuusaa Dabalataa",
    colActiveUsers: "Fayyadamtoota Socho'an", colSecurity24: "Nageenya 24h",
    noCpuTitle: "Serveriin mana barumsaa kanaa ammaaf teleeemeetirii CPU hin gabaasne",
    cpuSamplesTitle: "Sampilii CPU dhihoo (moofaa → haaraa)",
    noBackupTitle: "Teleemeetirii kuusaa dabalataa ammaaf hin argamne",
    healthy: "Fayyaa", staleFailed: "Dulloome/Hin Milkoofne",
  },
  ti: {
    online: "ኦንላይን", silentFor: "{hours}ሰ ዝም", neverReported: "ፈጺሙ ኣይተሓበረን", offline: "ካብ መስመር ወጻኢ",
    title: "ጥዕና ፍሊት ኣብያተ ትምህርቲ",
    description: "ቀጥታ ቴለሜትሪ ካብ ኩሉ ኣገልጋይ ቤት ትምህርቲ — ምትንፋስ ልቢ፣ ስሪታትን ምልክታት ድሕንነትን",
    refresh: "ኣሓድስ",
    totalSchools: "ጠቅላላ ኣብያተ ትምህርቲ", onlineNow: "ሕጂ ኦንላይን", silentOver24: "ልዕሊ 24ሰ ዝም",
    securityEvents: "ፍጻመታት ድሕንነት (24ሰ)",
    perSchool: "ቴለሜትሪ ንሓደ ሓደ ቤት ትምህርቲ",
    filterPlaceholder: "ብስም ወይ ብኮድ ኣጻርይ…",
    filterAria: "ኣብያተ ትምህርቲ ኣጻርይ",
    telemetryDesc: "ኦንላይን = ምትንፋስ ልቢ ኣብ ውሽጢ 2 ናይ ሓበሬታ ክፍተታት። ፍጻመታት ድሕንነት = ኣብ ዝሓለፈ 24ሰ ዝፈሸሉ ኣታዊያት / ውድቐታት MFA። CPU ንቅዳሕን ካብ ቴለሜትሪ ምትንፋስ ልቢ ቤት ትምህርቲ ይመጹ — ሰረዝ ማለት እቲ ኣገልጋይ ክሳብ ሕጂ ኣይተሓበረን ማለት እዩ፣ ፈጺሙ ዝተመሰለ ኣይኮነን።",
    noMatch: "ምስቲ መጻርዪ ዝሰማማዕ ቤት ትምህርቲ የለን።",
    colSchool: "ቤት ትምህርቲ", colHeartbeat: "ምትንፋስ ልቢ", colLastSeen: "መወዳእታ ዝተራእየሉ",
    colVersion: "ስሪት", colLicense: "ፈቃድ", colCpu: "CPU", colBackup: "ቅዳሕ",
    colActiveUsers: "ንጡፋት ተጠቀምቲ", colSecurity24: "ድሕንነት 24ሰ",
    noCpuTitle: "ኣገልጋይ እዛ ቤት ትምህርቲ እዚኣ ክሳብ ሕጂ ቴለሜትሪ CPU ኣይተሓበረን",
    cpuSamplesTitle: "ናይ ቀረባ ኣብነታት CPU (ነዊሕ ዝጸንሐ → ሓድሽ)",
    noBackupTitle: "ክሳብ ሕጂ ቴለሜትሪ ቅዳሕ ኣይተቐበልናን",
    healthy: "ጥዑይ", staleFailed: "ዝኣረገ/ዝፈሸለ",
  },
}

function CpuSparkline({ history, cpu }: { history: { cpu_percent: number | null }[]; cpu: number | null }) {
  const samples = history.filter((h) => h.cpu_percent != null).map((h) => h.cpu_percent as number)
  if (samples.length < 2) return null
  const W = 72
  const H = 20
  const min = Math.min(...samples, 0)
  const max = Math.max(...samples, 100)
  const pts = samples
    .map((v, i) => {
      const x = (i / (samples.length - 1)) * W
      const y = H - ((v - min) / (max - min)) * H
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")
  const color = (cpu ?? samples[samples.length - 1]) >= 80 ? "text-destructive" : (cpu ?? samples[samples.length - 1]) >= 60 ? "text-amber-500" : "text-emerald-500"
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={`inline-block ${color}`} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export default function SuperAdminFleet() {
  const { data, isLoading, refetch, isFetching } = usePlatformFleetHealth()
  const [search, setSearch] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const fleet = (data as any)?.schools ?? []
  const summary = (data as any)?.summary
  const filtered = fleet.filter((s: any) =>
    !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.code.toLowerCase().includes(search.toLowerCase())
  )

  const statusMeta = (s: any) => {
    if (s.online) return { label: t.online, variant: "success" as const, icon: Wifi }
    if (s.offline_for_hours != null && s.offline_for_hours <= 24)
      return { label: t.silentFor.replace("{hours}", String(s.offline_for_hours)), variant: "warning" as const, icon: Activity }
    return { label: s.offline_for_hours == null ? t.neverReported : t.offline, variant: "destructive" as const, icon: WifiOff }
  }

  const licenseMeta = (s: any) => {
    const st = (s.license_status || "").toLowerCase()
    if (st === "active") return { variant: "success" as const }
    if (!st) return { variant: "neutral" as const }
    if (st === "suspended" || st === "expired") return { variant: "destructive" as const }
    return { variant: "warning" as const }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4${isFetching ? " animate-spin" : ""}`} aria-hidden="true" /> {t.refresh}
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.totalSchools} value={summary?.total_schools ?? 0} icon={Building2} />
        <KPICard title={t.onlineNow} value={summary?.online ?? 0} icon={Wifi} iconColor="text-emerald-600" />
        <KPICard
          title={t.silentOver24}
          value={summary?.offline_over_24h ?? 0}
          icon={Server}
          iconColor={(summary?.offline_over_24h ?? 0) > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600"}
        />
        <KPICard
          title={t.securityEvents}
          value={summary?.security_events_24h ?? 0}
          icon={ShieldAlert}
          iconColor={(summary?.security_events_24h ?? 0) > 0 ? "text-amber-600" : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-lg">
            <span>{t.perSchool}</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.filterPlaceholder}
              className="h-9 w-56 rounded-md border border-input bg-background px-3 text-sm"
              aria-label={t.filterAria}
            />
          </CardTitle>
          <CardDescription>
            {t.telemetryDesc}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><Server className="h-6 w-6 animate-pulse text-muted-foreground" aria-hidden="true" /></div>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t.noMatch}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{t.colSchool}</th>
                  <th className="px-4 py-3 font-medium">{t.colHeartbeat}</th>
                  <th className="px-4 py-3 font-medium">{t.colLastSeen}</th>
                  <th className="px-4 py-3 font-medium">{t.colVersion}</th>
                  <th className="px-4 py-3 font-medium">{t.colLicense}</th>
                  <th className="px-4 py-3 text-right font-medium">{t.colCpu}</th>
                  <th className="px-4 py-3 font-medium">{t.colBackup}</th>
                  <th className="px-4 py-3 text-right font-medium">{t.colActiveUsers}</th>
                  <th className="px-4 py-3 text-right font-medium">{t.colSecurity24}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s: any) => {
                  const m = statusMeta(s)
                  const Icon = m.icon
                  return (
                    <tr key={s.id} className="border-b last:border-0 hover:bg-muted/50">
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-medium">{s.name}</p>
                          <p className="font-mono text-xs text-muted-foreground">{s.code}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <TokenBadge variant={m.variant}>
                          <Icon className="h-3 w-3" aria-hidden="true" /> {m.label}
                        </TokenBadge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap" title={s.last_seen ? new Date(s.last_seen).toLocaleString() : undefined}>
                        {timeAgo(s.last_seen)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{s.last_version || "—"}</td>
                      <td className="px-4 py-3">
                        {s.license_status ? (
                          <TokenBadge variant={licenseMeta(s).variant}>
                            <KeyRound className="h-3 w-3" aria-hidden="true" /> {s.license_status}
                          </TokenBadge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="flex items-center justify-end gap-2">
                          {s.cpu_percent != null ? (
                            <TokenBadge variant={s.cpu_percent >= 80 ? "destructive" : s.cpu_percent >= 60 ? "warning" : "success"}>
                              {s.cpu_percent}%
                            </TokenBadge>
                          ) : (
                            <span className="text-muted-foreground" title={t.noCpuTitle}>—</span>
                          )}
                          {s.cpu_history?.length > 1 ? (
                            <span title={t.cpuSamplesTitle}>
                              <CpuSparkline history={s.cpu_history} cpu={s.cpu_percent} />
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {s.backup_healthy == null ? (
                          <span className="text-muted-foreground" title={t.noBackupTitle}>—</span>
                        ) : s.backup_healthy ? (
                          <TokenBadge variant="success">{t.healthy}</TokenBadge>
                        ) : (
                          <TokenBadge variant="destructive">{t.staleFailed}</TokenBadge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{s.active_users}</td>
                      <td className="px-4 py-3 text-right">
                        {s.security_events_24h > 0 ? (
                          <TokenBadge variant="destructive">{s.security_events_24h}</TokenBadge>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
