"use client"

import { maskLicenseKey } from "../../../lib/mask";
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Building2, Key, Wifi } from "lucide-react"
import { AppShell } from "../../components/AppShell"
import { LoginScreen } from "../../components/LoginScreen"
import { LicenseBadge } from "../../components/FleetStatus"
import { useAuth } from "../../hooks/useAuth"
import { useToast } from "../../components/Toast"
import { pick, useLang } from "@/lib/i18n"

interface Customer {
  id: number
  name: string
  domain: string
  email: string
  phone: string
  school_code: string
  school_type: string
  country: string
  city: string
  address: string
  notes: string
  version: string
  is_active: boolean
  created_at: string
}

interface License {
  id: number
  license_key: string
  license_type: string
  plan: string
  seats: number
  status: string
  // Derived by the Control Center: a stored "active" row past its expiry is
  // expired. Use it for display so this card agrees with the schools table.
  effective_status: string
  expires_at: string
  issued_at: string
  activated_at: string
}

interface Heartbeat {
  id: number
  customer_id: number
  version: string
  recorded_at: string
}

const COPY = {
  en: {
    title: "School Details", subtitle: "Identity, licenses, and activity",
    notFound: "School not found", notFoundBody: "It may have been deleted.",
    notFoundDesc: "This school may have been deleted or the link is incorrect.", loading: "Loading",
    back: "Back to Schools", active: "Active", inactive: "Inactive",
    identity: "School Identity & Contact", domain: "Domain", email: "Email", phone: "Phone",
    location: "Location", address: "Address", reportedVersion: "Reported version",
    registered: "Registered", notes: "Notes", licences: "Licenses",
    noLicences: "No licenses assigned to this school.", seats: "seats", expires: "expires",
    heartbeats: "Recent Heartbeats", noHeartbeats: "No heartbeats",
    noHeartbeatsDesc: "The school ERP reports a heartbeat after installation and periodically while online.",
    time: "Time", version: "Version",
  },
  am: {
    title: "የትምህርት ቤት ዝርዝር", subtitle: "መለያ፣ ፍቃዶችና እንቅስቃሴ",
    notFound: "ትምህርት ቤቱ አልተገኘም", notFoundBody: "ሰርዞ ሊሆን ይችላል።",
    notFoundDesc: "ይህ ትምህርት ቤት ሰርዞ ሊሆን ወይም አገናኙ የተሳሳተ ሊሆን ይችላል።", loading: "በመጫን ላይ",
    back: "ወደ ትምህርት ቤቶች ተመለስ", active: "ንቁ", inactive: "ያልነቃ",
    identity: "የትምህርት ቤት መለያና ግንኙነት", domain: "ዶሜይን", email: "ኢሜይል", phone: "ስልክ",
    location: "አካባቢ", address: "አድራሻ", reportedVersion: "የተገለጸ ስሪት",
    registered: "የተመዘገበበት", notes: "ማስታወሻ", licences: "ፍቃዶች",
    noLicences: "ለዚህ ትምህርት ቤት የተመደበ ፍቃድ የለም።", seats: "ወንበሮች", expires: "የሚያልቅበት",
    heartbeats: "የቅርብ ጊዜ ምቶች", noHeartbeats: "ምት የለም",
    noHeartbeatsDesc: "የትምህርት ቤቱ ERP ከመትከል በኋላና በመስመር ላይ እያለ በየጊዜው ምት ይልካል።",
    time: "ሰዓት", version: "ስሪት",
  },
  om: {
    title: "Bal'ina Mana Barnootaa", subtitle: "Eenyummaa, eeyyama fi sochii",
    notFound: "Mana barnootaa hin argamne", notFoundBody: "Haqamee ta'uu danda'a.",
    notFoundDesc: "Mana barnootaa kana haqamee ta'uu yookaan linki dogaa ta'uu danda'a.", loading: "Fe'aa jira",
    back: "Gara Manneen Barnootaa deebi'i", active: "Hojii irra", inactive: "Hojii irra hin jiru",
    identity: "Eenyummaa fi Quunnamtii Mana Barnootaa", domain: "Domeenii", email: "Imeelii", phone: "Bilbila",
    location: "Bakka", address: "Teessoo", reportedVersion: "Fooyya'insa gabaafame",
    registered: "Galmaa'e", notes: "Yaadannoo", licences: "Eeyyama",
    noLicences: "Mana barnootaa kanaaf eeyyamni ramadame hin jiru.", seats: "teessuma", expires: "dhumu",
    heartbeats: "Rukkutawwan Dhihoo", noHeartbeats: "Rukkutaan hin jiru",
    noHeartbeatsDesc: "ERP'n mana barnootaa erga dhaabbatee booda fi yeroo toora irra jiru rukkutaa ni erga.",
    time: "Yeroo", version: "Fooyya'insa",
  },
  ti: {
    title: "ዝርዝር ቤት ትምህርቲ", subtitle: "መንነት፣ ፍቓዳትን ንቅስቓስን",
    notFound: "ቤት ትምህርቲ ኣይተረኽበን", notFoundBody: "ክተወግድ ይኽእል እዩ።",
    notFoundDesc: "እዚ ቤት ትምህርቲ ክተወግድ ወይ እዚ ሊንክ ጌጋ ክኸውን ይኽእል እዩ።", loading: "ይጽዕን ኣሎ",
    back: "ናብ ኣብያተ ትምህርቲ ተመለስ", active: "ንጡፍ", inactive: "ንጡፍ ዘይኮነ",
    identity: "መንነትን ርክብን ቤት ትምህርቲ", domain: "ዶሜይን", email: "ኢመይል", phone: "ቴለፎን",
    location: "ቦታ", address: "ኣድራሻ", reportedVersion: "ዝተገለጸ ስሪት",
    registered: "ዝተመዝገበሉ", notes: "ማስታወሻ", licences: "ፍቓዳት",
    noLicences: "ነዚ ቤት ትምህርቲ ዝተመደበ ፍቓድ የለን።", seats: "ቦታታት", expires: "ዝውዳእ",
    heartbeats: "ናይ ቀረባ ግዜ ምትታት", noHeartbeats: "ምት የለን",
    noHeartbeatsDesc: "ናይ ቤት ትምህርቲ ERP ድሕሪ ምትካልን ኣብ መስመር እናሃለወ ብየይዱ ምት ይልእኽ።",
    time: "ሰዓት", version: "ስሪት",
  },
}

function SchoolDetailContent() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [licenses, setLicenses] = useState<License[]>([])
  const [heartbeats, setHeartbeats] = useState<Heartbeat[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    const [c, l, hb] = await Promise.all([
      apiFetch(`/customers/${id}`),
      apiFetch(`/licenses?customer_id=${id}&limit=50`),
      apiFetch(`/monitoring/heartbeats/${id}?limit=25`),
    ])
    if (c && !c.__error) setCustomer(c)
    else showToast({ type: "error", title: t.notFound, message: t.notFoundBody })
    if (l && !l.__error) setLicenses(Array.isArray(l) ? l : l.items || [])
    if (hb && !hb.__error) setHeartbeats(Array.isArray(hb) ? hb : [])
    setLoading(false)
  }, [apiFetch, id, showToast])

  useEffect(() => { load() }, [load])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-48" />
        <div className="skeleton h-32" />
      </div>
    )
  }

  if (!customer) {
    return (
      <div className="card">
        <div className="empty-state">
          <Building2 className="empty-state-icon" />
          <p className="empty-state-title">{t.notFound}</p>
          <p className="empty-state-desc">{t.notFoundDesc}</p>
          <Link href="/customers" className="btn btn-secondary">{t.back}</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/customers" className="mb-3 inline-flex items-center gap-2 text-body-sm text-slate-500 hover:text-brand-600 dark:text-slate-400">
          <ArrowLeft className="h-4 w-4" /> {t.back}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-h3">{customer.name}</h1>
            <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">
              <span className="font-mono">{customer.school_code || `#${customer.id}`}</span> · <span className="capitalize">{customer.school_type}</span>
            </p>
          </div>
          <span className={`status-badge ${customer.is_active ? "status-active" : "status-inactive"}`}>
            {customer.is_active ? t.active : t.inactive}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="card-header"><h2 className="text-h4">{t.identity}</h2></div>
          <div className="card-body">
            <dl className="space-y-3 text-body-sm">
              <DetailRow label={t.domain} value={customer.domain || "—"} mono />
              <DetailRow label={t.email} value={customer.email || "—"} />
              <DetailRow label={t.phone} value={customer.phone || "—"} />
              <DetailRow label={t.location} value={[customer.city, customer.country].filter(Boolean).join(", ") || "—"} />
              <DetailRow label={t.address} value={customer.address || "—"} />
              <DetailRow label={t.reportedVersion} value={customer.version || "—"} mono />
              <DetailRow label={t.registered} value={customer.created_at ? new Date(customer.created_at).toLocaleString() : "—"} />
              {customer.notes && <DetailRow label={t.notes} value={customer.notes} />}
            </dl>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="text-h4 flex items-center gap-2"><Key className="h-4 w-4 text-brand-600" /> {t.licences}</h2></div>
          <div className="card-body">
            {licenses.length === 0 ? (
              <p className="text-body-sm text-slate-500 dark:text-slate-400">{t.noLicences}</p>
            ) : (
              <ul className="space-y-3">
                {licenses.map(l => (
                  <li key={l.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/licenses/${l.id}`} className="break-all font-mono text-xs text-brand-600 hover:text-brand-700 dark:text-brand-400">
                        {maskLicenseKey(l.license_key)}
                      </Link>
                      <LicenseBadge status={l.effective_status || l.status} />
                    </div>
                    <p className="mt-2 text-caption text-slate-500 dark:text-slate-400">
                      {l.license_type} · {l.plan} · {l.seats} {t.seats} · {t.expires} {l.expires_at ? new Date(l.expires_at).toLocaleDateString() : "—"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="card-header"><h2 className="text-h4 flex items-center gap-2"><Wifi className="h-4 w-4 text-brand-600" /> {t.heartbeats}</h2></div>
        {heartbeats.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">{t.noHeartbeats}</p>
            <p className="empty-state-desc">{t.noHeartbeatsDesc}</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead><tr><th>{t.time}</th><th>{t.version}</th></tr></thead>
              <tbody>
                {heartbeats.map(hb => (
                  <tr key={hb.id}>
                    <td>{new Date(hb.recorded_at).toLocaleString()}</td>
                    <td className="font-mono text-xs">v{hb.version || "—"}</td>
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

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={`text-right break-words text-slate-900 dark:text-white ${mono ? "font-mono text-xs" : ""}`}>{value}</dd>
    </div>
  )
}

export default function SchoolDetailPage() {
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
      <SchoolDetailContent />
    </AppShell>
  )
}
