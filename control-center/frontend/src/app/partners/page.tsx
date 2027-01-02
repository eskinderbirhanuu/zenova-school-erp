"use client"

import { useState, type FormEvent } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { AppShell } from "@/app/components/AppShell"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, Checkbox, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Textarea, formatApiDetail } from "@/app/components/ui"

interface Partner {
  name: string
  tagline?: string | null
  description?: string | null
  logo?: string | null
  url?: string | null
  active?: boolean
  sort_order?: number
}

interface PartnerDoc {
  partners: Partner[]
  show_to_students: boolean
}

const EMPTY: Partner = { name: "", tagline: "", description: "", logo: "", url: "", active: true, sort_order: 0 }

export default function PartnersPage() {
  const t = useT()
  const toast = useToast()
  const doc = useApi<PartnerDoc>("/partners")
  const { pending, run } = useMutate()
  const [editing, setEditing] = useState<number | null>(null)
  const [form, setForm] = useState<Partner>(EMPTY)
  const [modalOpen, setModalOpen] = useState(false)
  const [error, setError] = useState("")
  const [removeIndex, setRemoveIndex] = useState<number | null>(null)
  const [showToStudents, setShowToStudents] = useState<boolean | null>(null)

  const data = doc.data
  const partners = data?.partners || []
  const showFlag = showToStudents ?? data?.show_to_students ?? false

  function openNew() {
    setEditing(null)
    setForm({ ...EMPTY, sort_order: partners.length })
    setError("")
    setModalOpen(true)
  }

  function openEdit(index: number) {
    setEditing(index)
    setForm({ ...EMPTY, ...partners[index] })
    setError("")
    setModalOpen(true)
  }

  function payload(p: Partner) {
    return {
      name: p.name.trim(),
      tagline: p.tagline?.trim() || null,
      description: p.description?.trim() || null,
      logo: p.logo?.trim() || null,
      url: p.url?.trim() || null,
      active: p.active !== false,
      sort_order: Number(p.sort_order) || 0,
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.name.trim()) {
      setError(t("common.required"))
      return
    }
    const res = editing === null ? await run("/partners", { method: "POST", json: payload(form) }) : await run(`/partners/${editing}`, { method: "PATCH", json: payload(form) })
    if (res.ok) {
      toast.success(t("part.saved"))
      setModalOpen(false)
      doc.reload()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  async function remove() {
    if (removeIndex === null) return
    const res = await run(`/partners/${removeIndex}`, { method: "DELETE" })
    if (res.ok) {
      toast.success(t("part.saved"))
      doc.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
    setRemoveIndex(null)
  }

  async function toggleShow(v: boolean) {
    setShowToStudents(v)
    const res = await run("", { method: "PUT", json: { partners: partners.map(payload), show_to_students: v } })
    if (res.ok) {
      toast.success(t("part.saved"))
      doc.reload()
    } else {
      setShowToStudents(null)
      toast.error(formatApiDetail(res.detail, t))
    }
  }

  const forbidden = doc.status === 403
  const visible = partners.filter((p) => p.active !== false)

  return (
    <AppShell>
      <PageHeader
        title={t("part.title")}
        subtitle={t("part.subtitle")}
        actions={
          !forbidden ? (
            <Button icon={Plus} onClick={openNew}>
              {t("part.add")}
            </Button>
          ) : null
        }
      />

      {forbidden ? <Banner tone="warning">{t("common.forbidden")}</Banner> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader title={t("part.title")} subtitle={`${partners.length} · ${t("part.preview")}`} />
            {doc.loading ? (
              <div className="space-y-3 p-5">
                <div className="skeleton h-14 w-full" />
                <div className="skeleton h-14 w-full" />
              </div>
            ) : partners.length === 0 ? (
              <EmptyState title={t("part.emptyTitle")} body={t("part.emptyBody")} action={!forbidden ? <Button size="sm" icon={Plus} onClick={openNew}>{t("part.add")}</Button> : undefined} />
            ) : (
              <ul className="divide-y divide-line">
                {partners.map((p, i) => (
                  <li key={`${p.name}-${i}`} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-control border border-line bg-panel2 text-xs font-semibold text-muted">
                      {p.logo ? (
                        // Partner logos are remote URLs; a plain img keeps next/image domains open.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.logo} alt="" className="h-full w-full object-contain" />
                      ) : (
                        p.name.slice(0, 2).toUpperCase()
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                      <p className="truncate text-xs text-muted">{p.tagline || p.description || p.url || "—"}</p>
                    </div>
                    {p.active === false ? <Badge tone="neutral">{t("staff.inactive")}</Badge> : null}
                    {!forbidden ? (
                      <div className="flex shrink-0 gap-1">
                        <Button variant="ghost" size="icon" aria-label={t("common.save")} onClick={() => openEdit(i)}>
                          <Pencil className="h-4 w-4" aria-hidden />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={t("part.remove")} onClick={() => setRemoveIndex(i)}>
                          <Trash2 className="h-4 w-4 text-danger-600" aria-hidden />
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {!forbidden && partners.length > 0 ? (
              <div className="border-t border-line px-5 py-3">
                <Checkbox label={t("part.showToStudents")} checked={showFlag} onChange={toggleShow} disabled={pending} />
              </div>
            ) : null}
          </Card>
        </div>

        <div>
          <Card>
            <CardHeader title={t("part.preview")} />
            <div className="p-4">
              <div className="mx-auto w-full max-w-[260px] rounded-[28px] border-[6px] border-brand-950 bg-canvas p-3 shadow-pop">
                <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-brand-950/30" />
                <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-subtle">{t("part.title")}</p>
                {visible.length === 0 ? (
                  <p className="mt-4 text-center text-xs text-muted">{t("part.emptyTitle")}</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {visible.map((p, i) => (
                      <li key={`${p.name}-${i}`} className="flex items-center gap-2.5 rounded-card border border-line bg-panel p-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-control bg-panel2 text-[10px] font-semibold text-muted">
                          {p.logo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.logo} alt="" className="h-full w-full object-contain" />
                          ) : (
                            p.name.slice(0, 2).toUpperCase()
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">{p.name}</p>
                          {p.tagline ? <p className="truncate text-[10px] text-muted">{p.tagline}</p> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing === null ? t("part.add") : form.name || t("part.title")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="partner-form" loading={pending}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        <form id="partner-form" onSubmit={save} className="space-y-4">
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <Field label={t("part.name")} htmlFor="p-name">
            <Input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label={t("part.tagline")} htmlFor="p-tagline">
            <Input id="p-tagline" value={form.tagline || ""} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
          </Field>
          <Field label={t("part.description")} htmlFor="p-desc">
            <Textarea id="p-desc" rows={2} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("part.logoUrl")} htmlFor="p-logo">
              <Input id="p-logo" type="url" value={form.logo || ""} onChange={(e) => setForm({ ...form, logo: e.target.value })} placeholder="https://…" />
            </Field>
            <Field label={t("part.website")} htmlFor="p-url">
              <Input id="p-url" type="url" value={form.url || ""} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("part.sortOrder")} htmlFor="p-sort">
              <Input id="p-sort" type="number" value={form.sort_order ?? 0} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} />
            </Field>
            <div className="flex items-end pb-2">
              <Checkbox label={t("part.active")} checked={form.active !== false} onChange={(v) => setForm({ ...form, active: v })} />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={removeIndex !== null}
        onClose={() => setRemoveIndex(null)}
        onConfirm={remove}
        title={t("part.remove")}
        body={removeIndex !== null ? partners[removeIndex]?.name : ""}
        confirmLabel={t("part.remove")}
        destructive
        pending={pending}
      />
    </AppShell>
  )
}
