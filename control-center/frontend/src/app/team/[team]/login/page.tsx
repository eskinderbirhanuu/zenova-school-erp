"use client"

import { FormEvent, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"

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

/**
 * Team login entry. The same hardened flow as the main console (password, then
 * MFA), but the request carries the team so an account of another team is
 * refused with the same message as a wrong password.
 */
export default function TeamLoginPage() {
  const params = useParams<{ team: string }>()
  const router = useRouter()
  const team = String(params?.team || "").toLowerCase()
  const title = TEAM_TITLES[team]

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [totp, setTotp] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [needsTotp, setNeedsTotp] = useState(false)

  if (!title) {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="text-xl font-semibold">Unknown team</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          That team page does not exist. <Link className="underline" href="/">Go to the console</Link>
        </p>
      </main>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setBusy(true)
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          team,
          totp_code: totp || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const detail = typeof data?.detail === "string" ? data.detail : "Invalid credentials"
        if (/authenticator code required/i.test(detail)) {
          setNeedsTotp(true)
          setError("Enter the 6-digit code from your authenticator app.")
        } else {
          setError(detail)
        }
        return
      }
      if (data?.next_step && data.next_step !== "done") {
        setError("Finish your first-login setup in the main console, then sign in here.")
        return
      }
      if (data?.access_token) {
        localStorage.setItem(TOKEN_KEY, data.access_token)
        router.push(`/team/${team}`)
      }
    } catch {
      setError("Cannot reach the Control Center server. Check your connection.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">{title} team</h1>
      <p className="mt-1 text-sm text-muted-foreground">ZENOVA Control Center — {title} portal</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium" htmlFor="team-email">
          Email
          <input
            id="team-email"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm font-medium" htmlFor="team-password">
          Password
          <input
            id="team-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm font-medium" htmlFor="team-totp">
          Authenticator code (6 digits){needsTotp ? "" : " — leave empty on first login"}
          <input
            id="team-totp"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={totp}
            onChange={(e) => setTotp(e.target.value)}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Signing in..." : `Sign in to ${title}`}
        </button>
      </form>

      <p className="mt-4 text-xs text-muted-foreground">
        Owner or admin? <Link className="underline" href="/">Use the main console</Link>.
      </p>
    </main>
  )
}
