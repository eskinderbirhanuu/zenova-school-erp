import { clearStoredSession, getSessionGeneration, getSessionSnapshot, isSessionCurrent, normalizeSchoolUrl, rotateStoredSession, setStoredSession, type SessionSnapshot } from "./storage"
import { csrfHeaders } from "./csrf"

async function storeLogin(schoolUrl: string, accessToken: string | null, refreshToken: string | null, generation: number): Promise<void> {
  if (!accessToken) throw new Error("Login did not return an access token")
  const res = await fetch(`${schoolUrl}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${accessToken}` } })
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
 * The school backend keeps browser sessions in HttpOnly cookies. React Native
 * cannot read those reliably, so the app identifies itself as a native client
 * and gets the same tokens in the JSON body.
 */
const NATIVE_JSON_HEADERS = {
  "Content-Type": "application/json",
  "X-Zenova-Client": "native",
}

function tokensFrom(
  headers: Headers,
  body: { access_token?: string | null; refresh_token?: string | null },
): { accessToken: string | null; refreshToken: string | null } {
  return {
    accessToken: body.access_token ?? extractCookie(headers, "access_token"),
    refreshToken: body.refresh_token ?? extractCookie(headers, "refresh_token"),
  }
}

/**
 * Log in against a school's own ZENOVA backend using the existing
 * `POST /api/v1/auth/login` endpoint. The access token is delivered in a
 * Set-Cookie header; we capture it so subsequent calls can use
 * `Authorization: Bearer <token>`.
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
    headers: NATIVE_JSON_HEADERS,
    body: JSON.stringify(
      isEmployeeId
        ? { employee_id: identifier, password }
        : { email: identifier, password },
    ),
  })

  const body = (await res.json().catch(() => ({}))) as {
    role_name?: string | null
    mfa_required?: boolean
    mfa_setup_required?: boolean
    mfa_token?: string | null
    access_token?: string | null
    refresh_token?: string | null
    detail?: string
  }

  if (!res.ok) {
    const detail = typeof body.detail === "string" ? body.detail : "Login failed"
    throw new Error(detail)
  }

  const { accessToken, refreshToken } = tokensFrom(res.headers, body)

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
    credentials: "include",
    body: JSON.stringify({ mfa_token: mfaToken }),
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
    credentials: "include",
    body: JSON.stringify({ mfa_token: mfaToken, code }),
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
    headers: { ...NATIVE_JSON_HEADERS, ...(await csrfHeaders(schoolUrl)) },
    credentials: "include",
    body: JSON.stringify({ mfa_token: mfaToken, mfa_code: code }),
  })
  const body = (await res.json().catch(() => ({}))) as {
    role_name?: string | null
    access_token?: string | null
    refresh_token?: string | null
    detail?: string
  }
  if (!res.ok) {
    throw new Error(typeof body.detail === "string" ? body.detail : "MFA verification failed")
  }
  const { accessToken, refreshToken } = tokensFrom(res.headers, body)
  await storeLogin(schoolUrl, accessToken, refreshToken, generation)
  return { roleName: body.role_name ?? null }
}

/**
 * Exchange a refresh token for a fresh access token (token rotation handled
 * server-side). Returns the new access token or null on failure.
 */
export async function refreshSession(schoolUrl: string, expected?: SessionSnapshot): Promise<string | null> {
  const snapshot = expected ?? await getSessionSnapshot(schoolUrl)
  if (!snapshot || !await isSessionCurrent(snapshot)) return null
  const current = await getSessionSnapshot(schoolUrl)
  if (!current?.refreshToken) return null
  const refreshToken = current.refreshToken
  const res = await fetch(`${schoolUrl}/api/v1/auth/refresh`, {
    method: "POST",
    headers: NATIVE_JSON_HEADERS,
    body: JSON.stringify({ refresh_token: refreshToken }),
  })
  if (!res.ok) return null
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string | null
    refresh_token?: string | null
  }
  const { accessToken, refreshToken: newRefreshToken } = tokensFrom(res.headers, body)
  if (!accessToken || !await isSessionCurrent(snapshot)) return null
  if (await rotateStoredSession(current, accessToken, newRefreshToken ?? refreshToken)) return accessToken
  return await isSessionCurrent(snapshot) ? (await getSessionSnapshot(schoolUrl))?.accessToken ?? null : null
}
