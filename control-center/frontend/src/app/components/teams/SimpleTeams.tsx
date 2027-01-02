"use client"

import { useState } from "react"
import { BadgeCheck, Handshake, Megaphone, Rocket, ShieldAlert, ShieldCheck } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi } from "@/lib/session"
import { formatDate, formatRelative } from "@/lib/format"
import { Badge, Banner, Card, CardHeader, EmptyState, StatCard, Tabs, type Tone } from "@/app/components/ui"
import { ChartCard, Donut, HBars } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace, pct } from "./common"

function Loading() {
  return (
    <div className="space-y-3">
      <div className="skeleton h-24 w-full" />
      <div className="skeleton h-48 w-full" />
    </div>
  )
}

/* ── Implementation ──────────────────────────────────────────────────────── */

const STAGE_TONE: Record<string, Tone> = { live: "success", installed: "brand", onboarding: "warning", not_started: "neutral" }

export function ImplementationTeam() {
  const t = useT()
  const { data, loading, error } = useApi<any>("/workspace/implementation/overview")
  const k = data?.kpis || {}
  const rows: any[] = data?.schools || []

  return (
    <TeamWorkspace teamKey="implementation">
      {error ? <Banner tone="danger" className="mb-4">{error}</Banner> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label={t("impl.kpiSchools")} value={k.schools ?? 0} icon={Rocket} tone="brand" loading={loading} />
        <StatCard label={t("impl.kpiLive")} value={k.live ?? 0} tone="success" loading={loading} />
        <StatCard label={t("impl.kpiInProgress")} value={k.in_progress ?? 0} tone="warning" loading={loading} />
        <StatCard label={t("impl.kpiNotStarted")} value={k.not_started ?? 0} loading={loading} />
        <StatCard label={t("impl.kpiNew")} value={k.new_last_30_days ?? 0} tone="info" loading={loading} />
      </div>
      {data?.note ? <Banner tone="neutral" className="mt-4">{data.note || t("impl.note")}</Banner> : null}
      {loading ? (
        <div className="mt-6"><Loading /></div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-4">
          <ChartCard title={t("common.stage")}>
            <Donut data={(data?.by_stage || []).map((s: any) => ({ name: t(`impl.stage.${s.stage}`), value: s.count }))} height={230} />
          </ChartCard>
          <div className="lg:col-span-3">
            <DataTable
              rows={rows}
              rowKey={(r) => r.id}
              pageSize={10}
              searchable={(r) => `${r.name} ${r.school_code}`}
              emptyTitle={t("schools.emptyTitle")}
              mobileTitle={(r) => r.name}
              columns={[
                {
                  key: "name",
                  header: t("common.school"),
                  render: (r) => (
                    <div>
                      <p className="font-medium text-ink">{r.name}</p>
                      <p className="font-mono text-xs text-subtle">{r.school_code}</p>
                    </div>
                  ),
                  sortValue: (r) => r.name,
                },
                { key: "stage", header: t("common.stage"), render: (r) => <Badge tone={STAGE_TONE[r.stage] || "neutral"} dot>{t(`impl.stage.${r.stage}`)}</Badge>, sortValue: (r) => r.stage },
                { key: "presence", header: t("schools.presence"), render: (r) => <Badge tone={r.presence === "online" ? "success" : r.presence === "stale" ? "warning" : "danger"}>{t(`ops.presence.${r.presence}`)}</Badge> },
                { key: "licence", header: t("schools.licence"), render: (r) => <Badge tone={r.licence_status === "active" ? "success" : "warning"}>{t(`lic.status.${r.licence_status || "unknown"}`)}</Badge> },
                { key: "seen", header: t("schools.lastSeen"), render: (r) => <span className="text-xs text-muted">{r.last_seen_at ? formatRelative(r.last_seen_at) : "—"}</span>, sortValue: (r) => r.last_seen_at || "" },
              ]}
            />
          </div>
        </div>
      )}
    </TeamWorkspace>
  )
}

/* ── Customer Success ────────────────────────────────────────────────────── */

function scoreTone(score: number): Tone {
  if (score >= 70) return "success"
  if (score >= 40) return "warning"
  return "danger"
}

export function CustomerSuccessTeam() {
  const t = useT()
  const { data, loading, error } = useApi<any>("/workspace/customer-success/overview")
  const [tab, setTab] = useState("health")
  const k = data?.kpis || {}
  const health: any[] = data?.health || []
  const renewals: any[] = data?.renewals || []

  return (
    <TeamWorkspace teamKey="customer-success">
      {error ? <Banner tone="danger" className="mb-4">{error}</Banner> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard label={t("cs.kpiSchools")} value={k.schools ?? 0} loading={loading} tone="brand" />
        <StatCard label={t("cs.kpiHealthy")} value={k.healthy ?? 0} tone="success" loading={loading} />
        <StatCard label={t("cs.kpiWatch")} value={k.watch ?? 0} tone="warning" loading={loading} />
        <StatCard label={t("cs.kpiAtRisk")} value={k.at_risk ?? 0} tone="danger" loading={loading} />
        <StatCard label={t("cs.kpiRenewals30")} value={k.renewals_30 ?? 0} loading={loading} />
        <StatCard label={t("cs.kpiRenewals90")} value={k.renewals_90 ?? 0} loading={loading} />
      </div>
      <Tabs
        className="mb-5 mt-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "health", label: t("cs.health"), count: health.length },
          { id: "renewals", label: t("cs.renewals"), count: renewals.length },
        ]}
      />
      {loading ? (
        <Loading />
      ) : tab === "health" ? (
        <div className="grid gap-6 lg:grid-cols-4">
          <ChartCard title={t("cs.health")}>
            <Donut
              data={[
                { name: t("cs.kpiHealthy"), value: k.healthy || 0 },
                { name: t("cs.kpiWatch"), value: k.watch || 0 },
                { name: t("cs.kpiAtRisk"), value: k.at_risk || 0 },
              ].filter((d) => d.value > 0)}
              height={230}
              colors={["#12b76a", "#f79009", "#d92d20"]}
            />
          </ChartCard>
          <div className="lg:col-span-3">
            <DataTable
              rows={health}
              rowKey={(r) => r.id}
              pageSize={10}
              searchable={(r) => r.name}
              emptyTitle={t("schools.emptyTitle")}
              mobileTitle={(r) => r.name}
              columns={[
                { key: "name", header: t("common.school"), render: (r) => <span className="font-medium text-ink">{r.name}</span>, sortValue: (r) => r.name },
                {
                  key: "score",
                  header: t("cs.score"),
                  render: (r) => (
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-panel2">
                        <div className={`h-full rounded-full ${r.health_score >= 70 ? "bg-success-500" : r.health_score >= 40 ? "bg-warning-500" : "bg-danger-500"}`} style={{ width: `${Math.max(0, Math.min(100, r.health_score))}%` }} />
                      </div>
                      <Badge tone={scoreTone(r.health_score)}>{r.health_score}</Badge>
                    </div>
                  ),
                  sortValue: (r) => r.health_score,
                },
                {
                  key: "reasons",
                  header: t("cs.reasons"),
                  render: (r) => (
                    <div className="flex flex-wrap gap-1">
                      {(r.reasons || []).length === 0 ? <span className="text-xs text-subtle">—</span> : (r.reasons || []).map((reason: string, i: number) => <Badge key={i} tone="neutral">{reason}</Badge>)}
                    </div>
                  ),
                },
                { key: "presence", header: t("schools.presence"), render: (r) => <Badge tone={r.presence === "online" ? "success" : r.presence === "stale" ? "warning" : "danger"} dot>{t(`ops.presence.${r.presence}`)}</Badge> },
                { key: "expires", header: t("lic.expires"), render: (r) => <span className="tabular text-xs">{r.licence_expires_at ? formatDate(r.licence_expires_at) : "—"}</span>, sortValue: (r) => r.licence_expires_at || "" },
              ]}
            />
          </div>
        </div>
      ) : (
        <DataTable
          rows={renewals}
          rowKey={(r) => r.licence_id}
          pageSize={12}
          searchable={(r) => r.school}
          emptyTitle={t("common.empty")}
          mobileTitle={(r) => r.school}
          columns={[
            { key: "school", header: t("lic.school"), render: (r) => <span className="font-medium text-ink">{r.school}</span>, sortValue: (r) => r.school },
            { key: "plan", header: t("lic.plan"), render: (r) => r.plan },
            { key: "expires", header: t("lic.expires"), render: (r) => <span className="tabular text-xs">{formatDate(r.expires_at)}</span>, sortValue: (r) => r.expires_at || "" },
            { key: "days", header: t("cs.daysLeft"), align: "right", render: (r) => <Badge tone={r.days_left <= 14 ? "danger" : r.days_left <= 30 ? "warning" : "neutral"}>{r.days_left}</Badge>, sortValue: (r) => r.days_left },
            { key: "seats", header: t("lic.seats"), align: "right", render: (r) => <span className="tabular">{r.seats}</span> },
          ]}
        />
      )}
    </TeamWorkspace>
  )
}

/* ── Security ────────────────────────────────────────────────────────────── */

export function SecurityTeam() {
  const t = useT()
  const { data, loading, error } = useApi<any>("/workspace/security/overview")
  const [tab, setTab] = useState("staff")
  const k = data?.kpis || {}
  const staff: any[] = data?.staff || []
  const withoutMfa: any[] = data?.without_mfa || []
  const failed: any[] = data?.failed_logins || []
  const privileged: any[] = data?.recent_privileged || []
  const checklist: any[] = data?.checklist || []

  return (
    <TeamWorkspace teamKey="security">
      {error ? <Banner tone="danger" className="mb-4">{error}</Banner> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label={t("sec.kpiStaff")} value={k.staff ?? 0} loading={loading} tone="brand" />
        <StatCard label={t("sec.kpiMfaCoverage")} value={pct(k.mfa_coverage)} icon={ShieldCheck} tone={Number(k.mfa_coverage) >= 100 ? "success" : "warning"} loading={loading} />
        <StatCard label={t("sec.kpiWithoutMfa")} value={k.without_mfa ?? 0} icon={ShieldAlert} tone={Number(k.without_mfa) > 0 ? "danger" : "success"} loading={loading} />
        <StatCard label={t("sec.kpiFailedLogins")} value={k.failed_logins_30d ?? 0} loading={loading} />
        <StatCard label={t("sec.kpiPrivileged")} value={k.privileged_events ?? 0} loading={loading} tone="gold" />
      </div>
      <div className="mb-4 mt-6">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "staff", label: t("sec.staff"), count: staff.length },
            { id: "checklist", label: t("sec.checklist"), count: checklist.length },
            { id: "privileged", label: t("sec.privileged"), count: privileged.length },
            { id: "failed", label: t("sec.failedLogins"), count: failed.length },
          ]}
        />
      </div>
      {loading ? (
        <Loading />
      ) : tab === "staff" ? (
        <DataTable
          rows={staff}
          rowKey={(r) => r.id}
          pageSize={12}
          searchable={(r) => `${r.email} ${r.team}`}
          emptyTitle={t("staff.empty")}
          mobileTitle={(r) => r.email}
          columns={[
            { key: "email", header: t("staff.email"), render: (r) => <span className="font-medium text-ink">{r.email}</span>, sortValue: (r) => r.email },
            { key: "team", header: t("staff.team"), render: (r) => <Badge tone={r.team === "owner" ? "gold" : "brand"}>{r.team === "owner" ? t("nav.owner") : t(`team.${r.team}`)}</Badge> },
            { key: "status", header: t("staff.status"), render: (r) => <Badge tone={r.is_active ? "success" : "neutral"} dot>{r.is_active ? t("staff.active") : t("staff.inactive")}</Badge> },
            { key: "mfa", header: t("staff.mfa"), render: (r) => <Badge tone={r.mfa_enabled ? "success" : "danger"}>{r.mfa_enabled ? t("staff.enrolled") : t("staff.notEnrolled")}</Badge> },
            { key: "last", header: t("staff.lastLogin"), render: (r) => <span className="text-xs text-muted">{r.last_login_at ? formatRelative(r.last_login_at) : t("staff.never")}</span>, sortValue: (r) => r.last_login_at || "" },
          ]}
        />
      ) : tab === "checklist" ? (
        <Card className="max-w-xl">
          <CardHeader title={t("sec.checklist")} />
          <ul className="divide-y divide-line">
            {checklist.map((c) => (
              <li key={c.key} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="flex items-center gap-2 text-ink">
                  {c.ok ? <BadgeCheck className="h-4 w-4 text-success-600" aria-hidden /> : <ShieldAlert className="h-4 w-4 text-danger-600" aria-hidden />}
                  {t(`sec.check.${c.key}`)}
                </span>
                <Badge tone={c.ok ? "success" : "danger"} dot>{c.ok ? t("sec.ok") : t("sec.todo")}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      ) : tab === "privileged" ? (
        <Card>
          <CardHeader title={t("sec.privileged")} />
          {privileged.length === 0 ? (
            <EmptyState title={t("dash.noActivity")} />
          ) : (
            <ul className="divide-y divide-line">
              {privileged.map((e: any) => (
                <li key={e.id} className="px-5 py-2.5">
                  <p className="text-sm text-ink">{e.sentence || e.action}</p>
                  <p className="text-xs text-subtle">{e.actor || "admin"} · {formatRelative(e.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <Card>
          <CardHeader title={t("sec.failedLogins")} />
          {failed.length === 0 ? (
            <EmptyState title={t("sec.noFailed")} />
          ) : (
            <ul className="divide-y divide-line">
              {failed.map((e: any) => (
                <li key={e.id} className="px-5 py-2.5">
                  <p className="text-sm text-ink">{e.sentence || e.action}</p>
                  <p className="text-xs text-subtle">{e.actor || "—"} · {e.ip || "—"} · {formatRelative(e.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </TeamWorkspace>
  )
}

/* ── Marketing ───────────────────────────────────────────────────────────── */

export function MarketingTeam() {
  const t = useT()
  const { data, loading, error } = useApi<any>("/workspace/marketing/overview")
  const k = data?.kpis || {}
  const partners: any[] = data?.partners || []
  const sources: any[] = data?.by_source || []
  const recentLeads: any[] = data?.recent_leads || []

  return (
    <TeamWorkspace teamKey="marketing">
      {error ? <Banner tone="danger" className="mb-4">{error}</Banner> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label={t("mkt.kpiPartners")} value={k.partners ?? 0} icon={Handshake} tone="gold" loading={loading} />
        <StatCard label={t("mkt.kpiLeads")} value={k.leads ?? 0} icon={Megaphone} tone="brand" loading={loading} />
        <StatCard label={t("mkt.kpiLeads30")} value={k.leads_last_30d ?? 0} tone="success" loading={loading} />
        <StatCard label={t("mkt.kpiSources")} value={k.sources ?? 0} loading={loading} />
        <StatCard label={t("mkt.schoolsOnline")} value={data?.schools_online ?? 0} tone="info" loading={loading} />
      </div>
      {loading ? (
        <div className="mt-6"><Loading /></div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <ChartCard title={t("mkt.sources")}>
            <HBars items={sources.map((s: any) => ({ label: s.source || "—", value: s.count }))} />
          </ChartCard>
          <ChartCard title={t("mkt.partners")} className="lg:col-span-2">
            {partners.length === 0 ? (
              <EmptyState title={t("part.emptyTitle")} body={t("part.emptyBody")} />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {partners.map((p: any, i: number) => (
                  <li key={i} className="flex items-center gap-3 rounded-control border border-line bg-panel2 p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-panel text-xs font-semibold text-muted">{String(p.name || "?").slice(0, 2).toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                      <p className="truncate text-xs text-muted">{p.tagline || p.description || "—"}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>
          <div className="lg:col-span-3">
            <h2 className="mb-2 text-sm font-semibold text-ink">{t("mkt.recentLeads")}</h2>
            <DataTable
              rows={recentLeads}
              rowKey={(r) => r.id}
              pageSize={8}
              searchable={(r) => `${r.school_name} ${r.source || ""}`}
              emptyTitle={t("sales.emptyTitle")}
              mobileTitle={(r) => r.school_name}
              columns={[
                { key: "school", header: t("sales.leadSchool"), render: (r) => <span className="font-medium text-ink">{r.school_name}</span>, sortValue: (r) => r.school_name },
                { key: "source", header: t("sales.leadSource"), render: (r) => r.source || "—", sortValue: (r) => r.source || "" },
                { key: "stage", header: t("common.stage"), render: (r) => <Badge tone={r.stage === "won" ? "success" : r.stage === "lost" ? "danger" : "brand"}>{t(`sales.stage.${r.stage}`)}</Badge> },
                { key: "date", header: t("common.date"), render: (r) => <span className="text-xs text-muted">{formatDate(r.created_at)}</span>, sortValue: (r) => r.created_at || "" },
              ]}
            />
          </div>
        </div>
      )}
    </TeamWorkspace>
  )
}
