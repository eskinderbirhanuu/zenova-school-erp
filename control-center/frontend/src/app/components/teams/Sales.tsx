"use client"

import { useState, type FormEvent } from "react"
import { ArrowRight, CalendarClock, Plus, TrendingUp } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDate } from "@/lib/format"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, DetailRow, EmptyState, Field, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea, formatApiDetail } from "@/app/components/ui"
import { ChartCard, HBars } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace, compact, pct } from "./common"

const STAGES = ["lead", "contacted", "demo", "proposal", "negotiation", "won", "lost"]
const STAGE_TONE: Record<string, string> = {
  lead: "bg-panel2",
  contacted: "bg-info-50",
  demo: "bg-brand-50",
  proposal: "bg-brand-50",
  negotiation: "bg-warning-50",
  won: "bg-success-50",
  lost: "bg-danger-50",
}

const EMPTY = {
  school_name: "",
  contact_name: "",
  contact_email: "",
  contact_phone: "",
  region: "",
  students_count: 0,
  source: "",
  value: 0,
  next_follow_up: "",
  owner: "",
  notes: "",
  stage: "lead",
}

export function SalesTeam() {
  const t = useT()
  const toast = useToast()
  const overview = useApi<any>("/workspace/sales/overview")
  const leads = useApi<{ items: any[] }>("/workspace/sales/leads")
  const { pending, run } = useMutate()
  const [tab, setTab] = useState("board")
  const [drawer, setDrawer] = useState<any | null>(null)
  const [newOpen, setNewOpen] = useState(false)

  const k = overview.data?.kpis || {}
  const rows: any[] = leads.data?.items || []
  const leadsByStage = (stage: string) => rows.filter((l) => l.stage === stage)

  function reload() {
    overview.reload()
    leads.reload()
  }

  function openLead(lead: any) {
    setDrawer(lead)
  }

  return (
    <TeamWorkspace teamKey="sales">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label={t("sales.kpiPipeline")} value={compact(k.pipeline_value)} icon={TrendingUp} tone="brand" loading={overview.loading} />
        <StatCard label={t("sales.kpiOpen")} value={k.open_leads ?? "—"} loading={overview.loading} />
        <StatCard label={t("sales.kpiWonMonth")} value={compact(k.won_this_month)} loading={overview.loading} tone="success" hint={`${k.won_this_month_count ?? 0} · ${t("sales.stage.won")}`} />
        <StatCard label={t("sales.kpiWinRate")} value={pct(k.win_rate)} loading={overview.loading} />
        <StatCard label={t("sales.kpiFollowups")} value={k.followups_due ?? "—"} icon={CalendarClock} tone="warning" loading={overview.loading} />
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "board", label: t("sales.board") },
            { id: "table", label: t("sales.leadDetails"), count: rows.length },
            { id: "insights", label: t("dash.chart.growth") },
          ]}
        />
        <Button icon={Plus} onClick={() => setNewOpen(true)}>
          {t("sales.leadNew")}
        </Button>
      </div>

      {tab === "board" ? (
        rows.length === 0 && !leads.loading ? (
          <Card>
            <EmptyState title={t("sales.emptyTitle")} body={t("sales.emptyBody")} action={<Button size="sm" icon={Plus} onClick={() => setNewOpen(true)}>{t("sales.leadNew")}</Button>} />
          </Card>
        ) : (
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
            {STAGES.map((stage) => {
              const items = leadsByStage(stage)
              const value = items.reduce((s, l) => s + Number(l.value || 0), 0)
              return (
                <div key={stage} className="flex w-[260px] shrink-0 flex-col rounded-card border border-line bg-panel2/60">
                  <div className={`flex items-center justify-between gap-2 rounded-t-card border-b border-line px-3 py-2.5 ${STAGE_TONE[stage]}`}>
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink">{t(`sales.stage.${stage}`)}</span>
                    <span className="tabular rounded-full bg-panel px-1.5 text-[11px] text-muted">{items.length}</span>
                  </div>
                  <div className="px-3 py-1.5 text-[11px] text-subtle">{compact(value)}</div>
                  <div className="flex-1 space-y-2 px-2 pb-2">
                    {items.map((lead) => (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => openLead(lead)}
                        className="w-full rounded-control border border-line bg-panel p-3 text-left transition hover:border-brand-300 hover:shadow-card"
                      >
                        <p className="truncate text-sm font-semibold text-ink">{lead.school_name}</p>
                        <p className="truncate text-xs text-muted">{[lead.contact_name, lead.region].filter(Boolean).join(" · ") || "—"}</p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="tabular text-xs font-medium text-brand-700 dark:text-brand-300">{compact(lead.value)}</span>
                          {lead.next_follow_up ? <span className="tabular text-[11px] text-subtle">{formatDate(lead.next_follow_up)}</span> : null}
                        </div>
                      </button>
                    ))}
                    {items.length === 0 ? <p className="px-1 py-4 text-center text-xs text-subtle">—</p> : null}
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : null}

      {tab === "table" ? (
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          loading={leads.loading}
          error={leads.error}
          onRetry={leads.reload}
          searchable={(r) => `${r.school_name} ${r.contact_name} ${r.contact_email} ${r.region} ${r.source} ${r.owner}`}
          pageSize={12}
          onRowClick={openLead}
          emptyTitle={t("sales.emptyTitle")}
          emptyBody={t("sales.emptyBody")}
          mobileTitle={(r) => r.school_name}
          columns={[
            {
              key: "school",
              header: t("sales.leadSchool"),
              render: (r) => (
                <div>
                  <p className="font-medium text-ink">{r.school_name}</p>
                  <p className="text-xs text-subtle">{[r.contact_name, r.region].filter(Boolean).join(" · ")}</p>
                </div>
              ),
              sortValue: (r) => r.school_name,
            },
            { key: "stage", header: t("common.stage"), render: (r) => <Badge tone={r.stage === "won" ? "success" : r.stage === "lost" ? "danger" : "brand"}>{t(`sales.stage.${r.stage}`)}</Badge>, sortValue: (r) => r.stage },
            { key: "value", header: t("sales.leadValue"), align: "right", render: (r) => <span className="tabular">{compact(r.value)}</span>, sortValue: (r) => r.value },
            { key: "source", header: t("sales.leadSource"), render: (r) => r.source || "—", sortValue: (r) => r.source || "" },
            { key: "follow", header: t("sales.leadFollowUp"), render: (r) => <span className="tabular text-xs">{r.next_follow_up ? formatDate(r.next_follow_up) : "—"}</span>, sortValue: (r) => r.next_follow_up || "" },
            { key: "owner", header: t("sales.leadOwner"), render: (r) => r.owner || "—" },
          ]}
        />
      ) : null}

      {tab === "insights" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <ChartCard title={t("sales.funnel")}>
            <HBars items={(overview.data?.stages || []).map((s: any) => ({ label: t(`sales.stage.${s.stage}`), value: s.count, hint: compact(s.value) }))} />
          </ChartCard>
          <ChartCard title={t("sales.sources")}>
            <HBars items={(overview.data?.sources || []).map((s: any) => ({ label: s.source || "—", value: s.count }))} />
          </ChartCard>
          <ChartCard title={t("sales.lostReasons")}>
            <HBars items={(overview.data?.lost_reasons || []).map((s: any) => ({ label: s.reason || t("sales.dropped"), value: s.count }))} />
          </ChartCard>
          <Card>
            <CardHeader title={t("sales.followupsDue")} />
            {(overview.data?.followups || []).length === 0 ? (
              <EmptyState title={t("common.empty")} />
            ) : (
              <ul className="divide-y divide-line">
                {(overview.data?.followups || []).slice(0, 10).map((l: any) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <button type="button" className="min-w-0 text-left" onClick={() => openLead(l)}>
                      <p className="truncate font-medium text-brand-700 hover:underline dark:text-brand-300">{l.school_name}</p>
                      <p className="text-xs text-subtle">{l.contact_name || "—"}</p>
                    </button>
                    <span className="tabular text-xs text-warning-700">{formatDate(l.next_follow_up)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      <LeadDrawer
        lead={drawer}
        onClose={() => setDrawer(null)}
        onChanged={reload}
        onConverted={(code) => {
          toast.success(t("sales.leadConverted", { code }))
          setDrawer(null)
          reload()
        }}
      />

      <NewLeadModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onDone={() => {
          setNewOpen(false)
          toast.success(t("sales.leadSaved"))
          reload()
        }}
      />
    </TeamWorkspace>
  )
}

function LeadDrawer({ lead, onClose, onChanged, onConverted }: { lead: any | null; onClose: () => void; onChanged: () => void; onConverted: (code: string) => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [notes, setNotes] = useState("")
  const [lostReason, setLostReason] = useState("")
  const [lastId, setLastId] = useState<number | null>(null)

  if (lead && lead.id !== lastId) {
    setLastId(lead.id)
    setNotes(lead.notes || "")
    setLostReason(lead.lost_reason || "")
    setError("")
  }
  if (!lead) return <Modal open={false} onClose={onClose} title="" />

  async function move(stage: string) {
    setError("")
    const res = await run(`/workspace/sales/leads/${lead.id}`, { method: "PATCH", json: { stage, lost_reason: stage === "lost" ? lostReason : undefined } })
    if (res.ok) {
      onChanged()
      onClose()
    } else setError(formatApiDetail(res.detail, t))
  }

  async function saveNotes() {
    setError("")
    const res = await run(`/workspace/sales/leads/${lead.id}`, { method: "PATCH", json: { notes } })
    if (res.ok) {
      onChanged()
      onClose()
    } else setError(formatApiDetail(res.detail, t))
  }

  async function convert() {
    setError("")
    const res = await run(`/workspace/sales/leads/${lead.id}/convert`, { method: "POST" })
    if (res.ok && res.data) onConverted(res.data.school_code || "")
    else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal open onClose={onClose} title={lead.school_name} description={t("sales.leadDetails")} variant="drawer">
      <div className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <Badge tone={lead.stage === "won" ? "success" : lead.stage === "lost" ? "danger" : "brand"}>{t(`sales.stage.${lead.stage}`)}</Badge>
        <dl>
          <DetailRow label={t("sales.leadContact")}>{lead.contact_name || "—"}</DetailRow>
          <DetailRow label={t("sales.leadEmail")}>{lead.contact_email || "—"}</DetailRow>
          <DetailRow label={t("sales.leadPhone")}>{lead.contact_phone || "—"}</DetailRow>
          <DetailRow label={t("sales.leadRegion")}>{lead.region || "—"}</DetailRow>
          <DetailRow label={t("sales.leadStudents")}>{lead.students_count ?? "—"}</DetailRow>
          <DetailRow label={t("sales.leadSource")}>{lead.source || "—"}</DetailRow>
          <DetailRow label={t("sales.leadValue")}>{compact(lead.value)}</DetailRow>
          <DetailRow label={t("sales.leadFollowUp")}>{lead.next_follow_up ? formatDate(lead.next_follow_up) : "—"}</DetailRow>
          <DetailRow label={t("sales.leadOwner")}>{lead.owner || "—"}</DetailRow>
        </dl>

        {lead.stage !== "won" ? (
          <div className="space-y-2 rounded-card border border-line bg-panel2 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{t("sales.leadMove")}</p>
            {lead.stage !== "lost" ? (
              <Field label={t("common.reason")} htmlFor="lead-lost">
                <Input id="lead-lost" value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder={t("sales.stage.lost")} />
              </Field>
            ) : null}
            <div className="flex flex-wrap gap-1.5">
              {STAGES.filter((s) => s !== lead.stage).map((s) => (
                <Button key={s} variant={s === "lost" ? "secondary" : "primary"} size="sm" disabled={pending} onClick={() => move(s)}>
                  {t(`sales.stage.${s}`)}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        <Field label={t("sales.leadNotes")} htmlFor="lead-notes">
          <Textarea id="lead-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={pending} onClick={saveNotes}>
            {t("common.save")}
          </Button>
          {lead.stage !== "won" && lead.stage !== "lost" ? (
            <Button icon={ArrowRight} loading={pending} onClick={convert}>
              {t("sales.leadConvert")}
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}

function NewLeadModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState(EMPTY)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.school_name.trim()) {
      setError(t("common.required"))
      return
    }
    const res = await run("/workspace/sales/leads", {
      method: "POST",
      json: {
        ...form,
        school_name: form.school_name.trim(),
        value: Number(form.value || 0),
        students_count: Number(form.students_count || 0),
        next_follow_up: form.next_follow_up || null,
      },
    })
    if (res.ok) {
      setForm(EMPTY)
      onDone()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("sales.leadNew")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="lead-form" loading={pending}>
            {t("sales.leadCreate")}
          </Button>
        </>
      }
    >
      <form id="lead-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("sales.leadSchool")} htmlFor="l-school" className="sm:col-span-2">
            <Input id="l-school" value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} required autoFocus />
          </Field>
          <Field label={t("sales.leadContact")} htmlFor="l-contact">
            <Input id="l-contact" value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} />
          </Field>
          <Field label={t("sales.leadPhone")} htmlFor="l-phone">
            <Input id="l-phone" value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
          </Field>
          <Field label={t("sales.leadEmail")} htmlFor="l-email">
            <Input id="l-email" type="email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
          </Field>
          <Field label={t("sales.leadRegion")} htmlFor="l-region">
            <Input id="l-region" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} />
          </Field>
          <Field label={t("sales.leadStudents")} htmlFor="l-students">
            <Input id="l-students" type="number" min={0} value={form.students_count} onChange={(e) => setForm({ ...form, students_count: Number(e.target.value) })} />
          </Field>
          <Field label={t("sales.leadValue")} htmlFor="l-value">
            <Input id="l-value" type="number" min={0} step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} />
          </Field>
          <Field label={t("sales.leadSource")} htmlFor="l-source">
            <Input id="l-source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
          </Field>
          <Field label={t("sales.leadFollowUp")} htmlFor="l-follow">
            <Input id="l-follow" type="date" value={form.next_follow_up} onChange={(e) => setForm({ ...form, next_follow_up: e.target.value })} />
          </Field>
          <Field label={t("sales.leadOwner")} htmlFor="l-owner">
            <Input id="l-owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
          </Field>
          <Field label={t("common.stage")} htmlFor="l-stage">
            <Select id="l-stage" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {t(`sales.stage.${s}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("sales.leadNotes")} htmlFor="l-notes" className="sm:col-span-2">
            <Textarea id="l-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
