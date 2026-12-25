"use client"

import { useAuth } from "@/services/auth-context"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { getBestDashboard } from "@/config/roles"

export function RoleGuard({ allowedRoles, children }: { allowedRoles: string[]; children: React.ReactNode }) {
  const { user, loading, hasRole, authError, refreshAuth } = useAuth()
  const router = useRouter()

  useEffect(() => {
    // Never act on an unresolved or failed auth check: redirecting on a transient
    // failure signed out users whose session was still valid (QA bug B6).
    if (loading || authError) return
    if (!user) {
      router.push("/login")
      return
    }
    const hasAccess = allowedRoles.some((r) => hasRole(r))
    if (!hasAccess) {
      const best = getBestDashboard(user.roles || [user.role || ""])
      if (best) router.push(best)
      else router.push("/unauthorized")
    }
  }, [user, loading, authError, allowedRoles, router, hasRole])

  if (loading) return <LoadingSkeleton />

  if (authError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
        <div className="w-full max-w-sm rounded-lg border bg-card p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-xl">
            Z
          </div>
          <h2 className="text-base font-semibold">Couldn&apos;t verify your session</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The server didn&apos;t answer the session check. Your sign-in is still active — retry to continue.
          </p>
          <button
            onClick={refreshAuth}
            className="mt-4 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!user || !allowedRoles.some((r) => hasRole(r))) return null

  return <>{children}</>
}

function LoadingSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30">
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-xl">Z</div>
        <div className="h-2 w-32 animate-pulse rounded bg-muted-foreground/20" />
        <div className="h-2 w-24 animate-pulse rounded bg-muted-foreground/20" />
      </div>
    </div>
  )
}
