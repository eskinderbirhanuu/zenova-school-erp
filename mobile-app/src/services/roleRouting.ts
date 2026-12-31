/**
 * Role routing for the single APU app.
 *
 * APU serves four experiences: TEACHER, PARENT, STUDENT and the Director
 * dashboard. Every other role (admin, registrar, finance, …) signs in
 * successfully but must NOT be routed into a role experience — the backend
 * remains the authorization
 * authority, and the client must not imply access it does not have.
 *
 * Pure module (no React Native / Expo imports) so the routing rules are
 * unit-testable.
 */

export type SupportedRole = "TEACHER" | "PARENT" | "STUDENT" | "DIRECTOR"

export type PortalId =
  | "parent"
  | "student"
  | "teacher"
  | "director"
  | "announcements"
  | "notifications"
  | "security"

/** Portals that any signed-in user may open regardless of role. */
const COMMON_PORTALS: PortalId[] = ["announcements", "notifications", "security"]

const ROLE_PORTALS: Record<SupportedRole, PortalId[]> = {
  PARENT: ["parent", ...COMMON_PORTALS],
  STUDENT: ["student", ...COMMON_PORTALS],
  TEACHER: ["teacher", ...COMMON_PORTALS],
  DIRECTOR: ["director", ...COMMON_PORTALS],
}

/** Roles a backend may return that mean "staff, not an APU role". */
const STAFF_HINTS = ["ADMIN", "REGISTRAR", "FINANCE", "HR", "LIBRARY", "CAFETERIA", "AUDITOR", "STAFF", "INVENTORY"]

export function normalizeRole(roleName: string | null | undefined): string {
  return String(roleName ?? "").trim().toUpperCase()
}

export function supportedRole(roleName: string | null | undefined): SupportedRole | null {
  const role = normalizeRole(roleName)
  if (role === "TEACHER" || role === "PARENT" || role === "STUDENT" || role === "DIRECTOR") return role
  return null
}

export function isSupportedRole(roleName: string | null | undefined): boolean {
  return supportedRole(roleName) !== null
}

/** True when the role looks like school staff (used for the unsupported copy). */
export function isStaffRole(roleName: string | null | undefined): boolean {
  const role = normalizeRole(roleName)
  if (!role) return false
  return STAFF_HINTS.some((hint) => role.includes(hint))
}

export function portalsForRole(roleName: string | null | undefined): PortalId[] {
  const role = supportedRole(roleName)
  return role ? ROLE_PORTALS[role] : [...COMMON_PORTALS]
}

/**
 * Whether this session may open a portal. Mirrors the role grid so a deep link
 * (push notification) can never open an experience the role does not have.
 */
export function canOpenPortal(roleName: string | null | undefined, portal: PortalId): boolean {
  return portalsForRole(roleName).includes(portal)
}
