"use client"

import { FormEvent, useCallback, useEffect, useState } from "react"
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

const COPY = {
  en: {
    title: "Team accounts",
    intro: "Create a vendor team account, move it between teams, or disable it. Every change is audited.",
    email: "Email", team: "Team", create: "Create account",
    oneTime: "One-time password for {email}: {password} — shown once; it must be changed at first login.",
    loading: "Loading…", mfa: "MFA", active: "Active",
    enabled: "enabled", notEnrolled: "not enrolled", disable: "Disable", enable: "Enable",
    ownerOnly: "Only the owner team can manage staff accounts.",
    unreachable: "Cannot reach the Control Center server. Check your connection.",
    createFailed: "Could not create the account.", updateFailed: "Could not update the account.",
  },
  am: {
    title: "የቡድን መለያዎች",
    intro: "የቡድን መለያ ይፍጠሩ፣ ከቡድን ወደ ቡድን ያዛውሩ ወይም ያቁሙ። ሁሉም ለውጥ በኦዲት ይመዘገባል።",
    email: "ኢሜይል", team: "ቡድን", create: "መለያ ፍጠር",
    oneTime: "የአንድ ጊዜ የይለፍ ቃል ለ{email}፦ {password} — አንድ ጊዜ ብቻ ይታያል፤ በመጀመሪያ መግቢያ መቀየር አለበት።",
    loading: "በመጫን ላይ…", mfa: "MFA", active: "ንቁ",
    enabled: "ተነቅቷል", notEnrolled: "አልተመዘገበም", disable: "አቁም", enable: "አስጀምር",
    ownerOnly: "ባለቤት ቡድኑ ብቻ የሰራተኛ መለያዎችን ማስተዳደር ይችላል።",
    unreachable: "የቁጥጥር ማዕከል አገልጋዩ ላይደረስበት አይቻልም። ግንኙነትዎን ያረጋግጡ።",
    createFailed: "መለያውን መፍጠር አልተሳካም።", updateFailed: "መለያውን ማዘመን አልተሳካም።",
  },
  om: {
    title: "Herrega gareewwanii",
    intro: "Herrega garee daldalaa uumi, garee irraa gara gareetti jijjiiri yookaan dhaabsi. Jijjiiramni hundi odiitiin galmeeffama.",
    email: "Imeelii", team: "Garee", create: "Herrega uumi",
    oneTime: "Jechi darbii yeroo tokkoo {email}f: {password} — yeroo tokko qofa mul'ata; seensa jalqabaatti jijjiiramuu qaba.",
    loading: "Fe'aa jira…", mfa: "MFA", active: "Hojii irra",
    enabled: "banameera", notEnrolled: "hin galmaa'ne", disable: "Dhaabsi", enable: "Bansi",
    ownerOnly: "Gareen abbaa qofa herrega hojjettootaa bulchuu ni danda'a.",
    unreachable: "Seervara giddu-gala to'annoo hin dhaqqabamu. Walitti hidhamiinsa keessan ilaalaa.",
    createFailed: "Herrega uumuu hin dandeenye.", updateFailed: "Herrega haaromsuu hin dandeenye.",
  },
  ti: {
    title: "ናይ ጉጅለ ሕሳባት",
    intro: "ናይ ኣቅራቢ ጉጅለ ሕሳብ ፍጠር፣ ኣብ መንጎ ጉጅለታት ኣቕውዖ ወይ ኣሰናኽሎ። ኩሉ ለውጢ ብኦዲት ይመዝገብ።",
    email: "ኢመይል", team: "ጉጅለ", create: "ሕሳብ ፍጠር",
    oneTime: "ናይ ሓደ ግዜ መሕለፊ ቃል ን{email}: {password} — ሓንሳብ ጥራይ ይረኣይ፤ ኣብ መጀመርታ መእተዊ ክቕየር ኣለዎ።",
    loading: "ይጽዕን ኣሎ…", mfa: "MFA", active: "ንጡፍ",
    enabled: "ኣንቂሑ", notEnrolled: "ኣይተመዝገበን", disable: "ኣሰናኽሎ", enable: "ኣንቅሕ",
    ownerOnly: "ባለቤት ጉጅለ ጥራይ እዩ ናይ ሰራሕተኛታት ሕሳባት ክመሓድር ዝኽእል።",
    unreachable: "ናብ ኣገልጋሊ ቤት ቁጽጽር ክትበጽሕ ኣይከኣለን። ገጠምካ ኣረጋግጽ።",
    createFailed: "ሕሳብ ክፍጠር ኣይከኣለን።", updateFailed: "ሕሳብ ክሕደስ ኣይከኣለን።",
  },
}

interface StaffRow {
  id: number
  email: string
  team: string
  is_active: boolean
  mfa_enabled: boolean
  must_change_password: boolean
  one_time_password?: string
}

/** Owner screen: create team accounts, move them between teams, disable them. */
export default function TeamStaffPage() {
  const router = useRouter()
  const [rows, setRows] = useState<StaffRow[]>([])
  const [email, setEmail] = useState("")
  const [team, setTeam] = useState(TEAMS[0])
  const [created, setCreated] = useState<StaffRow | null>(null)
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
  }, [headers, router])

  useEffect(() => {
    void load()
  }, [load])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setCreated(null)
    const res = await fetch(`${API}/team/staff`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email, team }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof body?.detail === "string" ? body.detail : t.createFailed)
      return
    }
    setCreated(body as StaffRow)
    setEmail("")
    void load()
  }

  const patch = async (row: StaffRow, change: { team?: string; is_active?: boolean }) => {
    setError("")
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

  return (
    <main className="mx-auto max-w-4xl p-8">
      <div className="mb-4 flex justify-end"><LanguageSwitch /></div>
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t.intro}
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <form onSubmit={create} className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium" htmlFor="staff-email">
          {t.email}
          <input
            id="staff-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 block rounded-md border px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm font-medium" htmlFor="staff-team">
          {t.team}
          <select
            id="staff-team"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="mt-1 block rounded-md border px-3 py-2 text-sm"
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

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">{t.loading}</p>
      ) : (
        <table className="mt-8 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 font-medium">{t.email}</th>
              <th className="py-2 font-medium">{t.team}</th>
              <th className="py-2 font-medium">{t.mfa}</th>
              <th className="py-2 font-medium">{t.active}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2">{row.email}</td>
                <td className="py-2">
                  <select
                    aria-label={`Team for ${row.email}`}
                    value={row.team}
                    onChange={(e) => void patch(row, { team: e.target.value })}
                    className="rounded-md border px-2 py-1 text-sm"
                  >
                    <option value="owner">owner</option>
                    {TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {teamName(lang, t)}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2">{row.mfa_enabled ? t.enabled : t.notEnrolled}</td>
                <td className="py-2">
                  <button
                    type="button"
                    className="rounded-md border px-2 py-1 text-xs"
                    onClick={() => void patch(row, { is_active: !row.is_active })}
                  >
                    {row.is_active ? t.disable : t.enable}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  )
}
