/**
 * Which network an endpoint belongs to, and how to describe it to a teacher.
 *
 * Pure module (no React Native / Expo imports) so the rules are unit-testable.
 * The classification is display-only: it never changes authorization, and the
 * server is still the authority for what a session may do.
 */

export type EndpointKind = "local" | "cloud"

/** Hostnames that mean "this device" — local by definition. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"])

function isPrivateIpv4(host: string): boolean {
  const parts = host.split(".")
  if (parts.length !== 4) return false
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN))
  if (octets.some((n) => Number.isNaN(n) || n > 255)) return false
  const [a, b] = octets
  if (a === 10) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 169 && b === 254) return true
  return false
}

/**
 * Classify a base URL as a school-local server or a cloud endpoint.
 *
 * Local means: loopback, a private IPv4 range (RFC 1918 / link-local), or a
 * single-label host (e.g. `zenova-server` / `server.local`) that only resolves
 * on the school network. Anything else — including a public hostname or a
 * reverse-proxied school domain — is treated as cloud, which is the honest
 * reading: it was reached over the internet.
 */
export function classifyEndpoint(url: string | null | undefined): EndpointKind {
  const raw = String(url ?? "").trim()
  if (!raw) return "cloud"
  let host: string
  try {
    host = new URL(raw.includes("://") ? raw : `http://${raw}`).hostname.toLowerCase()
  } catch {
    return "cloud"
  }
  if (!host) return "cloud"
  if (LOCAL_HOSTS.has(host)) return "local"
  if (isPrivateIpv4(host)) return "local"
  if (!host.includes(".")) return "local"
  if (host.endsWith(".local") || host.endsWith(".lan") || host.endsWith(".home")) return "local"
  return "cloud"
}

/** i18n key for a connection state (see `src/i18n/index.tsx`). */
export function connectionLabelKey(state: "local" | "cloud" | "offline" | "checking"): string {
  switch (state) {
    case "local":
      return "connectionLocal"
    case "cloud":
      return "connectionCloud"
    case "offline":
      return "connectionOffline"
    default:
      return "connectionChecking"
  }
}
