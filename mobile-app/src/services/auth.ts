import { clearStoredSession, getSessionGeneration, getSessionSnapshot, isSessionCurrent, normalizeSchoolUrl, rotateStoredSession, setStoredSession, type SessionSnapshot } from "./storage"
import { csrfHeaders, isWebPlatform, requestCredentials, WEB_SESSION_TOKEN } from "./transport"

function credentialsOption(): RequestInit {
  return requestCredentials()
}

async function storeLogin(schoolUrl: string, accessToken: string | null, refreshToken: string | null, generation: number): Promise<void> {
  if (!accessToken) throw new Error("Login did not return an access token")
  const headers: Record<string, string> = isWebPlatform() ? {} : { Authorization: `Bearer ${accessToken}` }
  const res = await fetch(`${schoolUrl}/api/v1/auth/me`, { headers, ...credentialsOption() })
  if (!res.ok) throw new Error("Could not verify account identity")
  const me = await res.json() as { id?: string; role_name?: string | null }
  if (typeof me.id !== "string" || !me.id) throw new Error("Account identity is unavailable")
  await setStoredSession(accessToken, refreshToken, { schoolUrl: normalizeSchoolUrl(schoolUrl), userId: me.id, roleName: me.role_name ?? null }, generation)
}

export interface LoginResult {
  accessToken: string | null
  refreshToken: string | null
  roleName: string | null
  mfaRequired: boolean
  mfaSetupRequired: boolean
  mfaToken: string | null
}

export interface MfaBootstrapSetup {
  secret: string
  qrCodeUrl: string
}

function extractCookie(headers: Headers, name: string): string | null {
  // React Native exposes 'set-cookie' inconsistently across platforms. Try the
  // direct key first, then scan all headers case-insensitively.
  const direct = headers.get("set-cookie")
  const values = direct ? [direct] : []
  headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie" && value !== direct) values.push(value)
  })
  for (const header of values) {
    for (const part of header.split(",")) {
      const trimmed = part.trim()
      if (trimmed.startsWith(`${name}=`)) {
        const value = trimmed.slice(name.length + 1).split(";")[0]
        if (value) return decodeURIComponent(value)
      }
    }
  }
  return null
}

/**
 * Log in against a school's own ZENOVA backend using the existing
 * `POST /api/v1/auth/login` endpoint. On native the access token is delivered
 * in a Set-Cookie header and captured for Bearer use; on web the browser
 * stores the HttpOnly cookies itself and the app keeps only a session
 * sentinel.
 */
export async function login(
  schoolUrl: string,
  identifier: string,
  password: string,
  isEmployeeId: boolean,
): Promise<LoginResult> {
  await clearStoredSession()
  const generation = getSessionGeneration()
  const url = `${schoolUrl}/api/v1/auth/login`
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      isEmployeeId
        ? { employee_id: identifier, password }
        : { email: identifier, password },
    ),
    ...credentialsOption(),
  })

  const body = (await res.json().catch(() => ({}))) as {
    role_name?: string | null
    mfa_required?: boolean
    mfa_setup_required?: boolean
    mfa_token?: string | null
    detail?: string
  }

  if (!res.ok) {
    const detail = typeof body.detail === "string" ? body.detail : "Login failed"
    throw new Error(detail)
  }

  const web = isWebPlatform()
  const accessToken = web ? WEB_SESSION_TOKEN : extractCookie(res.headers, "access_token")
  const refreshToken = web ? null : extractCookie(res.headers, "refresh_token")

  if (body.mfa_required) {
    return {
      accessToken: null,
      refreshToken: null,
      roleName: body.role_name ?? null,
      mfaRequired: true,
      mfaSetupRequired: body.mfa_setup_required ?? false,
      mfaToken: body.mfa_token ?? null,
    }
  }

  await storeLogin(schoolUrl, accessToken, refreshToken, generation)

  return {
    accessToken,
    refreshToken,
    roleName: body.role_name ?? null,
    mfaRequired: false,
    mfaSetupRequired: false,
    mfaToken: null,
  }
}

/**
 * Start MFA setup for a pending-login user (no access token needed). Returns
 * the TOTP secret and an otpauth:// provisioning URI for the authenticator app.
 */
export async function mfaBootstrapSetup(
  schoolUrl: string,
  mfaToken: string,
): Promise<MfaBootstrapSetup> {
  const res = await fetch(`${schoolUrl}/api/v1/auth/mfa/bootstrap/setup`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await csrfHeaders(schoolUrl)) },
    body: JSON.stringify({ mfa_token: mfaToken }),
    ...credentialsOption(),
  })
  const body = (await res.json().catch(() => ({}))) as {
    secret?: string
    qr_code_url?: string
    detail?: string
  }
  if (!res.ok) {
    throw new Error(typeof body.detail === "string" ? body.detail : "MFA setup failed")
  }
  return { secret: body.secret ?? "", qrCodeUrl: body.qr_code_url ?? "" }
}

/**
 * Confirm a TOTP code during MFA setup (no access token needed). Returns the
 * single-use backup codes after MFA is enabled.
 */
export async function mfaBootstrapVerify(
  schoolUrl: string,
  mfaToken: string,
  code: string,
): Promise<string[]> {
  const res = await fetch(`${schoolUrl}/api/v1/auth/mfa/bootstrap/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await csrfHeaders(schoolUrl)) },
    body: JSON.stringify({ mfa_token: mfaToken, code }),
    ...credentialsOption(),
  })
  const body = (await res.json().catch(() => ({}))) as {
    backup_codes?: string[]
    detail?: string
  }
  if (!res.ok) {
    throw new Error(typeof body.detail === "string" ? body.detail : "MFA verification failed")
  }
  return body.backup_codes ?? []
}

/**
 * Complete a two-factor login with the short-lived `mfa_token` returned when
 * `mfa_required` is true.
 */
export async function mfaLogin(
  schoolUrl: string,
  mfaToken: string,
  code: string,
): Promise<{ roleName: string | null }> {
  const generation = getSessionGeneration()
  const url = `${schoolUrl}/api/v1/auth/mfa/login`
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await csrfHeaders(schoolUrl)) },
    body: JSON.stringify({ mfa_token: mfaToken, mfa_code: code }),
    ...credentialsOption(),
  })
  const body = (await res.json().catch(() => ({}))) as {
    role_name?: string | null
    detail?: string
  }
  if (!res.ok) {
    throw new Error(typeof body.detail === "string" ? body.detail : "MFA verification failed")
  }
  const web = isWebPlatform()
  const accessToken = web ? WEB_SESSION_TOKEN : extractCookie(res.headers, "access_token")
  const refreshToken = web ? null : extractCookie(res.headers, "refresh_token")
  await storeLogin(schoolUrl, accessToken, refreshToken, generation)
  return { roleName: body.role_name ?? null }
}

/**
 * Exchange a refresh token for a fresh access token (token rotation handled
 * server-side). Returns the new access token or null on failure. On web the
 * HttpOnly refresh cookie is rotated by the browser automatically.
 */
export async function refreshSession(schoolUrl: string, expected?: SessionSnapshot): Promise<string | null> {
  const snapshot = expected ?? await getSessionSnapshot(schoolUrl)
  if (!snapshot || !await isSessionCurrent(snapshot)) return null
  const current = await getSessionSnapshot(schoolUrl)
  const web = isWebPlatform()
  if (!current) return null
  if (!web && !current.refreshToken) return null
  const refreshToken = current.refreshToken
  const res = await fetch(`${schoolUrl}/api/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(web ? {} : { refresh_token: refreshToken }),
    ...credentialsOption(),
  })
  if (!res.ok) return null
  if (web) {
    if (!await isSessionCurrent(snapshot)) return null
    await rotateStoredSession(current, WEB_SESSION_TOKEN, null)
    return WEB_SESSION_TOKEN
  }
  const accessToken = extractCookie(res.headers, "access_token")
  const newRefreshToken = extractCookie(res.headers, "refresh_token")
  if (!accessToken || !await isSessionCurrent(snapshot)) return null
  if (await rotateStoredSession(current, accessToken, newRefreshToken ?? (refreshToken as string))) return accessToken
  return await isSessionCurrent(snapshot) ? (await getSessionSnapshot(schoolUrl))?.accessToken ?? null : null
}
