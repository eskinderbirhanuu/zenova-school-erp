"use client"

import { useState, type FormEvent } from "react"
import { AlertTriangle, Plus, Printer, Repeat2 } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDate, formatDay, formatRelative } from "@/lib/format"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, StatCard, Tabs, Textarea, formatApiDetail } from "@/app/components/ui"
import { ChartCard, TrendArea } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace } from "./common"

const STAGES = ["queued", "printing", "quality_check", "ready", "delivered", "failed"]
const TYPES = ["id_card", "student_card", "staff_card", "certificate", "other"]

export function PrintingTeam() {
  const t = useT()
  const toast = useToast()
  const overview = useApi<any>("/workspace/printing/overview")
  const jobsApi = useApi<{ items: any[] }>("/workspace/printing/jobs")
  const stockApi = useApi<{ items: any[] }>("/workspace/printing/stock")
  const { pending, run } = useMutate()
  const [tab, setTab] = useState("board")
  const [newOpen, setNewOpen] = useState(false)
  const [stockOpen, setStockOpen] = useState(false)
  const [editStock, setEditStock] = useState<any | null>(null)
  const [activeJob, setActiveJob] = useState<any | null>(null)
  const [reprintJob, setReprintJob] = useState<any | null>(null)

  const k = overview.data?.kpis || {}
  const jobs: any[] = jobsApi.data?.items || []
  const stock: any[] = stockApi.data?.items || []
  const schools: any[] = overview.data?.schools || []

  function reload() {
    overview.reload()
    jobsApi.reload()
    stockApi.reload()
  }

  async function moveJob(job: any, status: string) {
    const res = await run(`/workspace/printing/jobs/${job.id}`, { method: "PATCH", json: { status } })
    if (res.ok) {
      toast.success(t("print.movedStage"))
      setActiveJob(null)
      reload()
    } else toast.error(formatApiDetail(res.detail, t))
  }

  const lowStock = stock.filter((s) => s.low)

  return (
    <TeamWorkspace teamKey="printing">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard label={t("print.kpiQueued")} value={k.queued ?? 0} tone="brand" loading={overview.loading} />
        <StatCard label={t("print.kpiInProgress")} value={k.in_progress ?? 0} tone="info" loading={overview.loading} />
        <StatCard label={t("print.kpiReady")} value={k.ready ?? 0} tone="success" loading={overview.loading} />
        <StatCard label={t("print.kpiDeliveredWeek")} value={k.delivered_week ?? 0} loading={overview.loading} />
        <StatCard label={t("print.kpiFailed")} value={k.failed ?? 0} tone={Number(k.failed) > 0 ? "danger" : "neutral"} loading={overview.loading} />
        <StatCard label={t("print.kpiCardsWeek")} value={k.cards_this_week ?? 0} tone="gold" loading={overview.loading} />
      </div>

      {lowStock.length > 0 ? (
        <Banner tone="warning" className="mt-4" action={<Button size="sm" variant="secondary" onClick={() => setTab("stock")}>{t("print.stock")}</Button>}>
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" aria-hidden /> {t("print.stockLow")}: {lowStock.map((s) => `${s.item} (${s.quantity}/${s.reorder_level})`).join(", ")}
          </span>
        </Banner>
      ) : null}

      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "board", label: t("print.board"), count: jobs.length },
            { id: "stock", label: t("print.stock"), count: stock.length },
            { id: "insights", label: t("print.throughput") },
          ]}
        />
        <div className="flex gap-2">
          <Button variant="secondary" icon={Plus} onClick={() => setStockOpen(true)}>
            {t("print.stockAdd")}
          </Button>
          <Button icon={Plus} onClick={() => setNewOpen(true)}>
            {t("print.jobNew")}
          </Button>
        </div>
      </div>

      {tab === "board" ? (
        jobs.length === 0 && !jobsApi.loading ? (
          <Card>
            <EmptyState title={t("print.emptyTitle")} body={t("print.emptyBody")} action={<Button size="sm" icon={Plus} onClick={() => setNewOpen(true)}>{t("print.jobNew")}</Button>} />
          </Card>
        ) : (
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
            {STAGES.map((stage) => {
              const items = jobs.filter((j) => j.status === stage)
              return (
                <div key={stage} className="flex w-[280px] shrink-0 flex-col rounded-card border border-line bg-panel2/60">
                  <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink">{t(`print.stage.${stage}`)}</span>
                    <span className="tabular rounded-full bg-panel px-1.5 text-[11px] text-muted">{items.length}</span>
                  </div>
                  <div className="flex-1 space-y-2 p-2">
                    {items.map((job) => (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => setActiveJob(job)}
                        className="w-full rounded-control border border-line bg-panel p-3 text-left transition hover:border-brand-300 hover:shadow-card"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-ink">{job.item}</p>
                          <span className="tabular shrink-0 rounded bg-panel2 px-1.5 text-[11px] text-muted">×{job.quantity}</span>
                        </div>
                        <p className="truncate text-xs text-muted">{job.school || "—"}</p>
                        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-subtle">
                          <span>{t(`print.type.${job.item_type}`)}</span>
                          {job.due_at ? <span className="tabular">{formatDate(job.due_at)}</span> : null}
                        </div>
                        {job.assigned_to ? <p className="mt-1 truncate text-[11px] text-subtle">{job.assigned_to}</p> : null}
                      </button>
                    ))}
                    {items.length === 0 ? <p className="py-4 text-center text-xs text-subtle">—</p> : null}
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : null}

      {tab === "stock" ? (
        <DataTable
          rows={stock}
          rowKey={(r) => r.id}
          loading={stockApi.loading}
          error={stockApi.error}
          onRetry={stockApi.reload}
          pageSize={12}
          searchable={(r) => `${r.item} ${r.label}`}
          onRowClick={setEditStock}
          emptyTitle={t("print.emptyTitle")}
          toolbar={<Button size="sm" icon={Plus} onClick={() => setStockOpen(true)}>{t("print.stockAdd")}</Button>}
          mobileTitle={(r) => r.item}
          columns={[
            {
              key: "item",
              header: t("print.stockItem"),
              render: (r) => (
                <div>
                  <p className="font-medium text-ink">{r.item}</p>
                  <p className="text-xs text-subtle">{r.label || "—"}</p>
                </div>
              ),
              sortValue: (r) => r.item,
            },
            { key: "qty", header: t("print.stockQty"), align: "right", render: (r) => <span className="tabular font-medium">{r.quantity} {r.unit || ""}</span>, sortValue: (r) => r.quantity },
            { key: "reorder", header: t("print.stockReorder"), align: "right", render: (r) => <span className="tabular">{r.reorder_level}</span>, sortValue: (r) => r.reorder_level },
            { key: "state", header: t("common.status"), render: (r) => (r.low ? <Badge tone="danger" dot>{t("print.stockLow")}</Badge> : <Badge tone="success">{t("staff.active")}</Badge>), sortValue: (r) => (r.low ? 1 : 0) },
            { key: "updated", header: t("common.date"), render: (r) => <span className="text-xs text-muted">{formatRelative(r.updated_at)}</span> },
          ]}
        />
      ) : null}

      {tab === "insights" ? (
        <ChartCard title={t("print.throughput")}>
          <TrendArea
            data={(overview.data?.throughput || []).map((u: any) => ({ day: formatDay(u.day), delivered: u.delivered }))}
            xKey="day"
            series={[{ key: "delivered", name: t("print.kpiDeliveredWeek") }]}
            height={260}
          />
        </ChartCard>
      ) : null}

      <NewJobModal
        open={newOpen}
        schools={schools}
        onClose={() => setNewOpen(false)}
        onDone={() => {
          setNewOpen(false)
          toast.success(t("print.jobCreated"))
          reload()
        }}
      />

      <StockModal
        open={stockOpen}
        onClose={() => setStockOpen(false)}
        onDone={() => {
          setStockOpen(false)
          toast.success(t("common.saved"))
          reload()
        }}
      />

      {editStock ? (
        <EditStockModal
          key={editStock.id}
          item={editStock}
          onClose={() => setEditStock(null)}
          onDone={() => {
            setEditStock(null)
            toast.success(t("common.saved"))
            reload()
          }}
        />
      ) : null}

      {activeJob ? (
        <Modal open onClose={() => setActiveJob(null)} title={activeJob.item} description={activeJob.school || undefined} variant="drawer">
          <JobDrawerBody
            job={activeJob}
            pending={pending}
            onClose={() => setActiveJob(null)}
            onMove={(status) => moveJob(activeJob, status)}
            onReprint={() => {
              setReprintJob(activeJob)
              setActiveJob(null)
            }}
            onSaved={() => {
              toast.success(t("common.saved"))
              setActiveJob(null)
              reload()
            }}
          />
        </Modal>
      ) : null}

      {reprintJob ? (
        <ReprintModal
          job={reprintJob}
          onClose={() => setReprintJob(null)}
          onDone={() => {
            setReprintJob(null)
            toast.success(t("print.reprintCreated"))
            reload()
          }}
        />
      ) : null}
    </TeamWorkspace>
  )
}

function JobDrawerBody({ job, pending, onClose, onMove, onReprint, onSaved }: { job: any; pending: boolean; onClose: () => void; onMove: (status: string) => void; onReprint: () => void; onSaved: () => void }) {
  const t = useT()
  const { run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ assigned_to: job.assigned_to || "", notes: job.notes || "", design_proof: job.design_proof || "", due_at: job.due_at ? String(job.due_at).slice(0, 10) : "" })

  async function save(e: FormEvent) {
    e.preventDefault()
    setError("")
    const res = await run(`/workspace/printing/jobs/${job.id}`, { method: "PATCH", json: { ...form, due_at: form.due_at || null } })
    if (res.ok) onSaved()
    else setError(formatApiDetail(res.detail, t))
  }

  return (
    <div className="space-y-4">
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone="brand">{t(`print.type.${job.item_type}`)}</Badge>
        <span className="tabular">×{job.quantity}</span>
        <span>{formatDate(job.created_at)}</span>
        {job.reprint_of ? <Badge tone="warning">{t("print.jobReprint")} #{job.reprint_of}</Badge> : null}
      </div>

      <div>
        <p className="label">{t("print.moveTo")}</p>
        <div className="flex flex-wrap gap-1.5">
          {STAGES.filter((s) => s !== job.status).map((s) => (
            <Button key={s} variant="secondary" size="sm" disabled={pending} onClick={() => onMove(s)}>
              {t(`print.stage.${s}`)}
            </Button>
          ))}
        </div>
      </div>

      <form onSubmit={save} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("print.jobAssignee")} htmlFor="j-assignee">
            <Input id="j-assignee" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} />
          </Field>
          <Field label={t("print.jobDue")} htmlFor="j-due">
            <Input id="j-due" type="date" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} />
          </Field>
        </div>
        <Field label={t("print.jobProof")} htmlFor="j-proof">
          <Input id="j-proof" value={form.design_proof} onChange={(e) => setForm({ ...form, design_proof: e.target.value })} placeholder="https://…" />
        </Field>
        <Field label={t("print.jobNotes")} htmlFor="j-notes">
          <Textarea id="j-notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={pending}>
            {t("common.save")}
          </Button>
          <Button variant="secondary" icon={Repeat2} onClick={onReprint}>
            {t("print.jobReprint")}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t("common.close")}
          </Button>
        </div>
      </form>
    </div>
  )
}

function NewJobModal({ open, schools, onClose, onDone }: { open: boolean; schools: any[]; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ item: "", item_type: "id_card", quantity: 1, customer_id: "", due_at: "", assigned_to: "", design_proof: "", notes: "" })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.item.trim()) {
      setError(t("common.required"))
      return
    }
    const res = await run("/workspace/printing/jobs", {
      method: "POST",
      json: {
        ...form,
        item: form.item.trim(),
        quantity: Number(form.quantity || 1),
        customer_id: form.customer_id ? Number(form.customer_id) : null,
        due_at: form.due_at || null,
      },
    })
    if (res.ok) {
      setForm({ item: "", item_type: "id_card", quantity: 1, customer_id: "", due_at: "", assigned_to: "", design_proof: "", notes: "" })
      onDone()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("print.jobNew")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="print-job-form" icon={Printer} loading={pending}>
            {t("print.jobCreate")}
          </Button>
        </>
      }
    >
      <form id="print-job-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("print.jobItem")} htmlFor="p-item" className="sm:col-span-2">
            <Input id="p-item" value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} required autoFocus />
          </Field>
          <Field label={t("print.jobType")} htmlFor="p-type">
            <Select id="p-type" value={form.item_type} onChange={(e) => setForm({ ...form, item_type: e.target.value })}>
              {TYPES.map((ty) => (
                <option key={ty} value={ty}>
                  {t(`print.type.${ty}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("print.jobQty")} htmlFor="p-qty">
            <Input id="p-qty" type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} required />
          </Field>
          <Field label={t("print.jobSchool")} htmlFor="p-school">
            <Select id="p-school" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
              <option value="">{t("fin.selectSchool")}</option>
              {schools.map((s: any) => (
                <option key={s.id} value={s.id}>
                  {s.name || s.school} {s.school_code ? `(${s.school_code})` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("print.jobDue")} htmlFor="p-due">
            <Input id="p-due" type="date" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} />
          </Field>
          <Field label={t("print.jobAssignee")} htmlFor="p-assignee">
            <Input id="p-assignee" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} />
          </Field>
          <Field label={t("print.jobProof")} htmlFor="p-proof">
            <Input id="p-proof" value={form.design_proof} onChange={(e) => setForm({ ...form, design_proof: e.target.value })} placeholder="https://…" />
          </Field>
          <Field label={t("print.jobNotes")} htmlFor="p-notes" className="sm:col-span-2">
            <Textarea id="p-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

function StockModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ item: "", label: "", quantity: 0, reorder_level: 0, unit: "pcs" })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.item.trim()) {
      setError(t("common.required"))
      return
    }
    const res = await run("/workspace/printing/stock", { method: "POST", json: { ...form, item: form.item.trim(), quantity: Number(form.quantity), reorder_level: Number(form.reorder_level) } })
    if (res.ok) {
      setForm({ item: "", label: "", quantity: 0, reorder_level: 0, unit: "pcs" })
      onDone()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("print.stockAdd")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="stock-form" loading={pending}>
            {t("common.add")}
          </Button>
        </>
      }
    >
      <form id="stock-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("print.stockItem")} htmlFor="s-item">
            <Input id="s-item" value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} required autoFocus />
          </Field>
          <Field label={t("print.stockLabel")} htmlFor="s-label">
            <Input id="s-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          </Field>
          <Field label={t("print.stockQty")} htmlFor="s-qty">
            <Input id="s-qty" type="number" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
          </Field>
          <Field label={t("print.stockReorder")} htmlFor="s-reorder">
            <Input id="s-reorder" type="number" min={0} value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: Number(e.target.value) })} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

function EditStockModal({ item, onClose, onDone }: { item: any; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ label: item.label || "", quantity: item.quantity ?? 0, reorder_level: item.reorder_level ?? 0, unit: item.unit || "pcs" })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    const res = await run(`/workspace/printing/stock/${item.id}`, { method: "PATCH", json: { ...form, quantity: Number(form.quantity), reorder_level: Number(form.reorder_level) } })
    if (res.ok) onDone()
    else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={item.item}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="stock-edit" loading={pending}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form id="stock-edit" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <Field label={t("print.stockLabel")} htmlFor="se-label">
          <Input id="se-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("print.stockQty")} htmlFor="se-qty">
            <Input id="se-qty" type="number" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
          </Field>
          <Field label={t("print.stockReorder")} htmlFor="se-reorder">
            <Input id="se-reorder" type="number" min={0} value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: Number(e.target.value) })} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

function ReprintModal({ job, onClose, onDone }: { job: any; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [reason, setReason] = useState("")

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    const res = await run(`/workspace/printing/jobs/${job.id}/reprint`, { method: "POST", json: { reason } })
    if (res.ok) onDone()
    else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("print.jobReprint")}
      description={`${job.item} · ${job.school || "—"}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="reprint-form" icon={Repeat2} loading={pending}>
            {t("print.jobReprint")}
          </Button>
        </>
      }
    >
      <form id="reprint-form" onSubmit={submit} className="space-y-3">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <Field label={t("print.jobReprintReason")} htmlFor="rp-reason">
          <Textarea id="rp-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
      </form>
    </Modal>
  )
}
