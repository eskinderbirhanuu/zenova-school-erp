"use client"

import { usePathname } from "next/navigation"
import { RoleLayout } from "@/components/layout/role-layout"
import { RoleGuard } from "@/components/auth/role-guard"
import { ROUTE_GROUP_ACCESS, ROLE_PRIORITY } from "@/config/roles"
import { ROLE_NAV_MAP } from "@/config/navigation"
import type { NavSection } from "@/config/navigation"
import { useAuth } from "@/services/auth-context"

export function RouteGroupShell({ groupKey, children, navOverride }: { groupKey: string; children: React.ReactNode; navOverride?: NavSection[] }) {
  const pathname = usePathname()
  const { user } = useAuth()
  const config = ROUTE_GROUP_ACCESS[groupKey]
  if (!config) return <>{children}</>

  const { allowedRoles, role, bypassPaths } = config
  if (bypassPaths?.some((p) => pathname === p)) return <>{children}</>

  // Sidebar nav follows the signed-in user's best role (e.g. ZENOVA staff in the
  // super-admin group get their own lanes, not the SUPER_ADMIN nav).
  const userRoles = user?.roles?.length ? user.roles : [user?.role].filter(Boolean)
  const navRole = ROLE_PRIORITY.find((r) => userRoles.includes(r) && ROLE_NAV_MAP[r]) || role
  const navItems = navOverride ?? (ROLE_NAV_MAP[navRole as keyof typeof ROLE_NAV_MAP] || [])
  return (
    <RoleGuard allowedRoles={allowedRoles}>
      <RoleLayout role={role} navItems={navItems}>{children}</RoleLayout>
    </RoleGuard>
  )
}
