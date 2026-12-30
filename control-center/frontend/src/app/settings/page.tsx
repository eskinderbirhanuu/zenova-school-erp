"use client"

import { useCallback, useEffect, useState } from "react"
import { Settings, ShieldCheck } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { useAuth } from "../hooks/useAuth"
import { SURFACES, THEMES, useTheme } from "../hooks/useTheme"
import { useToast } from "../components/Toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Settings", subtitle: "Configuration and audit log",
    heading2: "Configuration, appearance, and administrative audit log",
    loadFailed: "Could not load audit log", checkServer: "Check the Control Center server.",
    configuration: "Configuration", apiBase: "API base URL", theme: "Theme",
    themeNote: "Telegram-style themes, persisted per browser (cc_theme)",
    dark: "Dark", light: "Light",
    surface: "Surface style", surfaceNote: "Depth/appearance axis — composes with any color theme (cc_surface)",
    session: "Session", sessionNote: "Bearer token (cc_token) with automatic 401 sign-out",
    active: "Active", account: "Administrator Account", administrator: "Administrator",
    roleNote: "Role and permission management is enforced by the backend on every endpoint (see the permission matrix in docs/). Account management UI is not part of the current architecture.",
    auditLog: "Administrative Audit Log", noEvents: "No audit events yet",
    noEventsDesc: "School and license state changes are recorded here, newest first.",
    time: "Time", actor: "Actor", action: "Action", entity: "Entity", detail: "Detail",
    loading: "Loading", colorTheme: "Color theme", superAdmin: "super admin",
  },
  am: {
    title: "ቅንብሮች", subtitle: "ውቅርና የኦዲት መዝገብ",
    heading2: "ውቅር፣ አቀራረብና የአስተዳደር ኦዲት መዝገብ",
    loadFailed: "የኦዲት መዝገቡን መጫን አልተቻለም", checkServer: "የቁጥጥር ማዕከል አገልጋዩን ያረጋግጡ።",
    configuration: "ውቅር", apiBase: "የ API መሠረት አድራሻ", theme: "ገጽታ",
    themeNote: "የቴሌግራም ዓይነት ገጽታዎች፤ በአሳሽ ይቀመጣሉ (cc_theme)",
    dark: "ጨለማ", light: "ብርሃን",
    surface: "የገጽ ዘይቤ", surfaceNote: "የጥልቀት/አቀራረብ ዘንግ — ከማንኛውም ገጽታ ጋር ይሰራል (cc_surface)",
    session: "ክፍለ ጊዜ", sessionNote: "Bearer ቶከን (cc_token) ከራስ-ሰር የ401 ውጣት ጋር",
    active: "ንቁ", account: "የአስተዳዳሪ መለያ", administrator: "አስተዳዳሪ",
    roleNote: "የሚናና ፈቃድ አስተዳደር በእያንዳንዱ የ API ነጥብ ላይ በባክኤንድ ይገደባል። የመለያ አስተዳደር ገጽ በአሁኑ አርክቴክቸር አልተካተተም።",
    auditLog: "የአስተዳደር ኦዲት መዝገብ", noEvents: "እስካሁን የኦዲት ክስተት የለም",
    noEventsDesc: "የትምህርት ቤትና የፍቃድ ሁኔታ ለውጦች እዚህ ይመዘገባሉ፤ አዲሱ መጀመሪያ።",
    time: "ሰዓት", actor: "ፈጻሚ", action: "እርምጃ", entity: "አካል", detail: "ዝርዝር",
    loading: "በመጫን ላይ", colorTheme: "የቀለም ገጽታ", superAdmin: "ሱፐር አድሚን",
  },
  om: {
    title: "Qindaa'ina", subtitle: "Qindaa'ina fi galmee odiitii",
    heading2: "Qindaa'ina, mul'ata fi galmee odiitii bulchiinsaa",
    loadFailed: "Galmee odiitii fe'uu hin dandeenye", checkServer: "Seervara giddu-gala to'annoo ilaalaa.",
    configuration: "Qindaa'ina", apiBase: "Teessoo bu'uuraa API", theme: "Bifa",
    themeNote: "Bifoota akka Telegram, browseriin tokkoon tokkoon ni olkaa'amu (cc_theme)",
    dark: "Dukkana", light: "Ifa",
    surface: "Bifa fuulaa", surfaceNote: "Axxisii gadi-fagoo/mul'ataa — bifa halluu kamiin waliin hojjeta (cc_surface)",
    session: "Yeroo", sessionNote: "Token Bearer (cc_token) ba'uu 401 ofiin waliin",
    active: "Hojii irra", account: "Herrega Bulchaa", administrator: "Bulchaa",
    roleNote: "Bulchiinsi gahee fi eeyyamaa endpoint hunda irratti backendiin ni raawwatama. Fuulli bulchiinsa herregaa arsiteekchara ammaa keessa hin jiru.",
    auditLog: "Galmee Odiitii Bulchiinsaa", noEvents: "Ammaaf taateen odiitii hin jiru",
    noEventsDesc: "Jijjiiramni haala mana barnootaa fi eeyyamaa asitti galmeeffama, haaraan dursa.",
    time: "Yeroo", actor: "Raawwataa", action: "Gocha", entity: "Qaama", detail: "Bal'ina",
    loading: "Fe'aa jira", colorTheme: "Bifa Halluu", superAdmin: "bulchaa ol'aanaa",
  },

  ti: {
    title: "ቅንብራት", subtitle: "ውቅርን መዝገብ ኦዲትን",
    heading2: "ውቅር፣ ኣቀራርባን ናይ ኣስተዳደር መዝገብ ኦዲትን",
    loadFailed: "መዝገብ ኦዲት ክጽዕን ኣይተኻእለን", checkServer: "ኣገልጋሊ ማእከል ቁጥጥር ኣረጋግጹ።",
    configuration: "ውቅር", apiBase: "መሰረታዊ URL ናይ API", theme: "ገጽታ",
    themeNote: "ከም ቴሌግራም ዝኣክሉ ገጽታታት፣ በበይነ ኣሳሽ ይዕቀቡ (cc_theme)",
    dark: "ጸልማት", light: "ብርሃን",
    surface: "ዓይነት ንጣፍ", surfaceNote: "ኣክሲስ ጥልቀት/ኣቀራርባ — ምስ ክንዲ ቀለም ገጽታ ይሰርሕ (cc_surface)",
    session: "ክፍለ-ግዜ", sessionNote: "Bearer ቶከን (cc_token) ምስ ራስ-ሰር 401 ምውጻእ",
    active: "ንቑሕ", account: "ኣካውንት ኣስተዳዳሪ", administrator: "ኣስተዳዳሪ",
    roleNote: "ኣስተዳደር ድርሻን ፍቓድን ኣብ ነፍሲ ወከፍ ነጥቢ ባክኤንድ ይትግበር። ናይ ኣካውንት ኣስተዳደር ገጽ ኣብ ህሉው ኣርክቴክቸር ኣልተኻተተን።",
    auditLog: "መዝገብ ኦዲት ኣስተዳደር", noEvents: "ክሳብ ሕጂ ክስተት ኦዲት የለን",
    noEventsDesc: "ለውጥታት ኩነታት ቤት ትምህርቲን ፍቓድን ኣብዚ ይመዝገቡ፣ ዝሓደሱ ቀዳማይ።",
    time: "ሰዓት", actor: "ፈጻሚ", action: "ተግባር", entity: "ኣካል", detail: "ዝርዝር",
    loading: "ይጽዕን", colorTheme: "ቀለም ገጽታ", superAdmin: "ሱፐር ኣድሚን",
  },
}

interface AuditEvent {
  id: number
  actor: string
  action: string
  entity_type: string
  entity_id: number
  detail: string
  ip: string
  created_at: string
}

function SettingsContent() {
  const [lang] = useLang()
  const tx = pick(COPY, lang)
  const { apiFetch, apiBase } = useAuth()
  const { showToast } = useToast()
  const { theme, setTheme, surface, setSurface } = useTheme()
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await apiFetch("/licenses/audit?limit=50")
    if (res && !res.__error) setAudit(res.events || [])
    else showToast({ type: "error", title: tx.loadFailed, message: tx.checkServer })
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h3">{tx.title}</h1>
        <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{tx.heading2}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="card-header"><h2 className="text-h4">{tx.configuration}</h2></div>
          <div className="card-body space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-body-sm font-medium text-slate-900 dark:text-white">{tx.apiBase}</p>
                <p className="font-mono text-caption text-slate-500 dark:text-slate-400">{apiBase}</p>
              </div>
              <span className="badge badge-neutral">NEXT_PUBLIC_API_URL</span>
            </div>
            <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
              <p className="text-body-sm font-medium text-slate-900 dark:text-white">{tx.theme}</p>
              <p className="text-caption text-slate-500 dark:text-slate-400">{tx.themeNote}</p>
              <div role="radiogroup" aria-label={tx.colorTheme} className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {THEMES.map((t) => {
                  const active = theme === t.id
                  return (
                    <button
                      key={t.id}
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTheme(t.id)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors
                        ${active
                          ? "border-brand-500 ring-2 ring-brand-500/30 text-slate-900 dark:text-white"
                          : "border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600"}
                      `}
                    >
                      <span
                        aria-hidden="true"
                        className="h-7 w-7 shrink-0 rounded-full border border-black/10 shadow-sm"
                        style={{ background: t.swatch }}
                      />
                      <span className="min-w-0">
                        <span className="block truncate">{t.name}</span>
                        <span className="block text-caption font-normal text-slate-500 dark:text-slate-400">
                          {t.mode === "dark" ? tx.dark : tx.light}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
              <p className="text-body-sm font-medium text-slate-900 dark:text-white">{tx.surface}</p>
              <p className="text-caption text-slate-500 dark:text-slate-400">{tx.surfaceNote}</p>
              <div role="radiogroup" aria-label={tx.surface} className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SURFACES.map((s) => {
                  const active = surface === s.id
                  return (
                    <button
                      key={s.id}
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSurface(s.id)}
                      className={`rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors
                        ${active
                          ? "border-brand-500 ring-2 ring-brand-500/30 text-slate-900 dark:text-white"
                          : "border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600"}
                      `}
                    >
                      <span className="block">{s.name}</span>
                      <span className="block text-caption font-normal text-slate-500 dark:text-slate-400">{s.description}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
              <div>
                <p className="text-body-sm font-medium text-slate-900 dark:text-white">{tx.session}</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">{tx.sessionNote}</p>
              </div>
              <span className="badge badge-success">{tx.active}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="text-h4">{tx.account}</h2></div>
          <div className="card-body space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-900/30">
                <ShieldCheck className="h-5 w-5 text-brand-700 dark:text-brand-300" />
              </div>
              <div>
                <p className="text-body-sm font-medium text-slate-900 dark:text-white">{tx.administrator}</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">admin@zenova.app · {tx.superAdmin}</p>
              </div>
            </div>
            <p className="text-caption text-slate-500 dark:text-slate-400">{tx.roleNote}</p>
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-h4 mb-3">{tx.auditLog}</h2>
        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8"><div className="skeleton h-24" /></div>
          ) : audit.length === 0 ? (
            <div className="empty-state">
              <ShieldCheck className="empty-state-icon" />
              <p className="empty-state-title">{tx.noEvents}</p>
              <p className="empty-state-desc">{tx.noEventsDesc}</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr><th>{tx.time}</th><th>{tx.actor}</th><th>{tx.action}</th><th>{tx.entity}</th><th>{tx.detail}</th></tr>
                </thead>
                <tbody>
                  {audit.map(e => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{e.created_at ? new Date(e.created_at).toLocaleString() : "—"}</td>
                      <td>{e.actor}</td>
                      <td><span className="font-mono text-xs">{e.action}</span></td>
                      <td>{e.entity_type} #{e.entity_id}</td>
                      <td className="max-w-xs break-words">{e.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SettingsPage() {
  const { token, ready } = useAuth()
  const [lang] = useLang()
  const tx = pick(COPY, lang)
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label={tx.loading} />
      </div>
    )
  }
  if (!token) return <LoginScreen />
  return (
    <AppShell title={tx.title} subtitle={tx.subtitle}>
      <SettingsContent />
    </AppShell>
  )
}
