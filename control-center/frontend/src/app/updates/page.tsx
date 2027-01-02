"use client"

import { useRef, useState, type FormEvent } from "react"
import { Download, Plus, Upload } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { download } from "@/lib/api"
import { formatBytes, formatDate } from "@/lib/format"
import { AppShell } from "@/app/components/AppShell"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Checkbox, Field, Input, Modal, PageHeader, Textarea, formatApiDetail } from "@/app/components/ui"
import { DataTable } from "@/app/components/DataTable"

interface UpdateRow {
  id: number
  version: string
  changelog: string
  file_size: number
  checksum: string
  is_mandatory: boolean
  min_version: string
  created_at: string
  rollout_percent: number
  channel: string
  released_at: string | null
}

export default function UpdatesPage() {
  const t = useT()
  const toast = useToast()
  const updates = useApi<UpdateRow[]>("/updates")
  const { pending, run } = useMutate()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState("")
  const [form, setForm] = useState({ version: "", min_version: "0.0.0", changelog: "", is_mandatory: false })
  const [file, setFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!/^\d+\.\d+\.\d+/.test(form.version.trim())) {
      setError(t("rel.semverHint"))
      return
    }
    if (!file) {
      setError(t("rel.file"))
      return
    }
    const body = new FormData()
    body.set("version", form.version.trim())
    body.set("min_version", form.min_version.trim() || "0.0.0")
    body.set("changelog", form.changelog)
    body.set("is_mandatory", form.is_mandatory ? "true" : "false")
    body.set("file", file)
    const res = await run("/updates", { method: "POST", body })
    if (res.ok) {
      toast.success(t("rel.saved"))
      setOpen(false)
      setForm({ version: "", min_version: "0.0.0", changelog: "", is_mandatory: false })
      setFile(null)
      if (fileRef.current) fileRef.current.value = ""
      updates.reload()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  return (
    <AppShell>
      <PageHeader
        title={t("rel.title")}
        subtitle={t("rel.subtitle")}
        actions={
          <Button icon={Plus} onClick={() => { setError(""); setOpen(true) }}>
            {t("rel.new")}
          </Button>
        }
      />

      {updates.error ? <Banner tone="danger" className="mb-4">{formatApiDetail(updates.error, t)}</Banner> : null}

      <DataTable
        rows={updates.data || []}
        rowKey={(r) => r.id}
        loading={updates.loading}
        error={updates.loading ? "" : updates.error && updates.status !== 200 ? formatApiDetail(updates.error, t) : ""}
        onRetry={updates.reload}
        pageSize={8}
        searchable={(r) => `${r.version} ${r.changelog} ${r.channel}`}
        emptyTitle={t("rel.emptyTitle")}
        emptyBody={t("rel.emptyBody")}
        mobileTitle={(r) => `v${r.version}`}
        columns={[
          {
            key: "version",
            header: t("rel.version"),
            render: (r) => (
              <div>
                <p className="tabular font-semibold text-ink">v{r.version}</p>
                <p className="text-xs text-subtle">{formatDate(r.released_at || r.created_at)}</p>
              </div>
            ),
            sortValue: (r) => r.version,
          },
          {
            key: "channel",
            header: t("rel.channel"),
            render: (r) => <Badge tone={r.channel === "beta" ? "warning" : "brand"}>{r.channel === "beta" ? t("rel.beta") : t("rel.stable")}</Badge>,
          },
          { key: "min", header: t("rel.minVersion"), render: (r) => <span className="tabular">{r.min_version}</span> },
          {
            key: "rollout",
            header: t("rel.rollout"),
            align: "right",
            render: (r) => <span className="tabular">{r.rollout_percent ?? 100}%</span>,
            sortValue: (r) => r.rollout_percent ?? 100,
          },
          { key: "size", header: t("common.download"), align: "right", render: (r) => <span className="tabular">{formatBytes(r.file_size)}</span> },
          {
            key: "flags",
            header: t("common.status"),
            render: (r) => (r.is_mandatory ? <Badge tone="danger">{t("rel.mandatory")}</Badge> : <Badge tone="neutral">{t("rel.stable")}</Badge>),
          },
          {
            key: "actions",
            header: t("common.actions"),
            align: "right",
            hideOnMobile: true,
            render: (r) => (
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={() => download(`/updates/${r.id}/download`, `zenova-${r.version}.tar.gz`)}
              >
                {t("common.download")}
              </Button>
            ),
          },
        ]}
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("rel.newTitle")}
        description={t("rel.uploadNote")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="release-form" icon={Upload} loading={pending}>
              {t("rel.apply")}
            </Button>
          </>
        }
      >
        <form id="release-form" onSubmit={submit} className="space-y-4">
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("rel.version")} htmlFor="rel-version" hint={t("rel.semverHint")}>
              <Input id="rel-version" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} placeholder="1.4.0" required />
            </Field>
            <Field label={t("rel.minVersion")} htmlFor="rel-min">
              <Input id="rel-min" value={form.min_version} onChange={(e) => setForm({ ...form, min_version: e.target.value })} placeholder="0.0.0" />
            </Field>
          </div>
          <Field label={t("rel.changelog")} htmlFor="rel-changelog">
            <Textarea id="rel-changelog" rows={4} value={form.changelog} onChange={(e) => setForm({ ...form, changelog: e.target.value })} />
          </Field>
          <Field label={t("rel.file")} htmlFor="rel-file">
            <input
              id="rel-file"
              ref={fileRef}
              type="file"
              accept=".tar.gz,.tgz,.gz,application/gzip"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-muted file:mr-3 file:rounded-control file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-700 hover:file:bg-brand-100"
            />
          </Field>
          <Checkbox label={t("rel.mandatory")} checked={form.is_mandatory} onChange={(v) => setForm({ ...form, is_mandatory: v })} />
        </form>
      </Modal>
    </AppShell>
  )
}
