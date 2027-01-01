"use client"

import { FormEvent, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { pick, useLang } from "@/lib/i18n"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"

const TEAMS = ["finance", "printing", "support", "operations", "sales", "developer", "director", "manager"]

/** Localised team names (en/am/om/ti). */
const TEAM_NAMES: Record<string, Record<string, string>> = {
  finance: { en: "Finance", am: "ፋይናንስ", om: "Faayinaansii", ti: "ፋይናንስ" },
  printing: { en: "Printing", am: "ህትመት", om: "Maxxansaa", ti: "ሕትመት" },
  support: { en: "Support", am: "ድጋፍ", om: "Deeggarsa", ti: "ደገፍ" },
  operations: { en: "Operations", am: "ክንውን", om: "Hojii", ti: "ስራሕ" },
  sales: { en: "Sales", am: "ሽያጭ", om: "Gurgurtaa", ti: "ሽያጥ" },
  developer: { en: "Developer", am: "ገንቢ", om: "Ijaaraa", ti: "ኣማራጺ" },
  director: { en: "Director", am: "ዳይሬክተር", om: "Daayirektara", ti: "ዳይሬክተር" },
  manager: { en: "Manager", am: "ማናጀር", om: "Bulchaa", ti: "ማናጀር" },
}

function teamName(lang: string, key: string): string {
  return TEAM_NAMES[key]?.[lang] ?? TEAM_NAMES[key]?.en ?? key
}

const TEAM_TITLES: Record<string, Record<string, string>> = {
  finance: { en: "Finance", am: "ፋይናንስ", om: "Faayinaansii", ti: "ፋይናንስ" },
  printing: { en: "Printing", am: "ህትመት", om: "Maxxansaa", ti: "ሕትመት" },
  support: { en: "Support", am: "ድጋፍ", om: "Deeggarsa", ti: "ደገፍ" },
  operations: { en: "Operations", am: "ክንውን", om: "Hojii", ti: "ስራሕ" },
  sales: { en: "Sales", am: "ሽያጭ", om: "Gurgurtaa", ti: "ሽያጥ" },
  developer: { en: "Developer", am: "ገንቢ", om: "Ijaaraa", ti: "ኣማራጺ" },
}

const COPY = {
  en: {
    title: "Employees",
    intro: "Hire a team employee, move them between teams, reset a password or MFA, or disable the account. Every change is audited.",
    fullName: "Full name",
    jobTitle: "Job title",
    email: "Email",
    team: "Team",
    create: "Hire employee",
    actions: "Actions",
    lastLogin: "Last sign-in",
    never: "Never",
    portalLinks: "Team dashboards",
    openPortal: "{team}",
    oneTime: "One-time password for {email}: {password} — shown once; it must be changed at first login.",
    mfaResetDone: "MFA was reset for {email}. They will enrol a new authenticator at next sign-in.",
    loading: "Loading…",
    mfa: "MFA",
    active: "Active",
    enabled: "enabled",
    notEnrolled: "not enrolled",
    disable: "Disable",
    enable: "Enable",
    resetPassword: "Reset password",
    resetMfa: "Reset MFA",
    ownerOnly: "Only the owner team can manage employee accounts.",
    unreachable: "Cannot reach the Control Center server. Check your connection.",
    createFailed: "Could not create the account.",
    updateFailed: "Could not update the account.",
    ownerBadge: "owner",
    noEmployees: "No employees yet. Hire the first one above.",
  },
  am: {
    title: "ሰራተኞች",
    intro: "የቡድን ሰራተኛ ይቅጠሩ፣ ከቡድን ወደ ቡድን ያዛውሩ፣ የይለፍ ቃል ወይም MFA ያድሱ፣ ወይም መለያውን ያቁሙ። ሁሉም ለውጥ በኦዲት ይመዘገባል።",
    fullName: "ሙሉ ስም",
    jobTitle: "የሥራ መደብ",
    email: "ኢሜይል",
    team: "ቡድን",
    create: "ሰራተኛ ቅጠር",
    actions: "ተግባራት",
    lastLogin: "የመጨረሻ መግቢያ",
    never: "አልገባም",
    portalLinks: "የቡድን ዳሽቦርዶች",
    openPortal: "{team}",
    oneTime: "የአንድ ጊዜ የይለፍ ቃል ለ{email}፦ {password} — አንድ ጊዜ ብቻ ይታያል፤ በመጀመሪያ መግቢያ መቀየር አለበት።",
    mfaResetDone: "MFA ለ{email} ተዳሷል። በሚቀጥለው መግቢያ አዲስ አረጋጋጭ ይመዘግባሉ።",
    loading: "በመጫን ላይ…",
    mfa: "MFA",
    active: "ንቁ",
    enabled: "ተነቅቷል",
    notEnrolled: "አልተመዘገበም",
    disable: "አቁም",
    enable: "አስጀምር",
    resetPassword: "የይለፍ ቃል አድስ",
    resetMfa: "MFA አድስ",
    ownerOnly: "ባለቤት ቡድኑ ብቻ የሰራተኛ መለያዎችን ማስተዳደር ይችላል።",
    unreachable: "የቁጥጥር ማዕከል አገልጋዩ ላይደረስበት አይቻልም። ግንኙነትዎን ያረጋግጡ።",
    createFailed: "መለያውን መፍጠር አልተሳካም።",
    updateFailed: "መለያውን ማዘመን አልተሳካም።",
    ownerBadge: "ባለቤት",
    noEmployees: "እስካሁን ሰራተኛ የለም። የመጀመሪያውን ከላይ ይቅጠሩ።",
  },
  om: {
    title: "Hojjettoota",
    intro: "Hojjetaa garee uumi, garee irraa gara gareetti jijjiiri, jecha darbii yookaan MFA haaromsi, yookaan herrega dhaabsi. Jijjiiramni hundi odiitiin galmeeffama.",
    fullName: "Maqaa guutuu",
    jobTitle: "Gahee hojii",
    email: "Imeelii",
    team: "Garee",
    create: "Hojjetaa uumi",
    actions: "Gochaawwan",
    lastLogin: "Seensa dhumaa",
    never: "Hin seenne",
    portalLinks: "Daashboordiiwwan garee",
    openPortal: "{team}",
    oneTime: "Jechi darbii yeroo tokkoo {email}f: {password} — yeroo tokko qofa mul'ata; seensa jalqabaatti jijjiiramuu qaba.",
    mfaResetDone: "MFA {email}f haaromfameera. Seensa itti aanuutti mirkaneessaa haaraa galmeessu.",
    loading: "Fe'aa jira…",
    mfa: "MFA",
    active: "Hojii irra",
    enabled: "banameera",
    notEnrolled: "hin galmaa'ne",
    disable: "Dhaabsi",
    enable: "Bansi",
    resetPassword: "Jecha darbii haaromsi",
    resetMfa: "MFA haaromsi",
    ownerOnly: "Gareen abbaa qofa herrega hojjettootaa bulchuu ni danda'a.",
    unreachable: "Seervara giddu-gala to'annoo hin dhaqqabamu. Walitti hidhamiinsa keessan ilaalaa.",
    createFailed: "Herrega uumuu hin dandeenye.",
    updateFailed: "Herrega haaromsuu hin dandeenye.",
    ownerBadge: "abbaa",
    noEmployees: "Ammaaf hojjetaan hin jiru. Kan jalqabaa armaan gubatti uumi.",
  },
  ti: {
    title: "ሰራሕተኛታት",
    intro: "ናይ ጉጅለ ሰራሕተኛ ቅጠር፣ ኣብ መንጎ ጉጅለታት ኣቕውዖ፣ ቃል መእተዊ ወይ MFA ኣሓድስ፣ ወይ ሕሳብ ኣሰናኽሎ። ኩሉ ለውጢ ብኦዲት ይመዝገብ።",
    fullName: "ምሉእ ስም",
    jobTitle: "ደረጃ ስራሕ",
    email: "ኢመይል",
    team: "ጉጅለ",
    create: "ሰራሕተኛ ቅጠር",
    actions: "ተግባራት",
    lastLogin: "ናይ መወዳእታ እቶት",
    never: "ኣይኣተወን",
    portalLinks: "ዳሽቦርድታት ጉጅለ",
    openPortal: "{team}",
    oneTime: "ናይ ሓደ ግዜ መሕለፊ ቃል ን{email}: {password} — ሓንሳብ ጥራይ ይረኣይ፤ ኣብ መጀመርታ መእተዊ ክቕየር ኣለዎ።",
    mfaResetDone: "MFA ን{email} ተሓዲሱ። ኣብ ቀጻሊ መእተዊ ሓድሽ መረጋገጺ ክመዝግቡ እዮም።",
    loading: "ይጽዕን ኣሎ…",
    mfa: "MFA",
    active: "ንጡፍ",
    enabled: "ኣንቂሑ",
    notEnrolled: "ኣይተመዝገበን",
    disable: "ኣሰናኽሎ",
    enable: "ኣንቅሕ",
    resetPassword: "ቃል መእተዊ ኣሓድስ",
    resetMfa: "MFA ኣሓድስ",
    ownerOnly: "ባለቤት ጉጅለ ጥራይ እዩ ናይ ሰራሕተኛታት ሕሳባት ክመሓድር ዝኽእል።",
    unreachable: "ናብ ኣገልጋሊ ቤት ቁጽጽር ክትበጽሕ ኣይከኣለን። ገጠምካ ኣረጋግጽ።",
    createFailed: "ሕሳብ ክፍጠር ኣይከኣለን።",
    updateFailed: "ሕሳብ ክሕደስ ኣይከኣለን።",
    ownerBadge: "ባለቤት",
    noEmployees: "ክሳብ ሕጂ ሰራሕተኛ የለን። እቲ ቀዳማይ ኣብ ላዕሊ ቅጠር።",
  },
}

interface StaffRow {
  id: number
  email: string
  team: string
  full_name: string
  title: string
  is_active: boolean
  mfa_enabled: boolean
  must_change_password: boolean
  last_login_at?: string | null
  created_at?: string | null
  one_time_password?: string
}

function teamLabel(lang: string, team: string, fallback?: string): string {
  if (team === "owner") return fallback ?? team
  return TEAM_TITLES[team]?.[lang] ?? TEAM_TITLES[team]?.en ?? team
}

function formatWhen(value?: string | null): string {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

/** Owner screen: hire team employees, edit their profile, reset credentials. */
export default function TeamStaffPage() {
  const router = useRouter()
  const [rows, setRows] = useState<StaffRow[]>([])
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [title, setTitle] = useState("")
  const [team, setTeam] = useState(TEAMS[0])
  const [created, setCreated] = useState<StaffRow | null>(null)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const headers = useCallback(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) || "" : ""
    return { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
  }, [])

  const load = useCallback(async () => {
    if (typeof window !== "undefined" && !localStorage.getItem(TOKEN_KEY)) {
      router.replace("/")
      return
    }
    try {
      const res = await fetch(`${API}/team/staff`, { headers: headers() })
      if (res.status === 401) {
        router.replace("/")
        return
      }
      if (res.status === 403) {
        setError(t.ownerOnly)
        return
      }
      const body = await res.json()
      setRows(body.items || [])
    } catch {
      setError(t.unreachable)
    } finally {
      setLoading(false)
    }
  }, [headers, router, t])

  useEffect(() => {
    void load()
  }, [load])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setCreated(null)
    setNotice("")
    const res = await fetch(`${API}/team/staff`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email, team, full_name: fullName, title }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof body?.detail === "string" ? body.detail : t.createFailed)
      return
    }
    setCreated(body as StaffRow)
    setEmail("")
    setFullName("")
    setTitle("")
    void load()
  }

  const patch = async (row: StaffRow, change: { team?: string; is_active?: boolean; full_name?: string; title?: string }) => {
    setError("")
    setNotice("")
    const res = await fetch(`${API}/team/staff/${row.id}`, {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify(change),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(typeof body?.detail === "string" ? body.detail : t.updateFailed)
      return
    }
    void load()
  }

  const resetPassword = async (row: StaffRow) => {
    setError("")
    setNotice("")
    setCreated(null)
    const res = await fetch(`${API}/team/staff/${row.id}/reset-password`, {
      method: "POST",
      headers: headers(),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof body?.detail === "string" ? body.detail : t.updateFailed)
      return
    }
    setCreated(body as StaffRow)
    void load()
  }

  const resetMfa = async (row: StaffRow) => {
    setError("")
    setCreated(null)
    const res = await fetch(`${API}/team/staff/${row.id}/reset-mfa`, {
      method: "POST",
      headers: headers(),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(typeof body?.detail === "string" ? body.detail : t.updateFailed)
      return
    }
    setNotice(t.mfaResetDone.replace("{email}", row.email))
    void load()
  }

  return (
    <main className="mx-auto max-w-5xl p-8">
      <div className="mb-4 flex justify-end"><LanguageSwitch /></div>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t.intro}</p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold">{t.portalLinks}</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {TEAMS.map((key) => (
            <Link
              key={key}
              href={`/team/${key}`}
              className="rounded-md border px-3 py-1.5 text-sm underline-offset-2 hover:underline"
            >
              {t.openPortal.replace("{team}", teamLabel(lang, key))}
            </Link>
          ))}
        </div>
      </section>

      {error && (
        <p role="alert" className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <form onSubmit={create} className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <label className="text-sm font-medium" htmlFor="staff-name">
          {t.fullName}
          <input
            id="staff-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm font-medium" htmlFor="staff-email">
          {t.email}
          <input
            id="staff-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm font-medium" htmlFor="staff-title">
          {t.jobTitle}
          <input
            id="staff-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm font-medium" htmlFor="staff-team">
          {t.team}
          <select
            id="staff-team"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="mt-1 block w-full rounded-md border px-3 py-2 text-sm"
          >
            {TEAMS.map((t) => (
              <option key={t} value={t}>
                {teamName(lang, t)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          {t.create}
        </button>
      </form>

      {created?.one_time_password && (
        <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
          {t.oneTime.replace("{email}", created.email).replace("{password}", created.one_time_password)}
        </p>
      )}
      {notice && (
        <p className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">{notice}</p>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">{t.loading}</p>
      ) : rows.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">{t.noEmployees}</p>
      ) : (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-3 font-medium">{t.email}</th>
                <th className="py-2 pr-3 font-medium">{t.jobTitle}</th>
                <th className="py-2 pr-3 font-medium">{t.team}</th>
                <th className="py-2 pr-3 font-medium">{t.mfa}</th>
                <th className="py-2 pr-3 font-medium">{t.active}</th>
                <th className="py-2 pr-3 font-medium">{t.lastLogin}</th>
                <th className="py-2 pr-3 font-medium">{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b align-top">
                  <td className="py-2 pr-3">
                    <span className="block font-medium">{row.full_name || "—"}</span>
                    <span className="block text-xs text-muted-foreground">{row.email}</span>
                  </td>
                  <td className="py-2 pr-3">{row.title || "—"}</td>
                  <td className="py-2 pr-3">
                    <select
                      aria-label={`Team for ${row.email}`}
                      value={row.team}
                      onChange={(e) => void patch(row, { team: e.target.value })}
                      className="rounded-md border px-2 py-1 text-sm"
                    >
                      <option value="owner">{teamLabel(lang, "owner", t.ownerBadge)}</option>
                      {TEAMS.map((key) => (
                        <option key={key} value={key}>
                          {teamLabel(lang, key)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-3">{row.mfa_enabled ? t.enabled : t.notEnrolled}</td>
                  <td className="py-2 pr-3">
                    <button
                      type="button"
                      className="rounded-md border px-2 py-1 text-xs"
                      onClick={() => void patch(row, { is_active: !row.is_active })}
                    >
                      {row.is_active ? t.disable : t.enable}
                    </button>
                  </td>
                  <td className="py-2 pr-3 text-xs text-muted-foreground">
                    {row.last_login_at ? formatWhen(row.last_login_at) : t.never}
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-md border px-2 py-1 text-xs"
                        onClick={() => void resetPassword(row)}
                      >
                        {t.resetPassword}
                      </button>
                      <button
                        type="button"
                        className="rounded-md border px-2 py-1 text-xs"
                        onClick={() => void resetMfa(row)}
                      >
                        {t.resetMfa}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
