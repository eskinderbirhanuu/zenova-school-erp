"use client"

import { useState } from "react"
import { Download, Monitor, Moon, Search, Sun } from "lucide-react"
import { useT, LANGS, useLang } from "@/lib/i18n"
import { useApi, useSession } from "@/lib/session"
import { api } from "@/lib/api"
import { useTheme, type Accent, type ThemeMode } from "@/lib/theme"
import { formatDateTime, formatRelative } from "@/lib/format"
import { AppShell } from "@/app/components/AppShell"
import { Badge, Banner, Button, Card, CardHeader, DetailRow, EmptyState, Input, PageHeader, Segmented, Select, Tabs, cx } from "@/app/components/ui"
import { DataTable } from "@/app/components/DataTable"
import { useEffect } from "react"

interface AuditRow {
  id: number
  actor: string
  action: string
  entity_type: string
  entity_id: string
  detail: string
  ip: string
  created_at: string
  sentence: string
}

function downloadCsv(rows: AuditRow[]) {
  const header = ["id", "created_at", "actor", "action", "entity_type", "entity_id", "detail", "ip", "sentence"]
  const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
  const csv = [header.join(","), ...rows.map((r) => header.map((h) => escape((r as any)[h])).join(","))].join("\n")
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = "audit-log.csv"
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export default function SettingsPage() {
  const t = useT()
  const [lang, setLang] = useLang()
  const theme = useTheme()
  const { me } = useSession()
  const [tab, setTab] = useState("general")
  const [version, setVersion] = useState<any>(null)

  useEffect(() => {
    api("/version", { auth: false }).then((res) => {
      if (res.ok) setVersion(res.data)
    })
  }, [])

  return (
    <AppShell>
      <PageHeader title={t("set.title")} subtitle={t("set.subtitle")} />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "general", label: t("set.general") },
          { id: "appearance", label: t("set.appearance") },
          { id: "security", label: t("set.security") },
          { id: "audit", label: t("set.audit") },
        ]}
      />

      {tab === "general" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={t("set.language")} />
            <div className="space-y-4 p-5">
              <p className="text-sm text-muted">{t("set.appearanceNote")}</p>
              <div className="max-w-xs">
                <label className="label" htmlFor="set-lang">
                  {t("common.language")}
                </label>
                <Select id="set-lang" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>
                  {LANGS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title={t("set.about")} />
            <dl className="px-5 py-2">
              <DetailRow label={t("set.product")}>{t("app.name")}</DetailRow>
              <DetailRow label={t("common.version")}>
                <span className="tabular">v{version?.version || process.env.NEXT_PUBLIC_CC_VERSION || "1.3.0"}</span>
              </DetailRow>
              <DetailRow label={t("common.build")}>
                <span className="tabular">{version?.git_sha || process.env.NEXT_PUBLIC_GIT_SHA || "—"}</span>
              </DetailRow>
              {version?.build_time || version?.built_at ? (
                <DetailRow label={t("common.date")}>{formatDateTime(version.build_time || version.built_at)}</DetailRow>
              ) : null}
            </dl>
          </Card>
        </div>
      ) : null}

      {tab === "appearance" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={t("set.mode")} />
            <div className="space-y-4 p-5">
              <p className="text-sm text-muted">{t("set.appearanceNote")}</p>
              <Segmented
                ariaLabel={t("set.mode")}
                value={theme.mode}
                onChange={(v) => theme.setMode(v as ThemeMode)}
                options={[
                  { id: "light", label: t("common.light") },
                  { id: "dark", label: t("common.dark") },
                  { id: "system", label: t("common.system") },
                ]}
              />
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    { id: "light", label: t("common.light"), icon: Sun, dark: false },
                    { id: "dark", label: t("common.dark"), icon: Moon, dark: true },
                    { id: "system", label: t("common.system"), icon: Monitor, dark: false },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => theme.setMode(m.id)}
                    aria-pressed={theme.mode === m.id}
                    className={cx("rounded-card border p-3 text-left transition", theme.mode === m.id ? "border-brand-500 ring-2 ring-brand-500/25" : "border-line hover:border-brand-300")}
                  >
                    <div className={cx("mb-2 flex h-14 items-end gap-1 rounded-control p-2", m.dark ? "bg-brand-950" : "bg-canvas")}>
                      <span className={cx("h-2 w-2 rounded-full", m.dark ? "bg-gold-400" : "bg-brand-700")} />
                      <span className={cx("ml-auto h-6 w-12 rounded", m.dark ? "bg-panel2" : "bg-panel")} />
                    </div>
                    <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                      <m.icon className="h-3.5 w-3.5" aria-hidden /> {m.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title={t("set.accent")} />
            <div className="space-y-3 p-5">
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    { id: "navy", label: t("set.accentNavy"), color: "#2a4696", soft: "#e8eefb" },
                    { id: "gold", label: t("set.accentGold"), color: "#c7880a", soft: "#fdf3d7" },
                    { id: "teal", label: t("set.accentTeal"), color: "#0e7e78", soft: "#d9f2ef" },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => theme.setAccent(a.id as Accent)}
                    aria-pressed={theme.accent === a.id}
                    className={cx("rounded-card border p-3 transition", theme.accent === a.id ? "border-brand-500 ring-2 ring-brand-500/25" : "border-line hover:border-brand-300")}
                  >
                    <div className="flex h-10 items-center gap-2 rounded-control px-2" style={{ background: a.soft }}>
                      <span className="h-5 w-5 rounded-full" style={{ background: a.color }} />
                      <span className="h-2 w-12 rounded-full" style={{ background: a.color }} />
                    </div>
                    <span className="mt-2 block text-xs font-medium text-ink">{a.label}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-subtle">{t("set.appearanceNote")}</p>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "security" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={t("set.account")} />
            <dl className="px-5 py-2">
              <DetailRow label={t("set.signedInAs")}>{me?.email}</DetailRow>
              <DetailRow label={t("common.name")}>{me?.full_name || "—"}</DetailRow>
              <DetailRow label={t("staff.team")}>
                <Badge tone={me?.is_owner ? "gold" : "brand"}>{me?.is_owner ? t("nav.owner") : me?.team_title || me?.team}</Badge>
              </DetailRow>
              {me?.title ? <DetailRow label={t("staff.jobTitle")}>{me.title}</DetailRow> : null}
              <DetailRow label={t("staff.mfa")}>
                <Badge tone="success" dot>
                  {t("sec.check.staff_mfa")}
                </Badge>
              </DetailRow>
            </dl>
          </Card>
          <Card>
            <CardHeader title={t("set.licenceServer")} />
            <div className="space-y-3 p-5 text-sm text-muted">
              <p>{t("set.licenceServerNote")}</p>
              <p className="rounded-control border border-line bg-panel2 p-3 text-xs">{t("login.footer")}</p>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "audit" ? <AuditTab /> : null}
    </AppShell>
  )
}

function AuditTab() {
  const t = useT()
  const [q, setQ] = useState("")
  const [actor, setActor] = useState("")
  const [query, setQuery] = useState({ q: "", actor: "" })
  const path = `/admin/audit-log?q=${encodeURIComponent(query.q)}&actor=${encodeURIComponent(query.actor)}&limit=100`
  const audit = useApi<{ items: AuditRow[]; total: number }>(path)
  const rows = audit.data?.items || []
  const forbidden = audit.status === 403

  const apply = () => setQuery({ q: q.trim(), actor: actor.trim() })

  return (
    <div className="space-y-4">
      {forbidden ? <Banner tone="warning">{t("common.forbidden")}</Banner> : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1">
          <label className="label" htmlFor="audit-q">
            {t("set.auditSearch")}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
            <Input
              id="audit-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") apply()
              }}
              className="pl-9"
            />
          </div>
        </div>
        <div className="w-48">
          <label className="label" htmlFor="audit-actor">
            {t("set.auditActor")}
          </label>
          <Input
            id="audit-actor"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") apply()
            }}
          />
        </div>
        <Button onClick={apply}>{t("common.search")}</Button>
        <Button variant="secondary" icon={Download} disabled={rows.length === 0} onClick={() => downloadCsv(rows)}>
          {t("set.auditExport")}
        </Button>
      </div>

      {rows.length === 0 && !audit.loading && !audit.error && !forbidden ? (
        <Card>
          <EmptyState title={t("set.auditEmpty")} />
        </Card>
      ) : (
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          loading={audit.loading}
          error={forbidden ? "" : audit.error}
          onRetry={audit.reload}
          pageSize={12}
          mobileTitle={(r) => r.sentence || r.action}
          columns={[
            {
              key: "sentence",
              header: t("set.audit"),
              render: (r) => (
                <div className="max-w-xl">
                  <p className="text-ink">{r.sentence || `${r.action} ${r.entity_type} ${r.entity_id}`}</p>
                  <p className="font-mono text-[11px] text-subtle">{r.action}</p>
                </div>
              ),
              sortValue: (r) => r.action,
            },
            { key: "actor", header: t("common.owner"), render: (r) => <span className="text-xs">{r.actor || "admin"}</span>, sortValue: (r) => r.actor },
            {
              key: "when",
              header: t("common.date"),
              align: "right",
              render: (r) => (
                <span title={formatDateTime(r.created_at)} className="whitespace-nowrap text-xs text-muted">
                  {formatRelative(r.created_at)}
                </span>
              ),
              sortValue: (r) => r.created_at || "",
            },
          ]}
        />
      )}
    </div>
  )
}
