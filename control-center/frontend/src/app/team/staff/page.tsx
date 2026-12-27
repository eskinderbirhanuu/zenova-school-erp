"use client"

import { FormEvent, useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"

const TEAMS = ["finance", "printing", "support", "operations", "sales", "developer"]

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
        setError("Only the owner team can manage staff accounts.")
        return
      }
      const body = await res.json()
      setRows(body.items || [])
    } catch {
      setError("Cannot reach the Control Center server. Check your connection.")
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
      setError(typeof body?.detail === "string" ? body.detail : "Could not create the account.")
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
      setError(typeof body?.detail === "string" ? body.detail : "Could not update the account.")
      return
    }
    void load()
  }

  return (
    <main className="mx-auto max-w-4xl p-8">
      <h1 className="text-2xl font-semibold">Team accounts</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Create a vendor team account, move it between teams, or disable it. Every change is audited.
      </p>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <form onSubmit={create} className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium" htmlFor="staff-email">
          Email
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
          Team
          <select
            id="staff-team"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="mt-1 block rounded-md border px-3 py-2 text-sm"
          >
            {TEAMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          Create account
        </button>
      </form>

      {created?.one_time_password && (
        <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
          One-time password for <strong>{created.email}</strong>:{" "}
          <code className="font-mono">{created.one_time_password}</code> — shown once; it must be changed at first login.
        </p>
      )}

      {loading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <table className="mt-8 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 font-medium">Email</th>
              <th className="py-2 font-medium">Team</th>
              <th className="py-2 font-medium">MFA</th>
              <th className="py-2 font-medium">Active</th>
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
                        {t}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2">{row.mfa_enabled ? "enabled" : "not enrolled"}</td>
                <td className="py-2">
                  <button
                    type="button"
                    className="rounded-md border px-2 py-1 text-xs"
                    onClick={() => void patch(row, { is_active: !row.is_active })}
                  >
                    {row.is_active ? "Disable" : "Enable"}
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
