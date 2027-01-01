"use client"

import { useCallback, useEffect, useState } from "react"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"
const TOKEN_EVENT = "cc-token-changed"

export type NextStep = "done" | "change_password" | "mfa_setup" | "mfa_verify"

export interface LoginResult {
  ok: boolean
  error?: string
  nextStep?: NextStep
  setupToken?: string
}

export interface StepResult {
  ok: boolean
  error?: string
  nextStep?: NextStep
  token?: string
  data?: any
}

/** The signed-in account's team profile (who am I, which team, what may I open). */
export interface TeamMe {
  email: string
  team: string
  team_title?: string
  full_name?: string
  title?: string
  is_owner: boolean
  permissions: string[]
  teams?: string[]
  team_titles?: Record<string, string>
}

/** Resolve the session's team profile. Returns null when signed out or unreachable. */
export async function fetchTeamMe(token: string): Promise<TeamMe | null> {
  if (!token) return null
  try {
    const res = await fetch(`${API}/team/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return null
    return (await res.json()) as TeamMe
  } catch {
    return null
  }
}

export function getStoredToken(): string {
  if (typeof window === "undefined") return ""
  return localStorage.getItem(TOKEN_KEY) || ""
}

/** The signed-in account's team profile (who am I, which team, what may I open). */
export interface TeamMe {
  email: string
  team: string
  team_title?: string
  full_name?: string
  title?: string
  is_owner: boolean
  permissions: string[]
  teams?: string[]
  team_titles?: Record<string, string>
}

/** Resolve the session's team profile. Returns null when signed out or unreachable. */
export async function fetchTeamMe(token: string): Promise<TeamMe | null> {
  if (!token) return null
  try {
    const res = await fetch(`${API}/team/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return null
    return (await res.json()) as TeamMe
  } catch {
    return null
  }
}

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json()
    if (typeof data?.detail === "string") return data.detail
  } catch {
    /* not JSON */
  }
  if (res.status === 429) return "Too many failed attempts. Try again in a few minutes."
  if (res.status === 401) return "Invalid email, password, or authenticator code."
  return `Request failed (${res.status}).`
}

async function setupRequest(path: string, setupToken: string, body?: any, method = "POST"): Promise<StepResult> {
  try {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${setupToken}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) return { ok: false, error: await readError(res) }
    const data = await res.json()
    return {
      ok: true,
      nextStep: (data.next_step as NextStep) || "done",
      token: data.access_token,
      data,
    }
  } catch {
    return { ok: false, error: "Cannot reach the Control Center server. Check your connection." }
  }
}

export function useAuth() {
  const [token, setToken] = useState("")
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setToken(getStoredToken())
    setReady(true)
    // Keep every mounted useAuth() instance in sync when login/logout happens
    // in another component (they each own independent state).
    const sync = () => setToken(getStoredToken())
    window.addEventListener(TOKEN_EVENT, sync)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener(TOKEN_EVENT, sync)
      window.removeEventListener("storage", sync)
    }
  }, [])

  /** Store the full-access token after login (or the first-login flow) completes. */
  const completeLogin = useCallback((accessToken: string) => {
    localStorage.setItem(TOKEN_KEY, accessToken)
    setToken(accessToken)
    window.dispatchEvent(new Event(TOKEN_EVENT))
  }, [])

  const login = useCallback(async (
    email: string,
    password: string,
    totpCode?: string,
    recoveryCode?: string,
  ): Promise<LoginResult> => {
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          totp_code: totpCode ? totpCode.trim() : undefined,
          recovery_code: recoveryCode ? recoveryCode.trim() : undefined,
        }),
      })
      if (!res.ok) {
        if (res.status === 429) {
          let detail = ""
          try { detail = (await res.json())?.detail || "" } catch { /* ignore */ }
          return { ok: false, error: detail || "Too many failed attempts. Try again in a few minutes." }
        }
        return { ok: false, error: await readError(res) }
      }
      const data = await res.json()
      const step: NextStep = (data.next_step as NextStep) || "done"
      if (step === "done") {
        completeLogin(data.access_token)
        return { ok: true, nextStep: "done" }
      }
      // First-login flow: the server issued a limited setup token. It is kept in
      // component state only — never stored as the session token.
      return { ok: true, nextStep: step, setupToken: data.access_token }
    } catch {
      return { ok: false, error: "Cannot reach the Control Center server. Check your connection." }
    }
  }, [completeLogin])

  const changePassword = useCallback(
    (setupToken: string, currentPassword: string, newPassword: string) =>
      setupRequest("/auth/change-password", setupToken, {
        current_password: currentPassword,
        new_password: newPassword,
      }),
    [],
  )

  const mfaSetup = useCallback(
    (setupToken: string) => setupRequest("/auth/mfa/setup", setupToken, undefined, "POST"),
    [],
  )

  const mfaConfirm = useCallback(
    (setupToken: string, code: string) => setupRequest("/auth/mfa/confirm", setupToken, { code }),
    [],
  )

  const mfaVerify = useCallback(
    (setupToken: string, totpCode?: string, recoveryCode?: string) =>
      setupRequest("/auth/mfa/verify", setupToken, {
        totp_code: totpCode ? totpCode.trim() : undefined,
        recovery_code: recoveryCode ? recoveryCode.trim() : undefined,
      }),
    [],
  )

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setToken("")
    window.dispatchEvent(new Event(TOKEN_EVENT))
  }, [])

  /** Authenticated fetch with automatic 401 sign-out. */
  const apiFetch = useCallback(async (path: string, init?: RequestInit): Promise<any | null> => {
    const current = getStoredToken()
    try {
      const res = await fetch(`${API}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${current}`, ...(init?.headers || {}) },
      })
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_KEY)
        setToken("")
        return null
      }
      if (!res.ok) return { __error: true, status: res.status, detail: await res.text() }
      const text = await res.text()
      return text ? JSON.parse(text) : {}
    } catch {
      return { __error: true, status: 0, detail: "Network error — server unreachable" }
    }
  }, [])

  return {
    token, ready, login, logout, apiFetch, apiBase: API,
    completeLogin, changePassword, mfaSetup, mfaConfirm, mfaVerify,
  }
}
