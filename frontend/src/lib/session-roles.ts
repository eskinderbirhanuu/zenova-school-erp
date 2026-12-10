// ZEN-008 — roles for page authorisation come from the signed session token,
// never from a cookie that JavaScript can write.
//
// The middleware only needs to *route* pages; the API independently verifies the
// signature and permissions on every call. But the previous source of truth,
// `user_role`, was written from the browser (`auth-context.tsx`), so
// `document.cookie = "user_role=ADMIN"` was enough to render admin pages. The
// access token is HttpOnly and signed, so page scripts cannot mint one.
//
// We decode without verifying: a tampered payload can only produce a page shell
// whose API calls are rejected — the same ceiling as before — while simply
// setting `user_role` no longer works at all.

/** Decode a JWT payload (base64url) without verifying the signature. */
export function decodeJwtPayload(token: string | null | undefined): Record<string, unknown> | null {
  if (!token || typeof token !== "string") return null
  const parts = token.split(".")
  if (parts.length < 2) return null
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=")
    const json =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("binary")
    const decoded = decodeURIComponent(
      json
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    )
    const payload = JSON.parse(decoded)
    return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * Role names carried by an access token.
 *
 * `roles` (list, multi-role accounts) wins; the singular `role` claim keeps
 * tokens minted before this change working until they expire.
 */
export function rolesFromAccessToken(token: string | null | undefined): string[] {
  const payload = decodeJwtPayload(token)
  if (!payload) return []

  const roles = payload.roles
  if (Array.isArray(roles)) {
    const cleaned = roles.filter((r): r is string => typeof r === "string" && r.length > 0)
    if (cleaned.length > 0) return Array.from(new Set(cleaned))
  }

  const role = payload.role
  if (typeof role === "string" && role.length > 0) return [role]

  return []
}
