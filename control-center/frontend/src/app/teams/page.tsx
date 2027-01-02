"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useSession } from "@/lib/session"
import { TEAMS, type TeamDef } from "@/lib/team-registry"
import { formatCompactMoney, formatNumber } from "@/lib/format"
import { AppShell } from "@/app/components/AppShell"
import { PageHeader, cx } from "@/app/components/ui"

const MONEY_KEYS = new Set(["outstanding", "mrr_estimate", "billed"])

function TeamCard({ team }: { team: TeamDef }) {
  const t = useT()
  const { data } = useApi<any>(`/workspace/${team.key}/overview`)
  const kpis = data?.kpis || {}
  const raw = kpis[team.kpiKey]
  const value = raw === undefined || raw === null ? "—" : MONEY_KEYS.has(team.kpiKey) ? formatCompactMoney(raw) : formatNumber(raw)
  const Icon = team.icon
  return (
    <Link
      href={`/team/${team.key}`}
      className="card group flex flex-col p-4 transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop focus-visible:outline-none"
    >
      <div className="flex items-start gap-3">
        <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-control", team.tint)}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{t(team.nameKey)}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted">{t(team.descKey)}</p>
        </div>
      </div>
      <div className="mt-4 flex items-end justify-between gap-2 border-t border-line pt-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-subtle">{t(team.kpiLabelKey)}</p>
          <p className="tabular text-lg font-semibold text-ink">{value}</p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 group-hover:underline dark:text-brand-300">
          {t("hub.open")}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  )
}

export default function TeamsHubPage() {
  const t = useT()
  const router = useRouter()
  const { me } = useSession()

  useEffect(() => {
    if (me && !me.is_owner) router.replace(`/team/${me.team}`)
  }, [me, router])

  return (
    <AppShell>
      <PageHeader title={t("hub.title")} subtitle={t("hub.subtitle")} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {TEAMS.map((team) => (
          <TeamCard key={team.key} team={team} />
        ))}
      </div>
    </AppShell>
  )
}
