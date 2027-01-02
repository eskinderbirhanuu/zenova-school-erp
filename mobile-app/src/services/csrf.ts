// Double-submit CSRF token handling shared by the authenticated API client
// (`api.ts`) and the pre-session MFA calls (`auth.ts`).
//
// The school backend answers `GET /api/v1/auth/csrf-token` with a token and an
// HttpOnly `csrf_token` cookie; every non-exempt mutating `/api/` request must
// echo the token in `X-CSRF-Token` alongside the cookie. React Native cannot
// rely on the cookie jar, so callers also set the matching `Cookie` header
// themselves; browsers ignore that header and send the stored cookie instead
// (hence `credentials: "include"` on the token fetch and on the writes).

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
    const res = await fetch(`${baseUrl}/api/v1/auth/csrf-token`, { credentials: "include" })
    if (!res.ok) return null
    const body = (await res.json()) as { csrf_token?: string }
    if (!body.csrf_token) return null
    csrfCache = { baseUrl, token: body.csrf_token, at: Date.now() }
    return body.csrf_token
  } catch {
    return null
  }
}

/** Headers that satisfy the backend's CSRF double-submit check when available. */
export async function csrfHeaders(baseUrl: string): Promise<Record<string, string>> {
  const csrf = await getCsrfToken(baseUrl)
  if (!csrf) return {}
  return { "X-CSRF-Token": csrf, Cookie: `csrf_token=${csrf}` }
}

export function clearCsrfCache(): void {
  csrfCache = null
}
