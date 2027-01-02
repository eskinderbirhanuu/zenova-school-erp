"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BadgeCheck, Copy as CopyIcon, FlaskConical, Plus } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { api } from "@/lib/api"
import { formatDate, formatRelative } from "@/lib/format"
import { AppShell } from "@/app/components/AppShell"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Checkbox, CopyButton, Field, Input, Modal, PageHeader, Select, formatApiDetail, type Tone } from "@/app/components/ui"
import { DataTable } from "@/app/components/DataTable"

interface School {
  id: number
  name: string
  school_code: string
  domain: string
  email: string
  phone: string
  city: string
  school_type: string
  is_active: boolean
  is_test: boolean
  version: string
  last_seen_at: string | null
  license_status: string
  created_at: string
}

const LIC_TONES: Record<string, Tone> = { active: "success", pending: "info", suspended: "warning", expired: "danger", revoked: "neutral", unknown: "neutral" }

function presence(lastSeen: string | null): "online" | "stale" | "offline" {
  if (!lastSeen) return "offline"
  const mins = (Date.now() - new Date(lastSeen).getTime()) / 60000
  if (mins <= 10) return "online"
  if (mins <= 24 * 60) return "stale"
  return "offline"
}

const EMPTY_WIZARD = {
  name: "",
  school_code: "",
  domain: "",
  email: "",
  phone: "",
  city: "",
  school_type: "main",
  plan: "standard",
  seats: 500,
  expires_at: "",
  license_type: "main",
}

export default function SchoolsPage() {
  const t = useT()
  const router = useRouter()
  const toast = useToast()
  const [showTest, setShowTest] = useState(false)
  const schools = useApi<{ total: number; items: School[] }>(`/customers?include_test=${showTest}&limit=200`)
  const { pending, run } = useMutate()
  const [marking, setMarking] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(EMPTY_WIZARD)
  const [error, setError] = useState("")
  const [created, setCreated] = useState<{ name: string; license_key: string } | null>(null)

  const rows = schools.data?.items || []
  const total = schools.data?.total ?? rows.length

  async function markTest() {
    setMarking(true)
    const res = await api<{ marked: number; changed: number }>("/admin/test-data/mark", { method: "POST", json: { mark: true } })
    setMarking(false)
    if (res.ok && res.data) {
      toast.success(t("schools.markTestDone", { marked: res.data.changed }))
      schools.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
  }

  function openWizard() {
    const expiry = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
    setForm({ ...EMPTY_WIZARD, expires_at: expiry })
    setStep(0)
    setError("")
    setCreated(null)
    setWizardOpen(true)
  }

  function validateStep(): boolean {
    if (step === 0) {
      if (!form.name.trim() || !/^[A-Z0-9-]+$/.test(form.school_code.trim()) || !/^[a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9]$/.test(form.domain.trim()) || !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
        setError(t("common.required"))
        return false
      }
    }
    if (step === 1) {
      if (!form.expires_at || Number(form.seats) < 1) {
        setError(t("common.required"))
        return false
      }
    }
    setError("")
    return true
  }

  function next() {
    if (!validateStep()) return
    setStep((s) => Math.min(2, s + 1))
  }

  async function create(e: FormEvent) {
    e.preventDefault()
    if (!validateStep()) return
    const res = await run("/customers/school-with-license", {
      method: "POST",
      json: {
        name: form.name.trim(),
        school_code: form.school_code.trim().toUpperCase(),
        domain: form.domain.trim().toLowerCase(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        city: form.city.trim(),
        school_type: form.school_type,
        license_type: form.license_type,
        plan: form.plan,
        seats: Number(form.seats),
        expires_at: form.expires_at,
      },
    })
    if (res.ok && res.data) {
      setCreated({ name: res.data.customer?.name || form.name, license_key: res.data.license_key })
      toast.success(t("schools.createdOk"))
      schools.reload()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  function closeWizard() {
    setWizardOpen(false)
    if (created) router.push("/schools")
  }

  return (
    <AppShell>
      <PageHeader
        title={t("schools.title")}
        subtitle={t("schools.subtitle")}
        actions={
          <>
            <Button variant="secondary" icon={FlaskConical} loading={marking} onClick={markTest}>
              {t("schools.markTest")}
            </Button>
            <Button icon={Plus} onClick={openWizard}>
              {t("schools.new")}
            </Button>
          </>
        }
      />

      {schools.error ? <Banner tone="danger" className="mb-4">{formatApiDetail(schools.error, t)}</Banner> : null}

      <DataTable
        rows={rows}
        rowKey={(r) => r.id}
        loading={schools.loading}
        error={schools.loading ? "" : schools.error && schools.status !== 200 ? "" : ""}
        searchable={(r) => `${r.name} ${r.school_code} ${r.domain} ${r.city || ""}`}
        searchPlaceholder={t("schools.search")}
        pageSize={12}
        emptyTitle={t("schools.emptyTitle")}
        emptyBody={t("schools.emptyBody")}
        toolbar={
          <div className="flex flex-wrap items-center gap-3">
            <Checkbox label={t("schools.showTest")} checked={showTest} onChange={setShowTest} />
            <span className="tabular text-xs text-muted">{total}</span>
          </div>
        }
        onRowClick={(r) => router.push(`/schools/${r.id}`)}
        mobileTitle={(r) => (
          <span className="flex items-center gap-2">
            {r.name}
            {r.is_test ? <Badge tone="gold">{t("common.test")}</Badge> : null}
          </span>
        )}
        columns={[
          {
            key: "name",
            header: t("common.school"),
            render: (r) => (
              <div>
                <Link href={`/schools/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-brand-700 hover:underline dark:text-brand-300">
                  {r.name}
                </Link>
                <p className="text-xs text-subtle">{[r.city, r.email].filter(Boolean).join(" · ")}</p>
              </div>
            ),
            sortValue: (r) => r.name,
          },
          { key: "code", header: t("schools.code"), render: (r) => <span className="font-mono text-xs">{r.school_code}</span>, sortValue: (r) => r.school_code },
          { key: "domain", header: t("schools.domain"), render: (r) => <span className="text-xs">{r.domain}</span> },
          {
            key: "licence",
            header: t("schools.licence"),
            render: (r) => (
              <Badge tone={LIC_TONES[r.license_status] || "neutral"} dot>
                {t(`lic.status.${r.license_status || "unknown"}`)}
              </Badge>
            ),
            sortValue: (r) => r.license_status,
          },
          {
            key: "presence",
            header: t("schools.presence"),
            render: (r) => {
              const p = presence(r.last_seen_at)
              return (
                <span title={r.last_seen_at ? formatRelative(r.last_seen_at) : ""}>
                  <Badge tone={p === "online" ? "success" : p === "stale" ? "warning" : "danger"} dot>
                    {t(`ops.presence.${p}`)}
                  </Badge>
                </span>
              )
            },
            sortValue: (r) => r.last_seen_at || "",
          },
          {
            key: "test",
            header: t("common.test"),
            render: (r) => (r.is_test ? <Badge tone="gold">{t("schools.test")}</Badge> : <span className="text-subtle">—</span>),
          },
        ]}
      />

      <Modal
        open={wizardOpen}
        onClose={closeWizard}
        title={created ? t("schools.wizardKeyOnce") : t("schools.new")}
        description={created ? undefined : [t("schools.wizardSchool"), t("schools.wizardPlan"), t("schools.wizardReview")][step] + ` (${step + 1}/3)`}
        size="lg"
        footer={
          created ? (
            <Button onClick={closeWizard}>{t("common.close")}</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => (step === 0 ? setWizardOpen(false) : setStep((s) => s - 1))} disabled={pending}>
                {step === 0 ? t("common.cancel") : t("common.back")}
              </Button>
              {step < 2 ? (
                <Button onClick={next}>{t("common.next")}</Button>
              ) : (
                <Button type="submit" form="school-wizard" loading={pending}>
                  {t("schools.wizardCreate")}
                </Button>
              )}
            </>
          )
        }
      >
        {created ? (
          <div className="space-y-4">
            <Banner tone="success">{t("schools.createdOk")}</Banner>
            <p className="text-sm text-muted">{t("schools.wizardKeyWarn")}</p>
            <div className="flex items-center gap-2 rounded-control border border-line bg-panel2 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-sm text-ink">{created.license_key}</code>
              <CopyButton value={created.license_key} />
            </div>
            <p className="text-sm font-medium text-ink">{created.name}</p>
          </div>
        ) : (
          <form id="school-wizard" onSubmit={create} className="space-y-4">
            {error ? <Banner tone="danger">{error}</Banner> : null}
            {step === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("common.name")} htmlFor="w-name" className="sm:col-span-2">
                  <Input id="w-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </Field>
                <Field label={t("schools.code")} htmlFor="w-code" hint="ETB-001">
                  <Input id="w-code" value={form.school_code} onChange={(e) => setForm({ ...form, school_code: e.target.value.toUpperCase() })} className="font-mono" required />
                </Field>
                <Field label={t("schools.domain")} htmlFor="w-domain" hint={t("schools.domainHint")}>
                  <Input id="w-domain" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value.toLowerCase() })} required />
                </Field>
                <Field label={t("schools.email")} htmlFor="w-email">
                  <Input id="w-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                </Field>
                <Field label={t("schools.phone")} htmlFor="w-phone">
                  <Input id="w-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </Field>
                <Field label={t("schools.city")} htmlFor="w-city">
                  <Input id="w-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </Field>
                <Field label={t("schools.type")} htmlFor="w-type">
                  <Select id="w-type" value={form.school_type} onChange={(e) => setForm({ ...form, school_type: e.target.value })}>
                    <option value="main">main</option>
                    <option value="branch">branch</option>
                  </Select>
                </Field>
              </div>
            ) : null}
            {step === 1 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("schools.plan")} htmlFor="w-plan">
                  <Select id="w-plan" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
                    <option value="basic">basic</option>
                    <option value="standard">standard</option>
                    <option value="premium">premium</option>
                  </Select>
                </Field>
                <Field label={t("lic.type")} htmlFor="w-lictype">
                  <Select id="w-lictype" value={form.license_type} onChange={(e) => setForm({ ...form, license_type: e.target.value })}>
                    {["main", "branch", "trial", "monthly", "yearly", "lifetime"].map((lt) => (
                      <option key={lt} value={lt}>
                        {lt}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("schools.wizardSeats")} htmlFor="w-seats">
                  <Input id="w-seats" type="number" min={1} value={form.seats} onChange={(e) => setForm({ ...form, seats: Number(e.target.value) })} />
                </Field>
                <Field label={t("schools.wizardExpiry")} htmlFor="w-expiry">
                  <Input id="w-expiry" type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
                </Field>
              </div>
            ) : null}
            {step === 2 ? (
              <dl className="divide-y divide-line rounded-card border border-line px-4">
                {[
                  [t("common.name"), form.name],
                  [t("schools.code"), form.school_code],
                  [t("schools.domain"), form.domain],
                  [t("schools.email"), form.email],
                  [t("schools.phone"), form.phone || "—"],
                  [t("schools.city"), form.city || "—"],
                  [t("schools.plan"), form.plan],
                  [t("lic.type"), form.license_type],
                  [t("schools.wizardSeats"), String(form.seats)],
                  [t("schools.wizardExpiry"), formatDate(form.expires_at)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4 py-2 text-sm">
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </form>
        )}
      </Modal>
    </AppShell>
  )
}
