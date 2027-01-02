"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { Activity, Plus, Radio, ShieldAlert, TriangleAlert } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDate, formatDateTime, formatDay, formatRelative } from "@/lib/format"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, StatCard, Tabs, Textarea, formatApiDetail, type Tone } from "@/app/components/ui"
import { ChartCard, TrendArea } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace } from "./common"

const SEVERITY_TONE: Record<string, Tone> = { low: "neutral", medium: "info", high: "warning", critical: "danger" }
const STATUS_TONE: Record<string, Tone> = { open: "danger", investigating: "warning", resolved: "success" }
const SEVERITIES = ["low", "medium", "high", "critical"]
const STATUSES = ["open", "investigating", "resolved"]

export function OperationsTeam() {
  const t = useT()
  const toast = useToast()
  const overview = useApi<any>("/workspace/operations/overview")
  const incidents = useApi<{ items: any[] }>("/workspace/operations/incidents")
  const { pending, run } = useMutate()
  const [tab, setTab] = useState("fleet")
  const [newOpen, setNewOpen] = useState(false)
  const [edit, setEdit] = useState<any | null>(null)

  const k = overview.data?.kpis || {}
  const fleet: any[] = overview.data?.fleet || []
  const alerts: any[] = overview.data?.alerts || []
  const rows: any[] = incidents.data?.items || []
  const schools: any[] = overview.data?.schools || []

  function reload() {
    overview.reload()
    incidents.reload()
  }

  const uptime = (overview.data?.uptime || []).map((u: any) => ({ day: formatDay(u.day), online_pct: u.online_pct }))

  return (
    <TeamWorkspace teamKey="operations">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard label={t("ops.kpiSchools")} value={k.schools ?? 0} loading={overview.loading} tone="brand" />
        <StatCard label={t("ops.kpiOnline")} value={k.online ?? 0} icon={Radio} tone="success" loading={overview.loading} />
        <StatCard label={t("ops.kpiOffline")} value={k.offline ?? 0} loading={overview.loading} tone="warning" />
        <StatCard label={t("ops.kpiOpenIncidents")} value={k.open_incidents ?? 0} icon={Activity} loading={overview.loading} />
        <StatCard label={t("ops.kpiCritical")} value={k.critical_incidents ?? 0} icon={TriangleAlert} tone="danger" loading={overview.loading} />
        <StatCard label={t("ops.kpiAlerts")} value={k.alerts ?? alerts.length} icon={ShieldAlert} tone="warning" loading={overview.loading} />
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "fleet", label: t("ops.fleet"), count: fleet.length },
            { id: "incidents", label: t("ops.incidents"), count: rows.length },
            { id: "alerts", label: t("ops.alerts"), count: alerts.length },
          ]}
        />
        <Button icon={Plus} onClick={() => setNewOpen(true)}>
          {t("ops.incidentNew")}
        </Button>
      </div>

      {tab === "fleet" ? (
        <div className="space-y-6">
          <ChartCard title={t("ops.uptime")}>
            <TrendArea data={uptime} xKey="day" series={[{ key: "online_pct", name: t("ops.kpiOnline") }]} height={220} />
          </ChartCard>
          <DataTable
            rows={fleet}
            rowKey={(r) => r.id}
            loading={overview.loading}
            pageSize={12}
            searchable={(r) => `${r.name} ${r.school_code} ${r.version || ""}`}
            emptyTitle={t("schools.emptyTitle")}
            mobileTitle={(r) => r.name}
            columns={[
              {
                key: "name",
                header: t("common.school"),
                render: (r) => (
                  <Link href={`/schools/${r.id}`} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                    {r.name}
                  </Link>
                ),
                sortValue: (r) => r.name,
              },
              { key: "code", header: t("schools.code"), render: (r) => <span className="font-mono text-xs">{r.school_code}</span> },
              { key: "version", header: t("common.version"), render: (r) => <span className="tabular">{r.version || "—"}</span> },
              { key: "presence", header: t("schools.presence"), render: (r) => <Badge tone={r.presence === "online" ? "success" : r.presence === "stale" ? "warning" : "danger"} dot>{t(`ops.presence.${r.presence}`)}</Badge>, sortValue: (r) => r.presence },
              { key: "seen", header: t("schools.lastSeen"), render: (r) => <span className="text-xs text-muted" title={formatDateTime(r.last_seen_at)}>{r.last_seen_at ? formatRelative(r.last_seen_at) : t("mon.never")}</span> },
              { key: "licence", header: t("schools.licence"), render: (r) => <Badge tone={r.licence_status === "active" ? "success" : r.licence_status === "suspended" ? "warning" : "danger"}>{t(`lic.status.${r.licence_status || "unknown"}`)}</Badge> },
            ]}
          />
        </div>
      ) : null}

      {tab === "incidents" ? (
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          loading={incidents.loading}
          error={incidents.error}
          onRetry={incidents.reload}
          searchable={(r) => `${r.title} ${r.school || ""} ${r.owner || ""} ${r.status}`}
          pageSize={12}
          onRowClick={setEdit}
          emptyTitle={t("ops.emptyIncidents")}
          toolbar={
            <Button size="sm" icon={Plus} onClick={() => setNewOpen(true)}>
              {t("ops.incidentNew")}
            </Button>
          }
          mobileTitle={(r) => r.title}
          columns={[
            {
              key: "title",
              header: t("ops.incidentTitle"),
              render: (r) => (
                <div>
                  <p className="font-medium text-ink">{r.title}</p>
                  <p className="text-xs text-subtle">{r.school || "—"}</p>
                </div>
              ),
              sortValue: (r) => r.title,
            },
            { key: "severity", header: t("ops.incidentSeverity"), render: (r) => <Badge tone={SEVERITY_TONE[r.severity] || "neutral"} dot>{t(`ops.sev.${r.severity}`)}</Badge>, sortValue: (r) => SEVERITIES.indexOf(r.severity) },
            { key: "status", header: t("common.status"), render: (r) => <Badge tone={STATUS_TONE[r.status] || "neutral"}>{t(`ops.status.${r.status}`)}</Badge>, sortValue: (r) => r.status },
            { key: "owner", header: t("ops.incidentOwner"), render: (r) => r.owner || "—" },
            { key: "created", header: t("common.date"), render: (r) => <span className="whitespace-nowrap text-xs text-muted">{formatRelative(r.created_at)}</span>, sortValue: (r) => r.created_at || "" },
          ]}
        />
      ) : null}

      {tab === "alerts" ? (
        <Card>
          <CardHeader title={t("ops.alerts")} />
          {alerts.length === 0 ? (
            <EmptyState title={t("ops.emptyAlerts")} />
          ) : (
            <ul className="divide-y divide-line">
              {alerts.map((a, i) => (
                <li key={i} className="flex items-start gap-3 px-5 py-3">
                  <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-control ${a.severity === "high" ? "bg-danger-50 text-danger-600" : a.severity === "medium" ? "bg-warning-50 text-warning-700" : "bg-info-50 text-info-700"}`}>
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{a.title}</p>
                    <p className="text-xs text-muted">{t(`ops.alert.${a.kind}`)} · {a.detail}</p>
                  </div>
                  {a.school_id ? (
                    <Link href={`/schools/${a.school_id}`} className="shrink-0 text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
                      {t("common.open")}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      <IncidentModal
        open={newOpen}
        schools={schools}
        onClose={() => setNewOpen(false)}
        onDone={() => {
          setNewOpen(false)
          toast.success(t("ops.incidentCreated"))
          reload()
        }}
      />

      {edit ? (
        <EditIncidentModal
          key={edit.id}
          incident={edit}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null)
            toast.success(t("ops.incidentUpdated"))
            reload()
          }}
        />
      ) : null}
    </TeamWorkspace>
  )
}

function IncidentModal({ open, schools, onClose, onDone }: { open: boolean; schools: any[]; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ customer_id: "", title: "", severity: "medium", owner: "", notes: "" })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.title.trim()) {
      setError(t("common.required"))
      return
    }
    const res = await run("/workspace/operations/incidents", {
      method: "POST",
      json: { ...form, customer_id: form.customer_id ? Number(form.customer_id) : null, title: form.title.trim() },
    })
    if (res.ok) {
      setForm({ customer_id: "", title: "", severity: "medium", owner: "", notes: "" })
      onDone()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("ops.incidentNew")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="incident-form" loading={pending}>
            {t("ops.incidentNew")}
          </Button>
        </>
      }
    >
      <form id="incident-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("ops.incidentTitle")} htmlFor="i-title" className="sm:col-span-2">
            <Input id="i-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required autoFocus />
          </Field>
          <Field label={t("common.school")} htmlFor="i-school">
            <Select id="i-school" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
              <option value="">{t("fin.selectSchool")}</option>
              {schools.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.name || s.school} {s.school_code ? `(${s.school_code})` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("ops.incidentSeverity")} htmlFor="i-sev" hint={t("ops.severityHint")}>
            <Select id="i-sev" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {t(`ops.sev.${s}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("ops.incidentOwner")} htmlFor="i-owner">
            <Input id="i-owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
          </Field>
          <Field label={t("ops.incidentNotes")} htmlFor="i-notes" className="sm:col-span-2">
            <Textarea id="i-notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

function EditIncidentModal({ incident, onClose, onDone }: { incident: any; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({
    status: incident.status,
    severity: incident.severity,
    owner: incident.owner || "",
    notes: incident.notes || "",
    postmortem_url: incident.postmortem_url || "",
  })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    const res = await run(`/workspace/operations/incidents/${incident.id}`, { method: "PATCH", json: form })
    if (res.ok) onDone()
    else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={incident.title}
      description={`${incident.school || "—"} · ${formatDate(incident.created_at)}`}
      variant="drawer"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="incident-edit" loading={pending}>
            {t("ops.incidentUpdate")}
          </Button>
        </>
      }
    >
      <form id="incident-edit" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("common.status")} htmlFor="ie-status">
            <Select id="ie-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`ops.status.${s}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("ops.incidentSeverity")} htmlFor="ie-sev">
            <Select id="ie-sev" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {t(`ops.sev.${s}`)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t("ops.incidentOwner")} htmlFor="ie-owner">
          <Input id="ie-owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
        </Field>
        <Field label={t("ops.incidentPostmortem")} htmlFor="ie-post">
          <Input id="ie-post" value={form.postmortem_url} onChange={(e) => setForm({ ...form, postmortem_url: e.target.value })} placeholder="https://…" />
        </Field>
        <Field label={t("ops.incidentNotes")} htmlFor="ie-notes">
          <Textarea id="ie-notes" rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
      </form>
    </Modal>
  )
}
