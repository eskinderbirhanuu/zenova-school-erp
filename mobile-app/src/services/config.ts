import { controlCenterUrl } from "../config/app"

/** Languages the ZENOVA announcement bar can carry. */
export type AnnouncementLanguage = "en" | "am" | "om" | "ti"

export const ANNOUNCEMENT_LANGUAGES: AnnouncementLanguage[] = ["en", "am", "om", "ti"]
export const ANNOUNCEMENT_MAX_LENGTH = 280

/**
 * ZENOVA's own announcement (separate from the partner strip): one short line
 * per language, set in the Control Center `remote_config.json`. Off by default;
 * the app renders nothing until it is enabled with text.
 */
export interface AnnouncementConfig {
  enabled: boolean
  text: Record<AnnouncementLanguage, string>
}

export interface RemoteConfig {
  minimum_version: string
  recommended_version: string
  maintenance_mode: boolean
  message: string
  features: Record<string, boolean>
  announcement: AnnouncementConfig
}

function emptyAnnouncementText(): Record<AnnouncementLanguage, string> {
  return { en: "", am: "", om: "", ti: "" }
}

export function defaultAnnouncement(): AnnouncementConfig {
  return { enabled: false, text: emptyAnnouncementText() }
}

/** Validate the announcement block from the wire (trim, cap, drop unknown keys). */
export function normalizeAnnouncement(raw: unknown): AnnouncementConfig {
  const out = defaultAnnouncement()
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out
  const block = raw as Record<string, unknown>
  out.enabled = block.enabled === true
  const source = block.text
  if (source && typeof source === "object" && !Array.isArray(source)) {
    const map = source as Record<string, unknown>
    for (const lang of ANNOUNCEMENT_LANGUAGES) {
      const value = map[lang]
      if (typeof value === "string") out.text[lang] = value.trim().slice(0, ANNOUNCEMENT_MAX_LENGTH)
    }
  }
  return out
}

/** The announcement line for the active language, or null when nothing to show. */
export function pickAnnouncement(config: AnnouncementConfig | null | undefined, language: string): string | null {
  if (!config || !config.enabled) return null
  const lang = (ANNOUNCEMENT_LANGUAGES as string[]).includes(language) ? (language as AnnouncementLanguage) : "en"
  const line = (config.text[lang] || config.text.en || "").trim()
  return line ? line : null
}

export function fallbackConfig(): RemoteConfig {
  return {
    minimum_version: "1.0.0",
    recommended_version: "1.0.0",
    maintenance_mode: false,
    message: "",
    features: {},
    announcement: defaultAnnouncement(),
  }
}

/**
 * Fetch the global remote configuration for the app (version gating,
 * maintenance mode, feature flags, announcement). Falls back to defaults on any
 * failure so the app never hard-blocks users because of a network hiccup.
 */
export async function fetchRemoteConfig(): Promise<RemoteConfig> {
  if (!controlCenterUrl()) return fallbackConfig()
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    const res = await fetch(`${controlCenterUrl()}/api/v1/public/config`, {
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return fallbackConfig()
    const body = (await res.json()) as Partial<RemoteConfig>
    return {
      minimum_version: body.minimum_version ?? "1.0.0",
      recommended_version: body.recommended_version ?? "1.0.0",
      maintenance_mode: body.maintenance_mode ?? false,
      message: body.message ?? "",
      features: body.features ?? {},
      announcement: normalizeAnnouncement(body.announcement),
    }
  } catch {
    return fallbackConfig()
  }
}

/**
 * Compare dotted version strings ("1.2.3" >= "1.0.0").
 */
export function isVersionAtLeast(current: string, minimum: string): boolean {
  const parse = (v: string) => v.split(".").map((n) => parseInt(n, 10) || 0)
  const a = parse(current)
  const b = parse(minimum)
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0
    const bv = b[i] ?? 0
    if (av > bv) return true
    if (av < bv) return false
  }
  return true
}
