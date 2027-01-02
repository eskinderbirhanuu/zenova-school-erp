"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Lock, SearchX } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useSession } from "@/lib/session"
import { teamByKey } from "@/lib/team-registry"
import { AppShell } from "@/app/components/AppShell"
import { Badge, Button, PageHeader } from "@/app/components/ui"

/**
 * Common frame for every /team/<key> workspace: access check, page header
 * (name + description from the registry) and optional header badge.
 */
export function TeamWorkspace({ teamKey, children, badge }: { teamKey: string; children: ReactNode; badge?: ReactNode }) {
  const t = useT()
  const router = useRouter()
  const { me } = useSession()
  if (!me) return null
  const def = teamByKey(teamKey)

  if (!def) {
    return (
      <AppShell>
        <div className="card mx-auto mt-10 max-w-md p-8 text-center">
          <SearchX className="mx-auto h-8 w-8 text-subtle" aria-hidden />
          <h1 className="mt-3 text-lg font-semibold text-ink">{t("ws.notFound")}</h1>
          <p className="mt-1.5 text-sm text-muted">{t("login.unknownTeamBody")}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link href={me.is_owner ? "/teams" : `/team/${me.team}`}>
              <Button>{me.is_owner ? t("nav.teamsHub") : t("ws.goMyTeam")}</Button>
            </Link>
          </div>
        </div>
      </AppShell>
    )
  }

  const allowed = me.is_owner || me.team === teamKey
  if (!allowed) {
    return (
      <AppShell>
        <div className="card mx-auto mt-10 max-w-md p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning-50 text-warning-700">
            <Lock className="h-6 w-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-lg font-semibold text-ink">{t("ws.noAccessTitle")}</h1>
          <p className="mt-1.5 text-sm text-muted">{t("ws.noAccessBody")}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Button onClick={() => router.push(`/team/${me.team}`)}>{t("ws.goMyTeam")}</Button>
            {me.is_owner ? (
              <Link href="/teams">
                <Button variant="secondary">{t("nav.teamsHub")}</Button>
              </Link>
            ) : null}
          </div>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <PageHeader title={t(def.nameKey)} subtitle={t(def.descKey)} badge={badge} />
      {children}
    </AppShell>
  )
}

/** Small "read only" badge for the Director workspace. */
export function ReadOnlyBadge() {
  const t = useT()
  return <Badge tone="neutral">{t("ws.readOnly")}</Badge>
}

/** Shared money formatter for team dashboards. */
export function money(value: unknown): string {
  const n = Number(value || 0)
  return `ETB ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function compact(value: unknown): string {
  const n = Number(value || 0)
  if (Math.abs(n) >= 1_000_000) return `ETB ${(n / 1_000_000).toFixed(1)}M`
  if (Math.abs(n) >= 1_000) return `ETB ${(n / 1_000).toFixed(1)}K`
  return money(n)
}

/** Small utility: percentage value like 12.5 -> "12.5%" */
export function pct(value: unknown, digits = 1): string {
  const n = Number(value || 0)
  return `${n.toFixed(digits).replace(/\.0+$/, "")}%`
}
