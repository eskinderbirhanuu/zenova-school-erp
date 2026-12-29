"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { pick, useLang } from "@/lib/i18n"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"

const TEAM_TITLES: Record<string, Record<string, string>> = {
  finance: { en: "Finance", am: "ፋይናንስ", om: "Faayinaansii" },
  printing: { en: "Printing", am: "ህትመት", om: "Maxxansaa" },
  support: { en: "Support", am: "ድጋፍ", om: "Deeggarsa" },
  operations: { en: "Operations", am: "ክንውን", om: "Hojii" },
  sales: { en: "Sales", am: "ሽያጭ", om: "Gurgurtaa" },
  developer: { en: "Developer", am: "ገንቢ", om: "Ijaaraa" },
}

const COPY = {
  en: {
    unknownTeam: "Unknown team", portal: "{team} portal", loadingAccount: "Loading your account...",
    signOut: "Sign out", noAccess: "Your account does not have access to this team.",
    unreachable: "Cannot reach the Control Center server. Check your connection.",
    loading: "Loading…", noData: "No data recorded for this team yet.",
    manage: "Manage team accounts", allowed: "Allowed in this account",
  },
  am: {
    unknownTeam: "ያልታወቀ ቡድን", portal: "የ{team} ፖርታል", loadingAccount: "መለያዎን በመጫን ላይ...",
    signOut: "ውጣ", noAccess: "መለያዎ የዚህ ቡድን መዳረሻ የለውም።",
    unreachable: "የቁጥጥር ማዕከል አገልጋዩ ላይደረስበት አይቻልም። ግንኙነትዎን ያረጋግጡ።",
    loading: "በመጫን ላይ…", noData: "ለዚህ ቡድን እስካሁን ውሂብ አልተመዘገበም።",
    manage: "የቡድን መለያዎችን አስተዳድር", allowed: "በዚህ መለያ የተፈቀደ",
  },
  om: {
    unknownTeam: "Gareen hin beekamu", portal: "Portaalii {team}", loadingAccount: "Herrega keessan fe'aa jira...",
    signOut: "Ba'i", noAccess: "Herregni keessan garee kanaaf eeyyama hin qabu.",
    unreachable: "Seervara giddu-gala to'annoo hin dhaqqabamu. Walitti hidhamiinsa keessan ilaalaa.",
    loading: "Fe'aa jira…", noData: "Garee kanaaf ammaaf deetaan hin galmeeffamne.",
    manage: "Herrega gareewwan bulchi", allowed: "Herrega kana keessatti eeyyamame",
  },

  ti: {
    unknownTeam: "ዘይታወቀ ቡድን", portal: "ፖርታል {team}", loadingAccount: "ኣካውንትኩም ይጽዕን ኣሎ...",
    signOut: "ውጻእ", noAccess: "ኣካውንትኩም ናዚ ቡድን ክወስድ ፍቓድ የብሉን።",
    unreachable: "ናብ ኣገልጋሊ ማእከል ቁጥጥር ምብጻሕ ኣይከኣልን። ርክብኩም ኣረጋግጹ።",
    loading: "ይጽዕን…", noData: "ንዚ ቡድን ክሳብ ሕጂ ዝተመዝገበ ዳታ የለን።",
    manage: "ኣካውንትታት ቡድን ኣስተዳድሩ", allowed: "ኣብዚ ኣካውንት ዝተፈቕደ",
  },
}

interface TeamMe {
  email: string
  team: string
  is_owner: boolean
  permissions: string[]
}

type Summary = Record<string, unknown>

/** Team dashboard: only what that team's permission allows, honest empty states. */
export default function TeamHomePage() {
  const params = useParams<{ team: string }>()
  const router = useRouter()
  const team = String(params?.team || "").toLowerCase()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const title = TEAM_TITLES[team]?.[lang] ?? TEAM_TITLES[team]?.en

  const [me, setMe] = useState<TeamMe | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) || "" : ""
    if (!token) {
      router.replace(`/team/${team}/login`)
      return
    }
    try {
      const headers = { Authorization: `Bearer ${token}` }
      const meRes = await fetch(`${API}/team/me`, { headers })
      if (meRes.status === 401) {
        router.replace(`/team/${team}/login`)
        return
      }
      const meBody = (await meRes.json()) as TeamMe
      setMe(meBody)

      const sumRes = await fetch(`${API}/team/${team}/summary`, { headers })
      if (sumRes.status === 403) {
        setError(t.noAccess)
        return
      }
      setSummary((await sumRes.json()) as Summary)
    } catch {
      setError(t.unreachable)
    } finally {
      setLoading(false)
    }
  }, [router, team, t])

  useEffect(() => {
    if (title) void load()
  }, [load, title])

  if (!title) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <h1 className="text-xl font-semibold">{t.unknownTeam}</h1>
      </main>
    )
  }

  const counts = summary
    ? Object.entries(summary).filter(([, value]) => typeof value === "number")
    : []
  const lists = summary
    ? Object.entries(summary).filter(([, value]) => Array.isArray(value))
    : []

  return (
    <main className="mx-auto max-w-3xl p-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t.portal.replace("{team}", title)}</h1>
          <p className="text-sm text-muted-foreground">
            {me ? `${me.email} · ${me.team}` : t.loadingAccount}
          </p>
        </div>
        <div className="flex items-center gap-2">
        <LanguageSwitch />
        <button
          type="button"
          className="rounded-md border px-3 py-1.5 text-sm"
          onClick={() => {
            localStorage.removeItem(TOKEN_KEY)
            router.replace(`/team/${team}/login`)
          }}
        >
          {t.signOut}
        </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading && !error && <p className="mt-6 text-sm text-muted-foreground">{t.loading}</p>}

      {!loading && !error && summary && (
        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          {counts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noData}</p>
          ) : (
            counts.map(([key, value]) => (
              <div key={key} className="rounded-lg border p-4">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{key}</p>
                <p className="mt-1 text-2xl font-semibold">{String(value)}</p>
              </div>
            ))
          )}
        </section>
      )}

      {!loading && !error && summary && lists.length > 0 && (
        <section className="mt-8 space-y-6">
          {lists.map(([key, value]) => {
            const rows = (value as Array<Record<string, unknown>>).slice(0, 25)
            if (rows.length === 0) return null
            const columns = Object.keys(rows[0]).slice(0, 5)
            return (
              <div key={key}>
                <h2 className="text-sm font-semibold capitalize">{key.replace(/_/g, " ")}</h2>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        {columns.map((col) => (
                          <th key={col} className="py-1.5 pr-3 font-medium capitalize">
                            {col.replace(/_/g, " ")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, i) => (
                        <tr key={i} className="border-b">
                          {columns.map((col) => (
                            <td key={col} className="py-1.5 pr-3">
                              {row[col] === null || row[col] === undefined ? "—" : String(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
        </section>
      )}

      {me?.is_owner && (
        <p className="mt-8 text-sm">
          <a className="underline" href="/team/staff">
            {t.manage}
          </a>
        </p>
      )}

      {me && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold">{t.allowed}</h2>
          <ul className="mt-2 list-inside list-disc text-sm text-muted-foreground">
            {me.permissions.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
