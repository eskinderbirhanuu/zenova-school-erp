"use client"

import { useState, type FormEvent } from "react"
import { Cpu, Pencil, Plus, Trash2 } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, ConfirmDialog, Field, Input, Modal, Select, StatCard, Textarea, formatApiDetail, type Tone } from "@/app/components/ui"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace } from "./common"

const KINDS = ["nfc_card", "reader", "device"]
const STATUSES = ["in_stock", "assigned", "repair", "retired"]
const STATUS_TONE: Record<string, Tone> = { in_stock: "info", assigned: "success", repair: "warning", retired: "neutral" }

const EMPTY = { name: "", kind: "nfc_card", serial: "", school_id: "", status: "in_stock", notes: "" }

export function HardwareTeam() {
  const t = useT()
  const toast = useToast()
  const { data, loading, error, reload } = useApi<any>("/workspace/hardware/overview")
  const { pending, run } = useMutate()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<any | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState("")
  const [remove, setRemove] = useState<any | null>(null)

  const k = data?.kpis || {}
  const devices: any[] = data?.devices || []
  const schools: any[] = data?.schools || []

  function openNew() {
    setEditing(null)
    setForm(EMPTY)
    setFormError("")
    setModalOpen(true)
  }

  function openEdit(row: any) {
    setEditing(row)
    setForm({
      name: row.name || "",
      kind: row.kind || "device",
      serial: row.serial || "",
      school_id: row.school_id ? String(row.school_id) : "",
      status: row.status || "in_stock",
      notes: row.notes || "",
    })
    setFormError("")
    setModalOpen(true)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError("")
    if (!form.name.trim()) {
      setFormError(t("common.required"))
      return
    }
    const payload = {
      name: form.name.trim(),
      kind: form.kind,
      serial: form.serial.trim(),
      school_id: form.school_id ? Number(form.school_id) : null,
      status: form.status,
      notes: form.notes,
    }
    const res = editing ? await run(`/workspace/hardware/devices/${editing.id}`, { method: "PATCH", json: payload }) : await run("/workspace/hardware/devices", { method: "POST", json: payload })
    if (res.ok) {
      toast.success(t("hw.saved"))
      setModalOpen(false)
      reload()
    } else setFormError(formatApiDetail(res.detail, t))
  }

  async function doDelete() {
    if (!remove) return
    const res = await run(`/workspace/hardware/devices/${remove.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("hw.deleted"))
      reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
    setRemove(null)
  }

  return (
    <TeamWorkspace teamKey="hardware">
      {error ? <Banner tone="danger" className="mb-4">{error}</Banner> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <StatCard label={t("hw.kpiTotal")} value={k.total ?? 0} icon={Cpu} tone="brand" loading={loading} />
        <StatCard label={t("hw.kpiInStock")} value={k.in_stock ?? 0} tone="info" loading={loading} />
        <StatCard label={t("hw.kpiAssigned")} value={k.assigned ?? 0} tone="success" loading={loading} />
        <StatCard label={t("hw.kpiRepair")} value={k.repair ?? 0} tone="warning" loading={loading} />
        <StatCard label={t("hw.kpiReaders")} value={k.readers ?? 0} loading={loading} />
        <StatCard label={t("hw.kpiCards")} value={k.cards ?? 0} tone="gold" loading={loading} />
      </div>

      <div className="mt-6">
        <DataTable
          rows={devices}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={reload}
          pageSize={12}
          searchable={(r) => `${r.name} ${r.serial || ""} ${r.school || ""} ${r.kind} ${r.status}`}
          emptyTitle={t("hw.emptyTitle")}
          emptyBody={t("hw.emptyBody")}
          toolbar={
            <Button size="sm" icon={Plus} onClick={openNew}>
              {t("hw.deviceNew")}
            </Button>
          }
          mobileTitle={(r) => r.name}
          columns={[
            {
              key: "name",
              header: t("hw.deviceName"),
              render: (r) => (
                <div>
                  <p className="font-medium text-ink">{r.name}</p>
                  <p className="font-mono text-xs text-subtle">{r.serial || "—"}</p>
                </div>
              ),
              sortValue: (r) => r.name,
            },
            { key: "kind", header: t("hw.deviceKind"), render: (r) => <Badge tone="neutral">{t(`hw.kind.${r.kind}`)}</Badge>, sortValue: (r) => r.kind },
            { key: "status", header: t("hw.deviceStatus"), render: (r) => <Badge tone={STATUS_TONE[r.status] || "neutral"} dot>{t(`hw.status.${r.status}`)}</Badge>, sortValue: (r) => r.status },
            { key: "school", header: t("hw.deviceSchool"), render: (r) => r.school || "—", sortValue: (r) => r.school || "" },
            {
              key: "actions",
              header: t("common.actions"),
              align: "right",
              hideOnMobile: true,
              render: (r) => (
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="icon" aria-label={t("common.save")} onClick={() => openEdit(r)} icon={Pencil} />
                  <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={() => setRemove(r)} icon={Trash2} />
                </div>
              ),
            },
          ]}
        />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("hw.deviceName") : t("hw.deviceNew")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="device-form" loading={pending}>
              {editing ? t("common.save") : t("hw.deviceAdd")}
            </Button>
          </>
        }
      >
        <form id="device-form" onSubmit={submit} className="space-y-4">
          {formError ? <Banner tone="danger">{formError}</Banner> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("hw.deviceName")} htmlFor="d-name" className="sm:col-span-2">
              <Input id="d-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
            </Field>
            <Field label={t("hw.deviceKind")} htmlFor="d-kind">
              <Select id="d-kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {KINDS.map((kd) => (
                  <option key={kd} value={kd}>
                    {t(`hw.kind.${kd}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("hw.deviceStatus")} htmlFor="d-status">
              <Select id="d-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {t(`hw.status.${st}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("hw.deviceSerial")} htmlFor="d-serial">
              <Input id="d-serial" value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })} className="font-mono" />
            </Field>
            <Field label={t("hw.deviceSchool")} htmlFor="d-school">
              <Select id="d-school" value={form.school_id} onChange={(e) => setForm({ ...form, school_id: e.target.value })}>
                <option value="">—</option>
                {schools.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.school_code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("hw.deviceNotes")} htmlFor="d-notes" className="sm:col-span-2">
              <Textarea id="d-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={doDelete}
        title={t("common.delete")}
        body={remove?.name || ""}
        confirmLabel={t("common.delete")}
        destructive
        pending={pending}
      />
    </TeamWorkspace>
  )
}
