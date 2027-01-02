"use client"

import { useState, type FormEvent } from "react"
import { GitBranch, Plus, Rocket, Save } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatBytes, formatDate } from "@/lib/format"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, Checkbox, DetailRow, EmptyState, Field, Input, Modal, Select, StatCard, Tabs, Textarea, formatApiDetail } from "@/app/components/ui"
import { ChartCard, Donut, HBars } from "@/app/components/charts"
import { DataTable } from "@/app/components/DataTable"
import { TeamWorkspace } from "./common"

export function DeveloperTeam() {
  const t = useT()
  const toast = useToast()
  const overview = useApi<any>("/workspace/developer/overview")
  const releases = useApi<{ items: any[] }>("/workspace/developer/releases")
  const { pending, run } = useMutate()
  const [tab, setTab] = useState("releases")
  const [newOpen, setNewOpen] = useState(false)
  const [edit, setEdit] = useState<any | null>(null)

  const k = overview.data?.kpis || {}
  const rows: any[] = releases.data?.items || []
  const fleet: any[] = overview.data?.fleet || []
  const adoption: any[] = overview.data?.adoption || []

  function reload() {
    overview.reload()
    releases.reload()
  }

  return (
    <TeamWorkspace teamKey="developer">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("dev.kpiLatest")} value={k.latest_version ? `v${k.latest_version}` : "—"} icon={GitBranch} tone="brand" loading={overview.loading} />
        <StatCard label={t("dev.kpiReleases")} value={k.releases ?? 0} icon={Rocket} loading={overview.loading} hint={`${t("dev.mandatory")}: ${k.mandatory_releases ?? 0}`} />
        <StatCard label={t("dev.kpiUpToDate")} value={k.up_to_date ?? 0} tone="success" loading={overview.loading} hint={`${t("dev.schools")}: ${k.schools ?? 0}`} />
        <StatCard label={t("dev.kpiBehind")} value={k.behind ?? 0} tone={Number(k.behind) > 0 ? "warning" : "neutral"} loading={overview.loading} />
      </div>

      <div className="mb-4 mt-6 flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "releases", label: t("dev.releases"), count: rows.length },
            { id: "adoption", label: t("dev.adoption") },
            { id: "fleet", label: t("dev.fleet"), count: fleet.length },
            { id: "service", label: t("dev.service") },
          ]}
        />
        <Button icon={Plus} onClick={() => setNewOpen(true)}>
          {t("dev.releaseNew")}
        </Button>
      </div>

      {tab === "releases" ? (
        rows.length === 0 && !releases.loading ? (
          <Card>
            <EmptyState title={t("dev.emptyTitle")} body={t("dev.emptyBody")} action={<Button size="sm" icon={Plus} onClick={() => setNewOpen(true)}>{t("dev.releaseNew")}</Button>} />
          </Card>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            loading={releases.loading}
            error={releases.error}
            onRetry={releases.reload}
            pageSize={10}
            searchable={(r) => `${r.version} ${r.channel} ${r.changelog}`}
            onRowClick={setEdit}
            mobileTitle={(r) => `v${r.version}`}
            columns={[
              {
                key: "version",
                header: t("dev.version"),
                render: (r) => (
                  <div>
                    <p className="tabular font-semibold text-ink">v{r.version}</p>
                    <p className="text-xs text-subtle">{formatDate(r.released_at || r.created_at)}</p>
                  </div>
                ),
                sortValue: (r) => r.version,
              },
              { key: "channel", header: t("dev.channel"), render: (r) => <Badge tone={r.channel === "beta" ? "warning" : "brand"}>{r.channel === "beta" ? t("rel.beta") : t("rel.stable")}</Badge>, sortValue: (r) => r.channel },
              {
                key: "rollout",
                header: t("dev.rollout"),
                render: (r) => (
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-panel2">
                      <div className="h-full rounded-full bg-brand-600" style={{ width: `${r.rollout_percent ?? 0}%` }} />
                    </div>
                    <span className="tabular text-xs">{r.rollout_percent ?? 0}%</span>
                  </div>
                ),
                sortValue: (r) => r.rollout_percent ?? 0,
              },
              { key: "min", header: t("dev.minVersion"), render: (r) => <span className="tabular text-xs">{r.min_version}</span> },
              { key: "flags", header: t("common.status"), render: (r) => (r.is_mandatory ? <Badge tone="danger">{t("dev.mandatory")}</Badge> : <Badge tone="neutral">—</Badge>) },
              { key: "adoption", header: t("dev.adoption"), align: "right", render: (r) => <span className="tabular">{r.adoption ?? 0}</span>, sortValue: (r) => r.adoption ?? 0 },
            ]}
          />
        )
      ) : null}

      {tab === "adoption" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <ChartCard title={t("dev.adoptionChart")}>
            <Donut data={adoption.map((a: any) => ({ name: `v${a.version}`, value: a.schools }))} height={260} />
          </ChartCard>
          <ChartCard title={t("dev.adoption")}>
            <HBars items={adoption.map((a: any) => ({ label: `v${a.version}`, value: a.schools }))} />
          </ChartCard>
        </div>
      ) : null}

      {tab === "fleet" ? (
        <DataTable
          rows={fleet}
          rowKey={(r) => r.id}
          loading={overview.loading}
          pageSize={12}
          searchable={(r) => `${r.name} ${r.school_code} ${r.version || ""}`}
          emptyTitle={t("schools.emptyTitle")}
          mobileTitle={(r) => r.name}
          columns={[
            { key: "name", header: t("common.school"), render: (r) => <span className="font-medium text-ink">{r.name}</span>, sortValue: (r) => r.name },
            { key: "code", header: t("schools.code"), render: (r) => <span className="font-mono text-xs">{r.school_code}</span> },
            { key: "version", header: t("common.version"), render: (r) => <span className="tabular">{r.version || "—"}</span>, sortValue: (r) => r.version || "" },
            {
              key: "state",
              header: t("common.status"),
              render: (r) =>
                r.version && k.latest_version && r.version === k.latest_version ? (
                  <Badge tone="success" dot>{t("dev.kpiUpToDate")}</Badge>
                ) : (
                  <Badge tone="warning" dot>{t("dev.kpiBehind")}</Badge>
                ),
            },
            { key: "presence", header: t("schools.presence"), render: (r) => <Badge tone={r.presence === "online" ? "success" : r.presence === "stale" ? "warning" : "danger"}>{t(`ops.presence.${r.presence}`)}</Badge> },
          ]}
        />
      ) : null}

      {tab === "service" ? (
        <Card className="max-w-xl">
          <CardHeader title={t("dev.service")} />
          <dl className="px-5 py-2">
            <DetailRow label={t("dev.database")}>
              <Badge tone={overview.data?.service?.database === "ok" ? "success" : "danger"} dot>{overview.data?.service?.database || "—"}</Badge>
            </DetailRow>
            <DetailRow label={t("dev.versionCheck")}>
              <span className="tabular">v{overview.data?.service?.control_center_version || "—"}</span>
            </DetailRow>
          </dl>
        </Card>
      ) : null}

      <NewReleaseModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onDone={() => {
          setNewOpen(false)
          toast.success(t("dev.releaseCreated"))
          reload()
        }}
      />

      {edit ? (
        <EditReleaseModal
          key={edit.id}
          release={edit}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null)
            toast.success(t("dev.saved"))
            reload()
          }}
        />
      ) : null}
    </TeamWorkspace>
  )
}

function NewReleaseModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({ version: "", min_version: "0.0.0", changelog: "", channel: "stable", rollout_percent: 10, is_mandatory: false })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!/^\d+\.\d+\.\d+/.test(form.version.trim())) {
      setError(t("dev.semverHint"))
      return
    }
    const res = await run("/workspace/developer/releases", {
      method: "POST",
      json: { ...form, version: form.version.trim(), rollout_percent: Number(form.rollout_percent), min_version: form.min_version.trim() || "0.0.0" },
    })
    if (res.ok) {
      setForm({ version: "", min_version: "0.0.0", changelog: "", channel: "stable", rollout_percent: 10, is_mandatory: false })
      onDone()
    } else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("dev.releaseNew")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="release-new-form" loading={pending}>
            {t("dev.create")}
          </Button>
        </>
      }
    >
      <form id="release-new-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("dev.version")} htmlFor="r-version" hint={t("dev.semverHint")}>
            <Input id="r-version" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} placeholder="1.4.0" required autoFocus />
          </Field>
          <Field label={t("dev.minVersion")} htmlFor="r-min">
            <Input id="r-min" value={form.min_version} onChange={(e) => setForm({ ...form, min_version: e.target.value })} placeholder="0.0.0" />
          </Field>
          <Field label={t("dev.channel")} htmlFor="r-channel">
            <Select id="r-channel" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
              <option value="stable">{t("rel.stable")}</option>
              <option value="beta">{t("rel.beta")}</option>
            </Select>
          </Field>
          <Field label={`${t("dev.rollout")} %`} htmlFor="r-rollout" hint={t("dev.rolloutHint")}>
            <Input id="r-rollout" type="number" min={0} max={100} value={form.rollout_percent} onChange={(e) => setForm({ ...form, rollout_percent: Number(e.target.value) })} />
          </Field>
        </div>
        <Field label={t("dev.changelog")} htmlFor="r-changelog">
          <Textarea id="r-changelog" rows={4} value={form.changelog} onChange={(e) => setForm({ ...form, changelog: e.target.value })} />
        </Field>
        <Checkbox label={t("dev.mandatory")} checked={form.is_mandatory} onChange={(v) => setForm({ ...form, is_mandatory: v })} />
      </form>
    </Modal>
  )
}

function EditReleaseModal({ release, onClose, onDone }: { release: any; onClose: () => void; onDone: () => void }) {
  const t = useT()
  const { pending, run } = useMutate()
  const [error, setError] = useState("")
  const [form, setForm] = useState({
    rollout_percent: release.rollout_percent ?? 0,
    channel: release.channel || "stable",
    is_mandatory: !!release.is_mandatory,
    min_version: release.min_version || "0.0.0",
    changelog: release.changelog || "",
  })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError("")
    const res = await run(`/workspace/developer/releases/${release.id}`, { method: "PATCH", json: { ...form, rollout_percent: Number(form.rollout_percent) } })
    if (res.ok) onDone()
    else setError(formatApiDetail(res.detail, t))
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`v${release.version}`}
      description={t("dev.rolloutControl")}
      variant="drawer"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form="release-edit-form" icon={Save} loading={pending}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form id="release-edit-form" onSubmit={submit} className="space-y-4">
        {error ? <Banner tone="danger">{error}</Banner> : null}
        <dl>
          <DetailRow label={t("dev.version")}>v{release.version}</DetailRow>
          <DetailRow label={t("dev.adoption")}>{release.adoption ?? 0}</DetailRow>
          <DetailRow label={t("common.date")}>{formatDate(release.released_at || release.created_at)}</DetailRow>
          {release.file_size ? <DetailRow label={t("dev.fleet")}>{formatBytes(release.file_size)}</DetailRow> : null}
        </dl>
        <Field label={`${t("dev.rollout")} %`} htmlFor="re-rollout" hint={t("dev.rolloutHint")}>
          <Input id="re-rollout" type="number" min={0} max={100} value={form.rollout_percent} onChange={(e) => setForm({ ...form, rollout_percent: Number(e.target.value) })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("dev.channel")} htmlFor="re-channel">
            <Select id="re-channel" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
              <option value="stable">{t("rel.stable")}</option>
              <option value="beta">{t("rel.beta")}</option>
            </Select>
          </Field>
          <Field label={t("dev.minVersion")} htmlFor="re-min">
            <Input id="re-min" value={form.min_version} onChange={(e) => setForm({ ...form, min_version: e.target.value })} />
          </Field>
        </div>
        <Field label={t("dev.changelog")} htmlFor="re-changelog">
          <Textarea id="re-changelog" rows={4} value={form.changelog} onChange={(e) => setForm({ ...form, changelog: e.target.value })} />
        </Field>
        <Checkbox label={t("dev.mandatory")} checked={form.is_mandatory} onChange={(v) => setForm({ ...form, is_mandatory: v })} />
      </form>
    </Modal>
  )
}
