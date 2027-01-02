"use client"

import { useState } from "react"
import { Check, X } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDateTime, formatRelative } from "@/lib/format"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, EmptyState, Field, Modal, StatCard, Tabs, Textarea, formatApiDetail } from "@/app/components/ui"
import { ChartCard, HBars } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace } from "./common"

export function ManagerTeam() {
  const t = useT()
  const toast = useToast()
  const overview = useApi<any>("/workspace/manager/overview")
  const { pending, run } = useMutate()
  const [tab, setTab] = useState("workload")
  const [decide, setDecide] = useState<{ row: any; decision: "approved" | "rejected" } | null>(null)
  const [note, setNote] = useState("")
  const [error, setError] = useState("")

  const k = overview.data?.kpis || {}
  const workload: any[] = overview.data?.workload || []
  const approvals: any[] = overview.data?.approvals || []
  const pendingApprovals = approvals.filter((a) => a.status === "pending")
  const staff: any[] = overview.data?.staff || []
  const breaches: any[] = overview.data?.sla_breaches || []
  const weekly = overview.data?.weekly || {}

  async function submitDecision() {
    if (!decide) return
    setError("")
    const res = await run(`/workspace/manager/approvals/${decide.row.id}`, { method: "PATCH", json: { decision: decide.decision, note } })
    if (res.ok) {
      toast.success(t("mgr.decided"))
      setDecide(null)
      setNote("")
      overview.reload()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <TeamWorkspace teamKey="manager">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard label={t("mgr.kpiOpenTickets")} value={k.open_tickets ?? 0} tone="info" loading={overview.loading} />
        <StatCard label={t("mgr.kpiSlaBreach")} value={k.sla_breaches ?? 0} tone="danger" loading={overview.loading} />
        <StatCard label={t("mgr.kpiApprovals")} value={k.pending_approvals ?? 0} tone="warning" loading={overview.loading} />
        <StatCard label={t("mgr.kpiOpenIncidents")} value={k.open_incidents ?? 0} loading={overview.loading} />
        <StatCard label={t("mgr.kpiOpenJobs")} value={k.open_print_jobs ?? 0} loading={overview.loading} />
        <StatCard label={t("mgr.kpiStaff")} value={k.staff ?? 0} loading={overview.loading} hint={k.staff_without_mfa ? `${t("sec.kpiWithoutMfa")}: ${k.staff_without_mfa}` : undefined} />
      </div>

      <Tabs
        className="mb-5 mt-6"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "workload", label: t("mgr.workload"), count: workload.length },
          { id: "approvals", label: t("mgr.approvals"), count: pendingApprovals.length },
          { id: "sla", label: t("mgr.slaBreaches"), count: breaches.length },
          { id: "weekly", label: t("mgr.weekly") },
          { id: "staff", label: t("mgr.staff"), count: staff.length },
        ]}
      />

      {tab === "workload" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title={t("mgr.workload")} />
            {workload.length === 0 ? (
              <EmptyState title={t("common.empty")} />
            ) : (
              <DataTable
                rows={workload}
                rowKey={(r) => r.person}
                pageSize={10}
                searchable={(r) => r.person}
                mobileTitle={(r) => r.person}
                columns={[
                  { key: "person", header: t("mgr.workloadPerson"), render: (r) => <span className="font-medium text-ink">{r.person}</span>, sortValue: (r) => r.person },
                  { key: "tickets", header: t("mgr.ticketsOpen"), align: "right", render: (r) => <span className="tabular">{r.open_tickets}</span>, sortValue: (r) => r.open_tickets },
                  { key: "jobs", header: t("mgr.printJobsOpen"), align: "right", render: (r) => <span className="tabular">{r.print_jobs}</span>, sortValue: (r) => r.print_jobs },
                  { key: "incidents", header: t("mgr.incidentsOpen"), align: "right", render: (r) => <span className="tabular">{r.incidents}</span>, sortValue: (r) => r.incidents },
                  { key: "total", header: t("common.total"), align: "right", render: (r) => <Badge tone={r.total > 5 ? "danger" : r.total > 2 ? "warning" : "success"}>{r.total}</Badge>, sortValue: (r) => r.total },
                ]}
              />
            )}
          </Card>
          <ChartCard title={t("mgr.workload")}>
            <HBars items={workload.slice(0, 8).map((w: any) => ({ label: w.person, value: w.total }))} />
          </ChartCard>
        </div>
      ) : null}

      {tab === "approvals" ? (
        <Card>
          <CardHeader title={t("mgr.approvals")} />
          {approvals.length === 0 ? (
            <EmptyState title={t("mgr.noApprovals")} />
          ) : (
            <ul className="divide-y divide-line">
              {approvals.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">
                      {a.school_name} <span className="font-normal text-muted">· {a.contact_name || "—"}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {a.plan} · {a.seats} {t("lic.seats").toLowerCase()} · {a.months} {t("common.thisMonth").split(" ")[0]} · {a.requested_by || "—"} · {formatRelative(a.created_at)}
                    </p>
                    {a.decision_note ? <p className="mt-1 text-xs text-subtle">{a.decision_note}</p> : null}
                  </div>
                  {a.status === "pending" ? (
                    <div className="flex gap-1.5">
                      <Button size="sm" icon={Check} loading={pending && decide?.row.id === a.id && decide?.decision === "approved"} onClick={() => { setDecide({ row: a, decision: "approved" }); setNote(""); setError("") }}>
                        {t("mgr.approve")}
                      </Button>
                      <Button size="sm" variant="secondary" icon={X} onClick={() => { setDecide({ row: a, decision: "rejected" }); setNote(""); setError("") }}>
                        {t("mgr.reject")}
                      </Button>
                    </div>
                  ) : (
                    <Badge tone={a.status === "approved" ? "success" : a.status === "rejected" ? "danger" : "neutral"} dot>
                      {a.status === "approved" ? t("mgr.approved") : a.status === "rejected" ? t("mgr.rejected") : t("mgr.pending")}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === "sla" ? (
        <Card>
          <CardHeader title={t("mgr.slaBreaches")} />
          {breaches.length === 0 ? (
            <EmptyState title={t("mgr.noBreaches")} />
          ) : (
            <ul className="divide-y divide-line">
              {breaches.map((tk) => (
                <li key={tk.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{tk.subject}</p>
                    <p className="text-xs text-muted">{[tk.school, tk.assigned_to || t("sup.unassigned")].filter(Boolean).join(" · ")}</p>
                  </div>
                  <Badge tone={tk.priority === "high" ? "danger" : "warning"}>{t(`sup.priority.${tk.priority}`)}</Badge>
                  <span className="text-xs text-danger-700">{tk.sla_due ? formatDateTime(tk.sla_due) : "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {tab === "weekly" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={t("mgr.weekTickets")} value={weekly.tickets_resolved ?? 0} tone="success" loading={overview.loading} />
          <StatCard label={t("mgr.weekJobs")} value={weekly.jobs_delivered ?? 0} tone="brand" loading={overview.loading} />
          <StatCard label={t("mgr.weekIncidents")} value={weekly.incidents_resolved ?? 0} loading={overview.loading} />
          <StatCard label={t("sales.leadNew")} value={weekly.new_leads ?? 0} tone="gold" loading={overview.loading} />
        </div>
      ) : null}

      {tab === "staff" ? (
        <DataTable
          rows={staff}
          rowKey={(r) => r.id}
          loading={overview.loading}
          pageSize={12}
          searchable={(r) => `${r.email} ${r.team}`}
          emptyTitle={t("staff.empty")}
          mobileTitle={(r) => r.email}
          columns={[
            { key: "email", header: t("staff.email"), render: (r) => <span className="font-medium text-ink">{r.email}</span>, sortValue: (r) => r.email },
            { key: "team", header: t("staff.team"), render: (r) => <Badge tone={r.team === "owner" ? "gold" : "brand"}>{r.team === "owner" ? t("nav.owner") : t(`team.${r.team}`)}</Badge>, sortValue: (r) => r.team },
            { key: "status", header: t("staff.status"), render: (r) => <Badge tone={r.is_active ? "success" : "neutral"} dot>{r.is_active ? t("staff.active") : t("staff.inactive")}</Badge> },
            { key: "mfa", header: t("staff.mfa"), render: (r) => <Badge tone={r.mfa_enabled ? "success" : "danger"}>{r.mfa_enabled ? t("staff.enrolled") : t("staff.notEnrolled")}</Badge> },
            { key: "last", header: t("staff.lastLogin"), render: (r) => <span className="text-xs text-muted">{r.last_login_at ? formatRelative(r.last_login_at) : t("staff.never")}</span>, sortValue: (r) => r.last_login_at || "" },
          ]}
        />
      ) : null}

      <Modal
        open={!!decide}
        onClose={() => setDecide(null)}
        title={decide?.decision === "approved" ? t("mgr.approve") : t("mgr.reject")}
        description={decide ? `${decide.row.school_name} · ${decide.row.plan} · ${decide.row.seats}` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecide(null)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button variant={decide?.decision === "approved" ? "primary" : "danger"} loading={pending} onClick={submitDecision}>
              {decide?.decision === "approved" ? t("mgr.approve") : t("mgr.reject")}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <Field label={t("common.notes")} htmlFor="decision-note">
            <Textarea id="decision-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          </Field>
        </div>
      </Modal>
    </TeamWorkspace>
  )
}
