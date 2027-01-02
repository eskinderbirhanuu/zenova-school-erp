"use client"

/** Shared API client: base URL, bearer token, 401 sign-out, error normalisation. */

export const API = process.env.NEXT_PUBLIC_API_URL || "/api/v1"
export const TOKEN_KEY = "cc_token"
const TOKEN_EVENT = "cc-token-changed"

export function getToken(): string {
  if (typeof window === "undefined") return ""
  return localStorage.getItem(TOKEN_KEY) || ""
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
  window.dispatchEvent(new Event(TOKEN_EVENT))
}

export interface ApiResult<T = any> {
  ok: boolean
  status: number
  data: T | null
  detail: string
}

function detailFrom(body: any, status: number): string {
  if (body && typeof body.detail === "string") return body.detail
  if (body && Array.isArray(body.detail) && body.detail[0]?.msg) return String(body.detail[0].msg)
  if (status === 401) return "Invalid email, password, or authenticator code."
  if (status === 403) return "You do not have access to this page."
  if (status === 429) return "Too many failed attempts. Try again in a few minutes."
  return `Request failed (${status}).`
}

export async function api<T = any>(
  path: string,
  init: RequestInit & { json?: unknown; auth?: boolean } = {},
): Promise<ApiResult<T>> {
  const { json, auth = true, headers, ...rest } = init
  const token = auth ? getToken() : ""
  const finalHeaders: Record<string, string> = {
    ...(headers as Record<string, string> | undefined),
    ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
  try {
    const res = await fetch(`${API}${path}`, {
      ...rest,
      cache: "no-store",
      headers: finalHeaders,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    })
    const text = await res.text()
    let body: any = null
    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        body = text
      }
    }
    if (res.status === 401 && auth) {
      setToken("")
    }
    return {
      ok: res.ok,
      status: res.status,
      data: res.ok ? (body as T) : null,
      detail: res.ok ? "" : detailFrom(body, res.status),
    }
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      detail: "Cannot reach the Control Center server. Check your connection.",
    }
  }
}

/** Download a CSV/text response with the bearer token. */
export async function download(path: string, filename: string): Promise<boolean> {
  try {
    const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } })
    if (!res.ok) return false
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    return true
  } catch {
    return false
  }
}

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

/** Token events let every component drop its cached profile on sign-in/out. */
export function onTokenChange(handler: () => void): () => void {
  if (typeof window === "undefined") return () => undefined
  window.addEventListener(TOKEN_EVENT, handler)
  window.addEventListener("storage", handler)
  return () => {
    window.removeEventListener(TOKEN_EVENT, handler)
    window.removeEventListener("storage", handler)
  }
}
