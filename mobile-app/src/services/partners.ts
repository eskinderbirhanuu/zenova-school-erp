import { FALLBACK_PARTNERS } from "../config/partners"
import type { Partner } from "../config/partners"
import { controlCenterUrl, PARTNERS_FEED_PATH } from "../config/app"
import { PARTNER_FEED_CACHE, readCachedFeed, writeCachedFeed } from "./storage"
import { kvGet, kvSet } from "./kv"

/**
 * Partner feed (Control Center `GET /api/v1/public/partners`).
 *
 * Wire shape: `{ partners: Partner[], show_to_students?: boolean }`; a bare
 * array is still accepted for older Control Centers and cached feeds. Every
 * field is validated on the client as well: trimmed, length-limited, https-only
 * for `logo`/`url`, inactive or out-of-schedule items are ignored, unknown
 * fields are dropped, and the list is ordered by `sort_order`.
 *
 * Privacy: no device id, no tracking, no third-party calls — the app only calls
 * the school's Control Center feed and (when the user asks) the partner's own
 * https link.
 */

export const PARTNER_LIMITS = {
  name: 80,
  tagline: 120,
  description: 400,
  partners: 20,
} as const

/** How long "Hide for today" keeps the strip hidden. */
export const PARTNER_HIDE_FOR_MS = 24 * 60 * 60 * 1000
const PARTNER_HIDE_KEY = "zenova.partners.hiddenUntil"
const SHOW_TO_STUDENTS_KEY = "zenova.partners.showToStudents"

export interface PartnerFeed {
  partners: Partner[]
  /** Control Center flag `show_to_students` (default false — the portal is for minors). */
  showToStudents: boolean
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  return trimmed.slice(0, max)
}

/** https-only links; anything else is dropped rather than opened. */
export function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string") return false
  const trimmed = value.trim()
  if (!trimmed.toLowerCase().startsWith("https://")) return false
  try {
    const url = new URL(trimmed)
    return url.protocol === "https:" && Boolean(url.hostname)
  } catch {
    return false
  }
}

function timeBound(value: unknown): number | null {
  if (typeof value !== "string" || !value.trim()) return null
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : null
}

interface SanitizedEntry {
  partner: Partner
  order: number
}

function sanitizeEntry(raw: unknown, now: number): SanitizedEntry | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const item = raw as Record<string, unknown>
  const name = cleanText(item.name, PARTNER_LIMITS.name)
  if (!name) return null
  if (item.active === false) return null
  const start = timeBound(item.start_at)
  const end = timeBound(item.end_at)
  if (start !== null && now < start) return null
  if (end !== null && now > end) return null

  // Only keys that are actually present are emitted, so an already-clean item
  // round-trips unchanged (the cache and the tests compare deep equality).
  const partner: Partner = { name }
  const tagline = cleanText(item.tagline, PARTNER_LIMITS.tagline)
  if (tagline) partner.tagline = tagline
  const description = cleanText(item.description, PARTNER_LIMITS.description)
  if (description) partner.description = description
  if (isHttpsUrl(item.logo)) partner.logo = item.logo.trim()
  if (isHttpsUrl(item.url)) partner.url = item.url.trim()

  const order =
    typeof item.sort_order === "number" && Number.isFinite(item.sort_order) ? item.sort_order : 0
  return { partner, order }
}

/** Validate one partner item; null when it must not be shown. */
export function sanitizePartner(raw: unknown, now = Date.now()): Partner | null {
  return sanitizeEntry(raw, now)?.partner ?? null
}

/**
 * Validate a whole feed (object `{partners, show_to_students}` or legacy array).
 * Returns the displayable partners ordered by `sort_order`.
 */
export function sanitizePartnerFeed(raw: unknown, now = Date.now()): PartnerFeed {
  const source: Record<string, unknown> = Array.isArray(raw)
    ? { partners: raw }
    : raw && typeof raw === "object"
      ? (raw as Record<string, unknown>)
      : {}
  const list = Array.isArray(source.partners) ? source.partners : []
  const entries = list
    .map((item) => sanitizeEntry(item, now))
    .filter((entry): entry is SanitizedEntry => entry !== null)
  // Array.prototype.sort is stable, so equal orders keep feed order.
  entries.sort((a, b) => a.order - b.order)
  return {
    partners: entries.slice(0, PARTNER_LIMITS.partners).map((entry) => entry.partner),
    showToStudents: source.show_to_students === true,
  }
}

function hasPartnerArray(raw: unknown): boolean {
  return Array.isArray(raw) || (Boolean(raw) && typeof raw === "object" && Array.isArray((raw as Record<string, unknown>).partners))
}

async function readShowToStudents(): Promise<boolean> {
  try {
    return (await kvGet(SHOW_TO_STUDENTS_KEY)) === "true"
  } catch {
    return false
  }
}

async function rememberShowToStudents(value: boolean): Promise<void> {
  try {
    await kvSet(SHOW_TO_STUDENTS_KEY, value ? "true" : "false")
  } catch {
    // Preference storage is best-effort; default false already protects minors.
  }
}

async function fromCacheOrFallback(): Promise<PartnerFeed> {
  const cached = await readCachedFeed<unknown>(PARTNER_FEED_CACHE)
  const fromCache = sanitizePartnerFeed(cached ?? []).partners
  let partners = fromCache
  if (!partners.length) {
    // The bundled list is written to the cache too, so a later offline launch
    // still has something to show (same behaviour as before the redesign).
    partners = sanitizePartnerFeed(FALLBACK_PARTNERS).partners
    await writeCachedFeed(PARTNER_FEED_CACHE, partners)
  }
  return { partners, showToStudents: await readShowToStudents() }
}

/**
 * Fetch the partner feed with its flags. Falls back to the cache, then to the
 * bundled list when the Control Center is unreachable or not configured.
 */
export async function fetchPartnerFeedData(): Promise<PartnerFeed> {
  if (!controlCenterUrl()) return fromCacheOrFallback()

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(`${controlCenterUrl()}${PARTNERS_FEED_PATH}`, { signal: controller.signal })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`feed responded ${res.status}`)
    const body: unknown = await res.json()
    if (!hasPartnerArray(body)) throw new Error("feed has no partners array")
    const feed = sanitizePartnerFeed(body)
    await writeCachedFeed(PARTNER_FEED_CACHE, feed.partners)
    await rememberShowToStudents(feed.showToStudents)
    return feed
  } catch {
    return fromCacheOrFallback()
  }
}

/**
 * Backwards-compatible helper: just the displayable partners.
 */
export async function fetchPartnerFeed(): Promise<Partner[]> {
  return (await fetchPartnerFeedData()).partners
}

/* ---------------------------------------------------------------------------
   Local preferences: "Hide for today" and the visibility rules.
   ------------------------------------------------------------------------ */

/** A stored hidden-until timestamp hides the strip only while it is in the future. */
export function isPartnerStripHidden(
  hiddenUntil: number | string | null | undefined,
  now = Date.now(),
): boolean {
  const until = typeof hiddenUntil === "string" ? Number(hiddenUntil) : hiddenUntil
  return typeof until === "number" && Number.isFinite(until) && until > now
}

export async function readPartnerStripHiddenUntil(): Promise<number | null> {
  try {
    const raw = await kvGet(PARTNER_HIDE_KEY)
    const until = raw ? Number(raw) : Number.NaN
    return Number.isFinite(until) ? until : null
  } catch {
    return null
  }
}

export async function hidePartnerStripForToday(now = Date.now()): Promise<number> {
  const until = now + PARTNER_HIDE_FOR_MS
  try {
    await kvSet(PARTNER_HIDE_KEY, String(until))
  } catch {
    // Best-effort: the strip stays hidden for this session through state anyway.
  }
  return until
}

export type PartnerStripScreen =
  | "school"
  | "login"
  | "home"
  | "mfa"
  | "update"
  | "staffLogin"
  | "staffDashboard"
  | "portal"

export interface PartnerStripVisibility {
  screen: PartnerStripScreen
  roleName?: string | null
  keyboardVisible?: boolean
  showToStudents?: boolean
  hiddenUntil?: number | null
  now?: number
}

/**
 * Where the strip may show:
 *  - school-select, login and home (parents, teachers, staff);
 *  - never while the keyboard is open or after "Hide for today";
 *  - never on MFA, update-required, staff login, portals (payment/receipt/QR/…);
 *  - a STUDENT sees it only when the Control Center flag `show_to_students` is on.
 */
export function canShowPartnerStrip(input: PartnerStripVisibility): boolean {
  const { screen, roleName, keyboardVisible, showToStudents = false, hiddenUntil, now = Date.now() } = input
  if (keyboardVisible) return false
  if (isPartnerStripHidden(hiddenUntil, now)) return false
  if (screen === "school" || screen === "login") return true
  if (screen === "home") {
    if (!roleName) return false
    if (roleName.toUpperCase() === "STUDENT") return showToStudents === true
    return true
  }
  return false
}
