import { Platform } from "react-native"

/**
 * Shared transport helpers for the school API.
 *
 * Native builds carry the session in a Bearer token captured from the login
 * `Set-Cookie` header. Web builds cannot read `Set-Cookie` (HttpOnly), so the
 * browser owns the session cookies: the app stores a non-secret sentinel and
 * every request opts into cookies with `credentials: "include"`.
 */
export const WEB_SESSION_TOKEN = "web-session"

export function isWebPlatform(): boolean {
  return Platform.OS === "web"
}

export function requestCredentials(): RequestInit {
  return isWebPlatform() ? { credentials: "include" } : {}
}

let csrfCache: { baseUrl: string; token: string; at: number } | null = null

/**
 * Fetch a CSRF token from the school backend and remember the matching cookie
 * value. Required for every non-exempt mutating call under `/api/` (Gap A3).
 */
export async function getCsrfToken(baseUrl: string): Promise<string | null> {
  if (csrfCache && csrfCache.baseUrl === baseUrl && Date.now() - csrfCache.at < 60 * 60 * 1000) {
    return csrfCache.token
  }
  try {
    const res = await fetch(`${baseUrl}/api/v1/auth/csrf-token`, requestCredentials())
    if (!res.ok) return null
    const body = (await res.json()) as { csrf_token?: string }
    if (!body.csrf_token) return null
    csrfCache = { baseUrl, token: body.csrf_token, at: Date.now() }
    return body.csrf_token
  } catch {
    return null
  }
}

/**
 * Double-submit CSRF headers for raw auth calls (MFA login/bootstrap) that run
 * before the authenticated `apiSend` helper exists. On native the matching
 * cookie travels in a manual Cookie header; on web the browser already stored
 * it from `/auth/csrf-token` and only the header is needed.
 */
export async function csrfHeaders(baseUrl: string): Promise<Record<string, string>> {
  const csrf = await getCsrfToken(baseUrl)
  if (!csrf) return {}
  if (isWebPlatform()) return { "X-CSRF-Token": csrf }
  return { "X-CSRF-Token": csrf, Cookie: `csrf_token=${csrf}` }
}

export function clearCsrfCache(): void {
  csrfCache = null
}
