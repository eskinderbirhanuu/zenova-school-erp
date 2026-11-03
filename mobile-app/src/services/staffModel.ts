/**
 * Zenova staff experience — the pure half.
 *
 * The staff login talks to the ZENOVA Control Center (`POST /api/v1/auth/login`,
 * bearer-token sessions) and the staff dashboard reads the fleet overview
 * (`GET /api/v1/monitoring/dashboard`). The network calls live in `staff.ts`;
 * everything that can be decided without React Native or a fetch lives here so
 * the rules are unit-testable in `node --test`.
 */

/** Normalise a Control Center base URL: trim, strip scheme/trailing slash, lowercase host part. */
export function normalizeCcUrl(url: string): string {
  return (url ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "")
}

/** A base URL is usable when it at least looks like a host (dot or localhost). */
export function isCcUrlUsable(url: string): boolean {
  const normalized = normalizeCcUrl(url)
  return normalized.includes(".") || normalized.startsWith("localhost")
}

/** Why a staff sign-in attempt ended the way it did. */
export type StaffLoginOutcome = "ok" | "invalid" | "rate_limited" | "unconfigured" | "network"

/** Map a fetch outcome (status or a thrown error) to what the screen shows. */
export function classifyStaffLogin(status: number | null): StaffLoginOutcome {
  if (status === null) return "network"
  if (status === 401 || status === 403) return "invalid"
  if (status === 429) return "rate_limited"
  if (status >= 200 && status < 300) return "ok"
  return "network"
}

/** Fleet overview as the Control Center reports it. */
export interface StaffFleet {
  totalCustomers: number
  activeLicenses: number
  onlineNow: number
  /** Presence window the `onlineNow` count is valid for, in minutes. */
  onlineWindowMinutes: number
}

/** Defensive parse of `GET /api/v1/monitoring/dashboard`; unknown shapes become null. */
export function parseFleetDashboard(payload: unknown): StaffFleet | null {
  if (typeof payload !== "object" || payload === null) return null
  const body = payload as Record<string, unknown>
  const num = (value: unknown): number | null =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null
  const totalCustomers = num(body.total_customers)
  const activeLicenses = num(body.active_licenses)
  const onlineNow = num(body.online_now)
  if (totalCustomers === null || activeLicenses === null || onlineNow === null) return null
  return {
    totalCustomers,
    activeLicenses,
    onlineNow,
    onlineWindowMinutes: num(body.online_window_minutes) ?? 120,
  }
}

/** True when the signed-in staff token is still accepted (CC `/auth/verify`). */
export function parseTokenVerify(payload: unknown): boolean {
  if (typeof payload !== "object" || payload === null) return false
  return (payload as Record<string, unknown>).valid === true
}

/** What a fleet fetch ended as, from the screen's point of view. */
export type FleetFetchOutcome =
  | { kind: "ok"; fleet: StaffFleet }
  | { kind: "expired" } // 401/403 — the CC no longer accepts the token
  | { kind: "unavailable" } // network failure, 5xx, malformed payload

/**
 * Pure mapping of a fleet HTTP result to what the screen should do. A 401/403
 * means the session is dead (the CC's JWTs expire); everything else that is
 * not a 200 with a valid payload is a transient failure worth retrying.
 */
export function classifyFleetResult(status: number | null, body: unknown): FleetFetchOutcome {
  if (status === 401 || status === 403) return { kind: "expired" }
  if (status !== 200) return { kind: "unavailable" }
  const fleet = parseFleetDashboard(body)
  return fleet ? { kind: "ok", fleet } : { kind: "unavailable" }
}

/**
 * One school as the CC's per-school drill-down reports it
 * (`GET /api/v1/monitoring/schools`).
 */
export interface FleetSchool {
  id: number
  name: string
  schoolCode: string
  /** Version the school reported with its heartbeat (may be empty). */
  version: string
  /** Heard from within the CC's presence window (mirrors the dashboard count). */
  online: boolean
  /** ISO instant of the last heartbeat, UTC-labelled; null when never reported. */
  lastSeenAt: string | null
}

/** Defensive parse of the drill-down payload; a malformed list is null. */
export function parseFleetSchools(payload: unknown): FleetSchool[] | null {
  if (typeof payload !== "object" || payload === null) return null
  const body = payload as Record<string, unknown>
  if (!Array.isArray(body.schools)) return null
  const schools: FleetSchool[] = []
  for (const raw of body.schools) {
    if (typeof raw !== "object" || raw === null) return null
    const row = raw as Record<string, unknown>
    if (typeof row.id !== "number" || !Number.isFinite(row.id)) return null
    if (typeof row.name !== "string") return null
    schools.push({
      id: row.id,
      name: row.name,
      schoolCode: typeof row.school_code === "string" ? row.school_code : "",
      version: typeof row.version === "string" ? row.version : "",
      online: row.online === true,
      lastSeenAt:
        typeof row.last_seen_at === "string" && row.last_seen_at.length > 0
          ? row.last_seen_at
          : null,
    })
  }
  return schools
}

/** What a drill-down fetch ended as, from the screen's point of view. */
export type SchoolsFetchOutcome =
  | { kind: "ok"; schools: FleetSchool[]; onlineWindowMinutes: number }
  | { kind: "expired" }
  | { kind: "unavailable" }

/** Pure mapping of the drill-down HTTP result, mirroring `classifyFleetResult`. */
export function classifySchoolsResult(status: number | null, body: unknown): SchoolsFetchOutcome {
  if (status === 401 || status === 403) return { kind: "expired" }
  if (status !== 200) return { kind: "unavailable" }
  if (typeof body !== "object" || body === null) return { kind: "unavailable" }
  const windowRaw = (body as Record<string, unknown>).online_window_minutes
  const onlineWindowMinutes =
    typeof windowRaw === "number" && Number.isFinite(windowRaw) && windowRaw > 0
      ? windowRaw
      : 120
  const schools = parseFleetSchools(body)
  return schools ? { kind: "ok", schools, onlineWindowMinutes } : { kind: "unavailable" }
}

/** Online schools first; within each group, most recently heard from first. */
export function sortSchoolsForDrilldown(schools: FleetSchool[]): FleetSchool[] {
  const ts = (s: FleetSchool): number => {
    if (!s.lastSeenAt) return Number.NEGATIVE_INFINITY
    const t = Date.parse(s.lastSeenAt)
    return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t
  }
  return [...schools].sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1
    if (ts(b) !== ts(a)) return ts(b) - ts(a)
    return a.name.localeCompare(b.name)
  })
}

/** Relative last-seen bucket, keyed for i18n with its placeholder count. */
export type LastSeenKey = "lastSeenNever" | "lastSeenMinutes" | "lastSeenHours" | "lastSeenDays"
export interface LastSeenBucket {
  key: LastSeenKey
  count: number
}

/**
 * Age of the last heartbeat relative to `nowMs`. An unparseable or missing
 * timestamp reads as "never" — the honest answer for a school that has not
 * reported anything the device can interpret.
 */
export function classifyLastSeen(lastSeenAt: string | null, nowMs: number): LastSeenBucket {
  if (!lastSeenAt) return { key: "lastSeenNever", count: 0 }
  const at = Date.parse(lastSeenAt)
  if (Number.isNaN(at) || nowMs < at) return { key: "lastSeenNever", count: 0 }
  const minutes = Math.floor((nowMs - at) / 60_000)
  if (minutes < 60) return { key: "lastSeenMinutes", count: Math.max(1, minutes) }
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return { key: "lastSeenHours", count: hours }
  return { key: "lastSeenDays", count: Math.floor(hours / 24) }
}

/** The i18n keys the fleet helpers need — a stub translator keeps them testable. */
export type FleetKey =
  | "fleetSchools"
  | "fleetLicenses"
  | "fleetOnline"
  | "fleetWindow"
  | "fleetSchoolsHeading"
  | "fleetNoSchools"
  | "schoolOnline"
  | "schoolOffline"
  | "lastSeenNever"
  | "lastSeenMinutes"
  | "lastSeenHours"
  | "lastSeenDays"
export type FleetT = (key: FleetKey) => string

/** Substitute `{count}` in a translation template. */
export function formatCount(template: string, count: number): string {
  return template.replace("{count}", String(count))
}

/** The one-line fleet caption under the dashboard header. */
export function fleetSummaryLine(fleet: StaffFleet, t: FleetT): string {
  return [
    formatCount(t("fleetSchools"), fleet.totalCustomers),
    formatCount(t("fleetLicenses"), fleet.activeLicenses),
    formatCount(t("fleetOnline"), fleet.onlineNow),
  ].join(" · ")
}

/** Caption explaining what "online" means (the CC presence window). */
export function fleetWindowLine(fleet: StaffFleet, t: FleetT): string {
  return formatCount(t("fleetWindow"), fleet.onlineWindowMinutes)
}
