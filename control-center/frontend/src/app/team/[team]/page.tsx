"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"

const TEAM_TITLES: Record<string, string> = {
  finance: "Finance",
  printing: "Printing",
  support: "Support",
  operations: "Operations",
  sales: "Sales",
  developer: "Developer",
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
  const title = TEAM_TITLES[team]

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
        setError("Your account does not have access to this team.")
        return
      }
      setSummary((await sumRes.json()) as Summary)
    } catch {
      setError("Cannot reach the Control Center server. Check your connection.")
    } finally {
      setLoading(false)
    }
  }, [router, team])

  useEffect(() => {
    if (title) void load()
  }, [load, title])

  if (!title) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <h1 className="text-xl font-semibold">Unknown team</h1>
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
          <h1 className="text-2xl font-semibold">{title} portal</h1>
          <p className="text-sm text-muted-foreground">
            {me ? `${me.email} · team ${me.team}` : "Loading your account..."}
          </p>
        </div>
        <button
          type="button"
          className="rounded-md border px-3 py-1.5 text-sm"
          onClick={() => {
            localStorage.removeItem(TOKEN_KEY)
            router.replace(`/team/${team}/login`)
          }}
        >
          Sign out
        </button>
      </header>

      {error && (
        <p role="alert" className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading && !error && <p className="mt-6 text-sm text-muted-foreground">Loading…</p>}

      {!loading && !error && summary && (
        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          {counts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No data recorded for this team yet.</p>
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
            Manage team accounts
          </a>
        </p>
      )}

      {me && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold">Allowed in this account</h2>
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
