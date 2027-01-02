"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Plus, ShieldAlert } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDate, formatRelative } from "@/lib/format"
import { maskLicenseKey } from "@/lib/mask"
import { AppShell } from "@/app/components/AppShell"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, CopyButton, Field, Input, Modal, PageHeader, Select, formatApiDetail, type Tone } from "@/app/components/ui"
import { DataTable } from "@/app/components/DataTable"

interface LicenceRow {
  id: number
  customer_id: number
  license_key: string
  license_type: string
  status: string
  effective_status: string
  plan: string
  seats: number
  is_active: boolean
  issued_at: string
  expires_at: string
  last_validated: string | null
}

const TONES: Record<string, Tone> = { active: "success", pending: "info", suspended: "warning", expired: "danger", revoked: "neutral" }

export default function LicensesPage() {
  const t = useT()
  const router = useRouter()
  const toast = useToast()
  const licences = useApi<{ items: LicenceRow[]; total: number }>("/licenses?limit=200")
  const schools = useApi<{ items: { id: number; name: string; school_code: string; is_test: boolean }[] }>("/admin/schools/picker?include_test=true")
  const { pending, run } = useMutate()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState("")
  const [issued, setIssued] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ row: LicenceRow; action: "suspend" | "activate" | "revoke" } | null>(null)
  const [form, setForm] = useState({ customer_id: "", plan: "standard", license_type: "main", seats: 500, expires_at: "" })

  const schoolMap = new Map((schools.data?.items || []).map((s) => [s.id, s.name]))
  const rows = licences.data?.items || []

  function openGenerate() {
    const expiry = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
    setForm({ customer_id: "", plan: "standard", license_type: "main", seats: 500, expires_at: expiry })
    setError("")
    setIssued(null)
    setOpen(true)
  }

  async function generate(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.customer_id) {
      setError(t("fin.selectSchool"))
      return
    }
    const res = await run("/licenses/generate-key", {
      method: "POST",
      json: { customer_id: Number(form.customer_id), plan: form.plan, license_type: form.license_type, seats: Number(form.seats), expires_at: form.expires_at },
    })
    if (res.ok && res.data) {
      setIssued(res.data.license_key)
      licences.reload()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  async function doAction() {
    if (!confirm) return
    const res = await run(`/licenses/${confirm.row.id}/${confirm.action}`, { method: "POST" })
    if (res.ok) {
      toast.success(t("lic.done"))
      licences.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
    setConfirm(null)
  }

  const confirmText = confirm
    ? {
        suspend: { title: t("lic.suspendTitle"), body: t("lic.suspendBody"), label: t("lic.confirmSuspend"), bad: true },
        revoke: { title: t("lic.revokeTitle"), body: t("lic.revokeBody"), label: t("lic.confirmRevoke"), bad: true },
        activate: { title: t("lic.renewTitle"), body: t("lic.suspendBody"), label: t("lic.renew"), bad: false },
      }[confirm.action]
    : null

  return (
    <AppShell>
      <PageHeader
        title={t("lic.title")}
        subtitle={t("lic.subtitle")}
        actions={
          <Button icon={Plus} onClick={openGenerate}>
            {t("lic.new")}
          </Button>
        }
      />

      {licences.error ? <Banner tone="danger" className="mb-4">{formatApiDetail(licences.error, t)}</Banner> : null}

      <DataTable
        rows={rows}
        rowKey={(r) => r.id}
        loading={licences.loading}
        error={licences.loading ? "" : ""}
        onRetry={licences.reload}
        searchable={(r) => `${r.plan} ${r.license_type} ${r.effective_status} ${schoolMap.get(r.customer_id) || ""}`}
        pageSize={12}
        emptyTitle={t("lic.emptyTitle")}
        emptyBody={t("lic.emptyBody")}
        onRowClick={(r) => router.push(`/licenses/${r.id}`)}
        mobileTitle={(r) => `${schoolMap.get(r.customer_id) || `#${r.customer_id}`} · ${r.plan}`}
        columns={[
          {
            key: "school",
            header: t("lic.school"),
            render: (r) => (
              <Link href={`/licenses/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                {schoolMap.get(r.customer_id) || `#${r.customer_id}`}
              </Link>
            ),
            sortValue: (r) => schoolMap.get(r.customer_id) || "",
          },
          {
            key: "plan",
            header: t("lic.plan"),
            render: (r) => (
              <div>
                <p className="text-sm text-ink">{r.plan}</p>
                <p className="text-xs text-subtle">{r.license_type}</p>
              </div>
            ),
            sortValue: (r) => r.plan,
          },
          { key: "seats", header: t("lic.seats"), align: "right", render: (r) => <span className="tabular">{r.seats}</span>, sortValue: (r) => r.seats },
          { key: "expires", header: t("lic.expires"), render: (r) => <span className="tabular text-xs">{formatDate(r.expires_at)}</span>, sortValue: (r) => r.expires_at },
          {
            key: "status",
            header: t("lic.status"),
            render: (r) => (
              <Badge tone={TONES[r.effective_status || r.status] || "neutral"} dot>
                {t(`lic.status.${r.effective_status || r.status}`)}
              </Badge>
            ),
            sortValue: (r) => r.effective_status || r.status,
          },
          { key: "key", header: t("lic.key"), render: (r) => <span className="font-mono text-xs text-muted">{maskLicenseKey(r.license_key)}</span> },
          {
            key: "actions",
            header: t("lic.actions"),
            align: "right",
            hideOnMobile: true,
            render: (r) => {
              const st = r.effective_status || r.status
              return (
                <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {st === "active" ? (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => router.push(`/licenses/${r.id}`)}>
                        {t("lic.renew")}
                      </Button>
                      <Button variant="ghost" size="icon" title={t("lic.suspend")} aria-label={t("lic.suspend")} onClick={() => setConfirm({ row: r, action: "suspend" })} icon={ShieldAlert} />
                    </>
                  ) : st === "suspended" ? (
                    <Button variant="secondary" size="sm" onClick={() => setConfirm({ row: r, action: "activate" })}>
                      {t("staff.enable")}
                    </Button>
                  ) : null}
                </div>
              )
            },
          },
        ]}
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={issued ? t("lic.key") : t("lic.generateTitle")}
        description={issued ? undefined : t("lic.generateBody")}
        footer={
          issued ? (
            <Button onClick={() => setOpen(false)}>{t("common.close")}</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" form="licence-form" loading={pending}>
                {t("lic.generate")}
              </Button>
            </>
          )
        }
      >
        {issued ? (
          <div className="space-y-3">
            <Banner tone="success">{t("schools.createdOk")}</Banner>
            <p className="text-sm text-muted">{t("schools.wizardKeyWarn")}</p>
            <div className="flex items-center gap-2 rounded-control border border-line bg-panel2 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-sm text-ink">{issued}</code>
              <CopyButton value={issued} />
            </div>
          </div>
        ) : (
          <form id="licence-form" onSubmit={generate} className="space-y-4">
            {error ? <Banner tone="danger">{error}</Banner> : null}
            <Field label={t("lic.school")} htmlFor="lic-school">
              <Select id="lic-school" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} required>
                <option value="">{t("fin.selectSchool")}</option>
                {(schools.data?.items || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.school_code})
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("lic.plan")} htmlFor="lic-plan">
                <Select id="lic-plan" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
                  {["basic", "standard", "premium"].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("lic.type")} htmlFor="lic-type">
                <Select id="lic-type" value={form.license_type} onChange={(e) => setForm({ ...form, license_type: e.target.value })}>
                  {["main", "branch", "trial", "monthly", "yearly", "lifetime"].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("lic.seats")} htmlFor="lic-seats">
                <Input id="lic-seats" type="number" min={1} value={form.seats} onChange={(e) => setForm({ ...form, seats: Number(e.target.value) })} />
              </Field>
              <Field label={t("lic.expires")} htmlFor="lic-exp">
                <Input id="lic-exp" type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
              </Field>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirmText?.title || ""}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button variant={confirmText?.bad ? "danger" : "primary"} loading={pending} onClick={doAction}>
              {confirmText?.label}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{confirmText?.body}</p>
        {confirm ? <p className="mt-2 text-sm font-medium text-ink">{schoolMap.get(confirm.row.customer_id) || `#${confirm.row.customer_id}`}</p> : null}
        {confirm?.row.last_validated ? <p className="mt-1 text-xs text-subtle">{t("schools.lastSeen")}: {formatRelative(confirm.row.last_validated)}</p> : null}
      </Modal>
    </AppShell>
  )
}
