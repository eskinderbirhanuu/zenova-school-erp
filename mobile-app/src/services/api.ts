import { bindStoredIdentity, getSessionSnapshot, isSessionCurrent, type SessionSnapshot } from "./storage"
import { refreshSession } from "./auth"

export class ApiError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.code = code
  }
}

export class SessionExpiredError extends ApiError {
  constructor() {
    super("Session expired", 401)
    this.name = "SessionExpiredError"
  }
}

/**
 * The school's licence stopped covering changes mid-session: the backend answers
 * `403` with `View only mode: ...` (licence gate in `auth_deps.py`). The session
 * stays valid and reads keep working, so callers show the read-only state instead
 * of signing the user out. The app never decides this itself — only the server does.
 */
export class SchoolLockedError extends ApiError {
  detail: string
  constructor(detail: string) {
    super(detail || "This school is read-only right now", 403, "LICENCE_LOCKED")
    this.name = "SchoolLockedError"
    this.detail = detail
  }
}

const VIEW_ONLY = /view only mode/i

/** Maps a failed response onto the most specific error the app can act on. */
function toApiError(status: number, body: { detail?: unknown; code?: string }): ApiError {
  const detail = typeof body.detail === "string" ? body.detail : ""
  if (status === 403 && VIEW_ONLY.test(detail)) return new SchoolLockedError(detail)
  return new ApiError(detail || `Request failed (${status})`, status, body.code)
}

/**
 * Authenticated GET with automatic token refresh on 401 (Gap A1).
 * Throws SessionExpiredError when refresh also fails so callers can sign out.
 */
export async function apiGet<T>(baseUrl: string, path: string): Promise<T> {
  const snapshot = await getSessionSnapshot(baseUrl)
  let token = snapshot?.accessToken
  if (!snapshot || !token) throw new SessionExpiredError()

  const run = async (accessToken: string) => {
    if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
    const res = await fetch(`${baseUrl}/api/v1${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
    if (res.status === 401) return null
    if (!res.ok) {
      if (res.status === 403) {
        const errBody = (await res.json().catch(() => ({}))) as { detail?: unknown }
        if (typeof errBody.detail === "string" && VIEW_ONLY.test(errBody.detail)) {
          throw new SchoolLockedError(errBody.detail)
        }
      }
      throw new ApiError(`Request failed (${res.status})`, res.status)
    }
    return res.json() as Promise<T>
  }

  let result = await run(token)
  if (result === null) {
    const refreshed = await refreshSession(baseUrl, snapshot)
    if (!refreshed) throw new SessionExpiredError()
    token = refreshed
    result = await run(token)
  }
  if (result === null) throw new SessionExpiredError()
  return result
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
    const res = await fetch(`${baseUrl}/api/v1/auth/csrf-token`)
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
 * Authenticated POST with CSRF token + matching cookie and automatic refresh on
 * 401 (Gaps A1 + A3). Extra headers (e.g. `X-Idempotency-Key`) can be supplied.
 */
export async function apiPost<T>(
  baseUrl: string,
  path: string,
  body: unknown,
  extraHeaders?: Record<string, string>,
  expected?: SessionSnapshot,
): Promise<T> {
  return apiSend<T>("POST", baseUrl, path, body, extraHeaders, expected)
}

/**
 * Authenticated PATCH with CSRF token + matching cookie and automatic refresh
 * on 401 (Gaps A1 + A3).
 */
export async function apiPatch<T>(
  baseUrl: string,
  path: string,
  body: unknown,
): Promise<T> {
  return apiSend<T>("PATCH", baseUrl, path, body)
}

/**
 * Authenticated DELETE with CSRF token + matching cookie and automatic refresh
 * on 401 (Gaps A1 + A3). The backend CSRF middleware enforces double-submit on
 * every non-GET `/api/` request — including DELETE — so this must not send a
 * bare Authorization header.
 */
export async function apiDelete<T>(baseUrl: string, path: string): Promise<T> {
  return apiSend<T>("DELETE", baseUrl, path, undefined)
}

async function apiSend<T>(
  method: "POST" | "PATCH" | "DELETE",
  baseUrl: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
  expected?: SessionSnapshot,
): Promise<T> {
  const snapshot = expected ?? await getSessionSnapshot(baseUrl)
  let token = snapshot?.accessToken
  if (!snapshot || !token) throw new SessionExpiredError()

  const run = async (accessToken: string) => {
    const csrf = await getCsrfToken(baseUrl)
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      ...extraHeaders,
    }
    if (body !== undefined) headers["Content-Type"] = "application/json"
    if (csrf) {
      headers["X-CSRF-Token"] = csrf
      headers["Cookie"] = `csrf_token=${csrf}`
    }
    if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
    const res = await fetch(`${baseUrl}/api/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!await isSessionCurrent(snapshot)) throw new SessionExpiredError()
    if (res.status === 401) return null
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { detail?: unknown; code?: string }
      throw toApiError(res.status, errBody)
    }
    return res.json() as Promise<T>
  }

  let result = await run(token)
  if (result === null) {
    const refreshed = await refreshSession(baseUrl, snapshot)
    if (!refreshed) throw new SessionExpiredError()
    token = refreshed
    result = await run(token)
  }
  if (result === null) throw new SessionExpiredError()
  return result
}

/**
 * Validate a stored session on boot (Gap A2). Returns the authoritative role
 * from the backend (`GET /auth/me`). Throws SessionExpiredError when invalid.
 */
export async function validateSession(
  baseUrl: string,
): Promise<{ roleName: string | null; roles: string[]; mfaEnabled: boolean }> {
  const snapshot = await getSessionSnapshot(baseUrl)
  if (!snapshot) throw new SessionExpiredError()
  const me = await apiGet<{
    id?: string
    role_name?: string | null
    roles?: string[] | null
    mfa_enabled?: boolean
  }>(baseUrl, "/auth/me")
  if (typeof me.id !== "string" || !await bindStoredIdentity(snapshot, me.id, me.role_name ?? null)) throw new SessionExpiredError()
  return { roleName: me.role_name ?? null, roles: me.roles ?? [], mfaEnabled: me.mfa_enabled ?? false }
}

/**
 * Invalidate the server-side session on sign-out (backend `POST /auth/logout`
 * blacklists both tokens and deletes the Redis session). Best-effort: local
 * cleanup proceeds even when the backend is unreachable.
 */
export async function logoutSession(baseUrl: string, accessToken: string): Promise<void> {
  try {
    const csrf = await getCsrfToken(baseUrl)
    const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` }
    if (csrf) {
      headers["X-CSRF-Token"] = csrf
      headers["Cookie"] = `csrf_token=${csrf}`
    }
    await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: "POST",
      headers,
    })
  } catch {
    // Unreachable backend must not block sign-out.
  } finally {
    clearCsrfCache()
  }
}

export function clearCsrfCache(): void {
  csrfCache = null
}
