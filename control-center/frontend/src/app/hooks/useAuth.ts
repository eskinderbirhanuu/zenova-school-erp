"use client"

import { useCallback, useEffect, useState } from "react"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"
const TOKEN_EVENT = "cc-token-changed"

export function getStoredToken(): string {
  if (typeof window === "undefined") return ""
  return localStorage.getItem(TOKEN_KEY) || ""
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

  const login = useCallback(async (email: string, password: string, totpCode?: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, totp_code: totpCode ? totpCode.trim() : undefined }),
      })
      if (!res.ok) {
        if (res.status === 429) return { ok: false, error: "Too many failed attempts. Try again in a few minutes." }
        if (res.status === 401) return { ok: false, error: "Invalid email, password, or authenticator code." }
        return { ok: false, error: `Login failed (${res.status}).` }
      }
      const data = await res.json()
      localStorage.setItem(TOKEN_KEY, data.access_token)
      setToken(data.access_token)
      window.dispatchEvent(new Event(TOKEN_EVENT))
      return { ok: true }
    } catch {
      return { ok: false, error: "Cannot reach the Control Center server. Check your connection." }
    }
  }, [])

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

  return { token, ready, login, logout, apiFetch, apiBase: API }
}
