/**
 * Zenova staff experience — the network half.
 *
 * Staff (ZENOVA employees) sign in against the Control Center, not a school
 * server: `POST {CC}/api/v1/auth/login` mints a bearer token and
 * `GET {CC}/api/v1/monitoring/dashboard` is the fleet overview the staff home
 * screen renders. The token is stored under its own key, separate from the
 * per-school session, so a staff sign-in and a school sign-in can never leak
 * into each other.
 */

import { controlCenterUrl, STAFF_LOGIN_PATH, STAFF_DASHBOARD_PATH, STAFF_SCHOOLS_PATH } from "../config/app"
import { kvGet, kvSet, kvDelete } from "./kv"
import {
  classifyFleetResult,
  classifySchoolsResult,
  classifyStaffLogin,
  isCcUrlUsable,
  parseTokenVerify,
  type FleetFetchOutcome,
  type SchoolsFetchOutcome,
  type StaffFleet,
  type StaffLoginOutcome,
} from "./staffModel"

const STAFF_TOKEN_KEY = "zenova.staffToken"

export type { FleetFetchOutcome, SchoolsFetchOutcome, StaffFleet, StaffLoginOutcome }

export async function getStoredStaffToken(): Promise<string | null> {
  return kvGet(STAFF_TOKEN_KEY)
}

export async function clearStoredStaffToken(): Promise<void> {
  await kvDelete(STAFF_TOKEN_KEY)
}

async function ccRequest(
  path: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ status: number; body: unknown } | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${controlCenterUrl()}${path}`, { ...init, signal: controller.signal })
    let body: unknown = null
    try {
      body = await res.json()
    } catch {
      body = null
    }
    return { status: res.status, body }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Sign a ZENOVA staff member in. Returns the outcome for the screen; the token
 * is persisted only on success.
 */
export async function staffLogin(email: string, password: string): Promise<StaffLoginOutcome> {
  if (!isCcUrlUsable(controlCenterUrl())) return "unconfigured"
  const result = await ccRequest(
    STAFF_LOGIN_PATH,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
    10_000,
  )
  const outcome = classifyStaffLogin(result ? result.status : null)
  const token =
    result && typeof result.body === "object" && result.body !== null
      ? (result.body as Record<string, unknown>).access_token
      : null
  if (outcome === "ok" && typeof token === "string" && token.length > 0) {
    await kvSet(STAFF_TOKEN_KEY, token)
    return "ok"
  }
  return outcome
}

/**
 * Sign out. The CC issues stateless JWTs with no revocation endpoint, so
 * signing out is purely local: the token is dropped and the CC simply stops
 * accepting it once it expires.
 */
export async function staffLogout(): Promise<void> {
  await clearStoredStaffToken()
}

/** Fleet overview, classified by what the screen should do about it. */
export async function fetchStaffFleet(): Promise<FleetFetchOutcome> {
  const token = await getStoredStaffToken()
  // No token on the dashboard is a dead session, not a retryable failure —
  // the only way back in is to sign in again.
  if (!token) return { kind: "expired" }
  if (!isCcUrlUsable(controlCenterUrl())) return { kind: "unavailable" }
  const result = await ccRequest(
    STAFF_DASHBOARD_PATH,
    { method: "GET", headers: { Authorization: `Bearer ${token}` } },
    10_000,
  )
  return classifyFleetResult(result ? result.status : null, result ? result.body : null)
}

/**
 * Per-school drill-down (online status, version, last heartbeat), classified
 * like the fleet overview: a dead session only recovers by signing in again.
 */
export async function fetchStaffSchools(): Promise<SchoolsFetchOutcome> {
  const token = await getStoredStaffToken()
  if (!token) return { kind: "expired" }
  if (!isCcUrlUsable(controlCenterUrl())) return { kind: "unavailable" }
  const result = await ccRequest(
    STAFF_SCHOOLS_PATH,
    { method: "GET", headers: { Authorization: `Bearer ${token}` } },
    10_000,
  )
  return classifySchoolsResult(result ? result.status : null, result ? result.body : null)
}

/** Whether the stored staff token is still accepted by the CC. */
export type StaffVerifyResult = "ok" | "rejected" | "unreachable"

/** Ask the CC whether the stored staff token is still valid (`/auth/verify`). */
export async function verifyStaffToken(): Promise<StaffVerifyResult> {
  const token = await getStoredStaffToken()
  if (!token || !isCcUrlUsable(controlCenterUrl())) return "unreachable"
  const result = await ccRequest(
    "/api/v1/auth/verify",
    { method: "POST", headers: { Authorization: `Bearer ${token}` } },
    10_000,
  )
  if (!result) return "unreachable"
  // ZEN-034: a token the CC rejects must be removed — a stored-but-dead
  // credential otherwise retries forever and keeps presenting bearer access
  // to a revoked session. 5xx is treated as transient and kept.
  if (result.status === 401 || result.status === 403) {
    await clearStoredStaffToken()
    return "rejected"
  }
  if (result.status !== 200) return "unreachable"
  const ok = parseTokenVerify(result.body)
  if (!ok) {
    // 200 but not a valid verify body — treat as poisoned state and clear.
    await clearStoredStaffToken()
    return "rejected"
  }
  return "ok"
}
