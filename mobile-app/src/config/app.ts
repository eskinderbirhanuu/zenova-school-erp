/**
 * App-level configuration.
 *
 * The Control Center URL is injected at build time via an EXPO_PUBLIC_ env var
 * (e.g. `EXPO_PUBLIC_CONTROL_CENTER_URL=https://cc.zenova.com` in a .env file
 * in this directory). A runtime override (persisted via SecureStore, loaded at
 * boot) takes precedence — this lets a deployment point the app at its own
 * Control Center without rebuilding (R5).
 */
let ccOverride = ""

export function setControlCenterUrlOverride(url: string): void {
  ccOverride = (url ?? "").trim().replace(/\/+$/, "")
}

export function controlCenterUrl(): string {
  if (ccOverride) return ccOverride
  return (process.env.EXPO_PUBLIC_CONTROL_CENTER_URL ?? "").replace(/\/+$/, "")
}

export function isControlCenterConfigured(): boolean {
  return controlCenterUrl().length > 0
}

export const APP_VERSION = "1.0.0"

export const PARTNERS_FEED_PATH = "/api/v1/public/partners"
/** Control Center endpoints used by the Zenova staff experience. */
export const STAFF_LOGIN_PATH = "/api/v1/auth/login"
export const STAFF_DASHBOARD_PATH = "/api/v1/monitoring/dashboard"
export const STAFF_SCHOOLS_PATH = "/api/v1/monitoring/schools"
export const SCHOOLS_FEED_PATH = "/api/v1/public/schools"
export const SCHOOL_RESOLVE_PATH = "/api/v1/public/schools/resolve"
export const REMOTE_CONFIG_PATH = "/api/v1/public/config"

export const FEED_REFRESH_MS = 60 * 60 * 1000 // refresh partner/school feed at most hourly
