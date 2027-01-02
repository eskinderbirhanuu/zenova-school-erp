"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, BadgeCheck, FlaskConical, Save } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDate, formatDateTime, formatRelative } from "@/lib/format"
import { AppShell } from "@/app/components/AppShell"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, DetailRow, EmptyState, ErrorState, Field, PageHeader, Tabs, Textarea, formatApiDetail } from "@/app/components/ui"

export default function SchoolDetailPage() {
  const t = useT()
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const toast = useToast()
  const id = Number(params.id)
  const school = useApi<any>(`/customers/${id}`)
  const licences = useApi<{ items: any[] }>(`/licenses?customer_id=${id}&limit=50`)
  const beats = useApi<any[]>(`/monitoring/heartbeats/${id}?limit=20`)
  const audit = useApi<{ items: any[] }>(`/admin/audit-log?q=${encodeURIComponent(school.data?.name || "")}&limit=30`)
  const { pending, run } = useMutate()
  const [tab, setTab] = useState("overview")
  const [notes, setNotes] = useState("")

  useEffect(() => {
    if (school.data) setNotes(school.data.notes || "")
  }, [school.data])

  if (school.error && !school.loading) {
    return (
      <AppShell>
        <ErrorState message={school.status === 404 ? t("schools.emptyTitle") : formatApiDetail(school.error, t)} onRetry={school.reload} />
      </AppShell>
    )
  }

  const s = school.data
  const licenceRows = licences.data?.items || []
  const heartbeatRows = Array.isArray(beats.data) ? beats.data : (beats.data as any)?.items || []

  async function saveNotes() {
    const res = await run(`/customers/${id}`, { method: "PUT", json: { notes } })
    if (res.ok) {
      toast.success(t("common.saved"))
      school.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
  }

  async function toggleTest() {
    if (!s) return
    const res = await run(`/admin/schools/${id}/test`, { method: "PATCH", json: { is_test: !s.is_test } })
    if (res.ok) {
      toast.success(t("common.saved"))
      school.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
  }

  return (
    <AppShell>
      <Link href="/schools" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {t("schools.title")}
      </Link>
      {s ? (
        <>
          <PageHeader
            title={s.name}
            subtitle={[s.city, s.domain].filter(Boolean).join(" · ")}
            badge={
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={s.license_status === "active" ? "success" : s.license_status === "suspended" ? "warning" : "danger"} dot>
                  {t(`lic.status.${s.license_status || "unknown"}`)}
                </Badge>
                {s.is_test ? <Badge tone="gold">{t("schools.test")}</Badge> : null}
                <Badge tone={s.is_active ? "brand" : "neutral"}>{s.is_active ? t("staff.active") : t("staff.inactive")}</Badge>
              </div>
            }
            actions={
              <Button variant="secondary" icon={FlaskConical} loading={pending} onClick={toggleTest}>
                {s.is_test ? t("schools.unmarkTest") : t("schools.markAsTest")}
              </Button>
            }
          />

          <Tabs
            className="mb-5"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "overview", label: t("schools.tabOverview") },
              { id: "licence", label: t("schools.tabLicence"), count: licenceRows.length },
              { id: "heartbeat", label: t("schools.tabDevices"), count: heartbeatRows.length },
              { id: "activity", label: t("schools.tabActivity") },
              { id: "notes", label: t("schools.tabNotes") },
            ]}
          />

          {tab === "overview" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title={t("schools.wizardSchool")} />
                <dl className="px-5 py-2">
                  <DetailRow label={t("schools.code")}><span className="font-mono">{s.school_code}</span></DetailRow>
                  <DetailRow label={t("schools.domain")}>{s.domain}</DetailRow>
                  <DetailRow label={t("schools.email")}>{s.email || "—"}</DetailRow>
                  <DetailRow label={t("schools.phone")}>{s.phone || "—"}</DetailRow>
                  <DetailRow label={t("schools.city")}>{s.city || "—"}</DetailRow>
                  <DetailRow label={t("schools.type")}>{s.school_type || "—"}</DetailRow>
                  <DetailRow label={t("schools.created")}>{formatDate(s.created_at)}</DetailRow>
                </dl>
              </Card>
              <Card>
                <CardHeader title={t("schools.presence")} />
                <dl className="px-5 py-2">
                  <DetailRow label={t("schools.lastSeen")}>{s.last_seen_at ? `${formatDateTime(s.last_seen_at)} · ${formatRelative(s.last_seen_at)}` : t("mon.never")}</DetailRow>
                  <DetailRow label={t("schools.version")}><span className="tabular">{s.version || "—"}</span></DetailRow>
                  <DetailRow label={t("schools.licenceStatus")}>
                    <Badge tone={s.license_status === "active" ? "success" : "warning"}>{t(`lic.status.${s.license_status || "unknown"}`)}</Badge>
                  </DetailRow>
                  <DetailRow label={t("schools.contact")}>{s.email || "—"}</DetailRow>
                </dl>
              </Card>
            </div>
          ) : null}

          {tab === "licence" ? (
            <Card>
              <CardHeader
                title={t("schools.tabLicence")}
                action={
                  <Link href="/licenses" className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
                    {t("lic.title")}
                  </Link>
                }
              />
              {licences.loading ? (
                <div className="p-5"><div className="skeleton h-16 w-full" /></div>
              ) : licenceRows.length === 0 ? (
                <EmptyState title={t("lic.emptyTitle")} body={t("lic.emptyBody")} />
              ) : (
                <ul className="divide-y divide-line">
                  {licenceRows.map((l: any) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      <BadgeCheck className="h-4 w-4 text-subtle" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <Link href={`/licenses/${l.id}`} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
                          {l.plan} · {l.license_type}
                        </Link>
                        <p className="font-mono text-xs text-subtle">{l.license_key}</p>
                      </div>
                      <span className="text-xs text-muted">{t("lic.expires")}: {formatDate(l.expires_at)}</span>
                      <Badge tone={l.effective_status === "active" ? "success" : l.effective_status === "suspended" ? "warning" : "danger"} dot>
                        {t(`lic.status.${l.effective_status || l.status}`)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : null}

          {tab === "heartbeat" ? (
            <Card>
              <CardHeader title={t("schools.heartbeats")} />
              {heartbeatRows.length === 0 ? (
                <EmptyState title={t("schools.noHeartbeats")} />
              ) : (
                <div className="table-wrap m-4">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="th">{t("common.date")}</th>
                        <th className="th">{t("common.version")}</th>
                        <th className="th">{t("dev.database")}</th>
                        <th className="th text-right">Disk %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {heartbeatRows.slice(0, 20).map((h: any, i: number) => (
                        <tr key={h.id ?? i}>
                          <td className="td text-xs">{formatDateTime(h.recorded_at || h.created_at)}</td>
                          <td className="td tabular">{h.version || "—"}</td>
                          <td className="td">{h.db_status || "—"}</td>
                          <td className="td tabular text-right">{h.disk_percent ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : null}

          {tab === "activity" ? (
            <Card>
              <CardHeader title={t("schools.tabActivity")} />
              {(audit.data?.items || []).length === 0 ? (
                <EmptyState title={t("dash.noActivity")} />
              ) : (
                <ul className="divide-y divide-line">
                  {(audit.data?.items || []).map((a: any) => (
                    <li key={a.id} className="px-5 py-3">
                      <p className="text-sm text-ink">{a.sentence || a.action}</p>
                      <p className="mt-0.5 text-xs text-subtle">{a.actor || "admin"} · {formatRelative(a.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : null}

          {tab === "notes" ? (
            <Card className="max-w-2xl">
              <CardHeader title={t("schools.tabNotes")} />
              <div className="space-y-3 p-5">
                <Field label={t("common.notes")} htmlFor="school-notes">
                  <Textarea id="school-notes" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
                <Button icon={Save} loading={pending} onClick={saveNotes}>
                  {t("common.save")}
                </Button>
              </div>
            </Card>
          ) : null}
        </>
      ) : (
        <div className="space-y-3">
          <div className="skeleton h-8 w-64" />
          <div className="skeleton h-40 w-full" />
        </div>
      )}
    </AppShell>
  )
}
