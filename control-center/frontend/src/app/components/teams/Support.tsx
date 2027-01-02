"use client"

import { useMemo, useState, type FormEvent } from "react"
import { MessageSquarePlus, Plus, Send } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDate, formatDay, formatRelative } from "@/lib/format"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, StatCard, Tabs, Textarea, formatApiDetail, type Tone } from "@/app/components/ui"
import { ChartCard, HBars, TrendArea } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace } from "./common"

const STATUS_TONE: Record<string, Tone> = { open: "info", in_progress: "warning", resolved: "success", closed: "neutral" }
const PRIORITY_TONE: Record<string, Tone> = { low: "neutral", normal: "brand", high: "danger" }
const STATUSES = ["open", "in_progress", "resolved", "closed"]
const PRIORITIES = ["low", "normal", "high"]
const CATEGORIES = ["general", "printing", "licence", "sync", "billing"]
const CHANNELS = ["portal", "phone", "email", "whatsapp"]

export function SupportTeam() {
  const t = useT()
  const toast = useToast()
  const overview = useApi<any>("/workspace/support/overview")
  const tickets = useApi<{ items: any[] }>("/workspace/support/tickets")
  const schools = useApi<{ items: any[] }>("/workspace/support/schools")
  const { pending, run } = useMutate()
  const [tab, setTab] = useState("inbox")
  const [statusFilter, setStatusFilter] = useState("")
  const [openId, setOpenId] = useState<number | null>(null)
  const [newOpen, setNewOpen] = useState(false)

  const k = overview.data?.kpis || {}
  const rows: any[] = tickets.data?.items || []
  const filtered = useMemo(() => (statusFilter ? rows.filter((r) => r.status === statusFilter) : rows), [rows, statusFilter])

  function reload() {
    overview.reload()
    tickets.reload()
  }

  return (
    <TeamWorkspace teamKey="support">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard label={t("sup.kpiOpen")} value={k.open ?? 0} tone="info" loading={overview.loading} />
        <StatCard label={t("sup.kpiInProgress")} value={k.in_progress ?? 0} tone="warning" loading={overview.loading} />
        <StatCard label={t("sup.kpiResolved")} value={k.resolved ?? 0} tone="success" loading={overview.loading} />
        <StatCard label={t("sup.kpiSlaBreach")} value={k.sla_breaches ?? 0} tone="danger" loading={overview.loading} />
        <StatCard label={t("sup.kpiUnassigned")} value={k.unassigned ?? 0} loading={overview.loading} />
        <StatCard label={t("sup.kpiHigh")} value={k.high_priority_open ?? 0} tone="danger" loading={overview.loading} />
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "inbox", label: t("sup.ticketDetail"), count: rows.length },
            { id: "insights", label: t("sup.volume") },
          ]}
        />
        <Button icon={Plus} onClick={() => setNewOpen(true)}>
          {t("sup.ticketNew")}
        </Button>
      </div>

      {tab === "inbox" ? (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <Button variant={statusFilter === "" ? "primary" : "secondary"} size="sm" onClick={() => setStatusFilter("")}>
              {t("common.all")} ({rows.length})
            </Button>
            {STATUSES.map((s) => (
              <Button key={s} variant={statusFilter === s ? "primary" : "secondary"} size="sm" onClick={() => setStatusFilter(s)}>
                {t(`sup.status.${s}`)} ({rows.filter((r) => r.status === s).length})
              </Button>
            ))}
          </div>
          <DataTable
            rows={filtered}
            rowKey={(r) => r.id}
            loading={tickets.loading}
            error={tickets.error}
            onRetry={tickets.reload}
            searchable={(r) => `${r.subject} ${r.school || ""} ${r.assigned_to || ""} ${r.category}`}
            pageSize={12}
            onRowClick={(r) => setOpenId(r.id)}
            emptyTitle={t("sup.emptyTitle")}
            emptyBody={t("sup.emptyBody")}
            mobileTitle={(r) => r.subject}
            columns={[
              {
                key: "subject",
                header: t("sup.ticketSubject"),
                render: (r) => (
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{r.subject}</p>
                    <p className="text-xs text-subtle">{[r.school, r.category ? t(`sup.cat.${r.category}`) : ""].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                ),
                sortValue: (r) => r.subject,
              },
              { key: "status", header: t("sup.ticketStatus"), render: (r) => <Badge tone={STATUS_TONE[r.status] || "neutral"} dot>{t(`sup.status.${r.status}`)}</Badge>, sortValue: (r) => r.status },
              { key: "priority", header: t("sup.ticketPriority"), render: (r) => <Badge tone={PRIORITY_TONE[r.priority] || "neutral"}>{t(`sup.priority.${r.priority}`)}</Badge>, sortValue: (r) => r.priority },
              { key: "assignee", header: t("sup.ticketAssignee"), render: (r) => r.assigned_to || <span className="text-subtle">{t("sup.unassigned")}</span>, sortValue: (r) => r.assigned_to || "" },
              {
                key: "sla",
                header: t("sup.ticketSla"),
                render: (r) =>
                  r.status === "resolved" || r.status === "closed" ? (
                    <span className="text-xs text-subtle">{r.resolved_at ? formatDate(r.resolved_at) : "—"}</span>
                  ) : r.sla_overdue ? (
                    <Badge tone="danger" dot>{t("sup.ticketOverdue")}</Badge>
                  ) : r.sla_due ? (
                    <span className="whitespace-nowrap text-xs text-muted">{t("sup.slaDue", { time: formatRelative(r.sla_due) })}</span>
                  ) : (
                    <span className="text-subtle">—</span>
                  ),
                sortValue: (r) => r.sla_due || "",
              },
              { key: "updated", header: t("common.date"), render: (r) => <span className="whitespace-nowrap text-xs text-muted">{formatRelative(r.updated_at || r.created_at)}</span>, sortValue: (r) => r.updated_at || "" },
            ]}
          />
        </>
      ) : null}

      {tab === "insights" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <ChartCard title={t("sup.volume")} className="lg:col-span-2">
            <TrendArea
              data={(overview.data?.volume || []).map((v: any) => ({ day: formatDay(v.day), opened: v.opened, resolved: v.resolved }))}
              xKey="day"
              series={[
                { key: "opened", name: t("sup.status.open") },
                { key: "resolved", name: t("sup.kpiResolved"), color: "#0e9384" },
              ]}
              height={260}
            />
          </ChartCard>
          <Card>
            <CardHeader title={t("sup.ticketPriority")} />
            <div className="p-5">
              <HBars items={(overview.data?.by_priority || []).map((p: any) => ({ label: t(`sup.priority.${p.priority}`), value: p.count }))} />
            </div>
          </Card>
        </div>
      ) : null}

      {openId !== null ? <TicketDrawer id={openId} onClose={() => setOpenId(null)} onChanged={reload} /> : null}

      <NewTicketModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        schools={schools.data?.items || []}
        onDone={() => {
          setNewOpen(false)
          toast.success(t("sup.ticketCreated"))
          reload()
        }}
      />
    </TeamWorkspace>
  )
}

function TicketDrawer({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const t = useT()
  const detail = useApi<any>(`/workspace/support/tickets/${id}`)
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [note, setNote] = useState("")
  const [assignee, setAssignee] = useState<string | null>(null)
  const ticket = detail.data
  const notes: any[] = ticket?.notes || []

  async function patch(payload: Record<string, unknown>) {
    setError("")
    const res = await run(`/workspace/support/tickets/${id}`, { method: "PATCH", json: payload })
    if (res.ok) {
      detail.reload()
      onChanged()
    } else setError(formatApiDetail(res.detail, t))
  }

  async function addNote(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!note.trim()) return
    const res = await run(`/workspace/support/tickets/${id}/notes`, { method: "POST", json: { body: note.trim() } })
    if (res.ok) {
      setNote("")
      detail.reload()
      onChanged()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal open onClose={onClose} title={ticket?.subject || t("sup.ticketDetail")} description={ticket?.school || undefined} variant="drawer">
      {detail.loading && !ticket ? (
        <div className="space-y-3">
          <div className="skeleton h-8 w-40" />
          <div className="skeleton h-24 w-full" />
        </div>
      ) : ticket ? (
        <div className="space-y-4">
          {error ? <Banner tone="danger">{error}</Banner> : null}
          {ticket.body ? <p className="whitespace-pre-wrap rounded-control border border-line bg-panel2 p-3 text-sm text-ink">{ticket.body}</p> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("sup.ticketStatus")} htmlFor="tk-status">
              <Select id="tk-status" value={ticket.status} onChange={(e) => patch({ status: e.target.value })} disabled={pending}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`sup.status.${s}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("sup.ticketPriority")} htmlFor="tk-priority">
              <Select id="tk-priority" value={ticket.priority} onChange={(e) => patch({ priority: e.target.value })} disabled={pending}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {t(`sup.priority.${p}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("sup.ticketCategory")} htmlFor="tk-cat">
              <Select id="tk-cat" value={ticket.category || "general"} onChange={(e) => patch({ category: e.target.value })} disabled={pending}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`sup.cat.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("sup.ticketAssignee")} htmlFor="tk-assignee">
              <div className="flex gap-1.5">
                <Input id="tk-assignee" value={assignee ?? ticket.assigned_to ?? ""} onChange={(e) => setAssignee(e.target.value)} placeholder={t("sup.unassigned")} />
                <Button variant="secondary" size="sm" disabled={pending || assignee === null} onClick={() => patch({ assigned_to: assignee ?? "" })}>
                  {t("common.save")}
                </Button>
              </div>
            </Field>
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-muted">
            <span>{t("sup.ticketChannel")}: <Badge tone="neutral">{t(`sup.channel.${ticket.channel || "portal"}`)}</Badge></span>
            <span>{t("common.date")}: {formatDate(ticket.created_at)}</span>
            {ticket.sla_due ? <span>{t("sup.ticketSla")}: {t("sup.slaDue", { time: formatRelative(ticket.sla_due) })}</span> : null}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-subtle">{t("sup.ticketNotes")} ({notes.length})</p>
            {notes.length === 0 ? (
              <p className="text-sm text-muted">{t("common.empty")}</p>
            ) : (
              <ul className="space-y-2">
                {notes.map((n: any) => (
                  <li key={n.id} className="rounded-control border border-line bg-panel p-3">
                    <p className="whitespace-pre-wrap text-sm text-ink">{n.body}</p>
                    <p className="mt-1 text-[11px] text-subtle">{n.author || "—"} · {formatRelative(n.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form onSubmit={addNote} className="space-y-2">
            <Field label={t("sup.ticketAddNote")} htmlFor="tk-note">
              <Textarea id="tk-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("sup.ticketNotePlaceholder")} />
            </Field>
            <Button type="submit" icon={Send} loading={pending} disabled={!note.trim()}>
              {t("sup.ticketAddNote")}
            </Button>
          </form>
        </div>
      ) : detail.error ? (
        <Banner tone="danger">{formatApiDetail(detail.error, t)}</Banner>
      ) : null}
    </Modal>
  )
}

function NewTicketModal({ open, onClose, schools, onDone }: { open: boolean; onClose: () => void; schools: any[]; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ customer_id: "", subject: "", body: "", priority: "normal", category: "general", channel: "portal", assigned_to: "" })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.subject.trim()) {
      setError(t("common.required"))
      return
    }
    const res = await run("/workspace/support/tickets", {
      method: "POST",
      json: { ...form, customer_id: form.customer_id ? Number(form.customer_id) : null, subject: form.subject.trim() },
    })
    if (res.ok) {
      setForm({ customer_id: "", subject: "", body: "", priority: "normal", category: "general", channel: "portal", assigned_to: "" })
      onDone()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("sup.ticketNew")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="ticket-form" icon={MessageSquarePlus} loading={pending}>
            {t("sup.ticketNew")}
          </Button>
        </>
      }
    >
      <form id="ticket-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("sup.ticketSchool")} htmlFor="t-school" className="sm:col-span-2">
            <Select id="t-school" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
              <option value="">{t("fin.selectSchool")}</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.school_code})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("sup.ticketSubject")} htmlFor="t-subject" className="sm:col-span-2">
            <Input id="t-subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required autoFocus />
          </Field>
          <Field label={t("sup.ticketBody")} htmlFor="t-body" className="sm:col-span-2">
            <Textarea id="t-body" rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </Field>
          <Field label={t("sup.ticketPriority")} htmlFor="t-priority">
            <Select id="t-priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {t(`sup.priority.${p}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("sup.ticketCategory")} htmlFor="t-cat">
            <Select id="t-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`sup.cat.${c}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("sup.ticketChannel")} htmlFor="t-channel">
            <Select id="t-channel" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {t(`sup.channel.${c}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("sup.ticketAssignee")} htmlFor="t-assignee">
            <Input id="t-assignee" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} placeholder={t("common.optional")} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
