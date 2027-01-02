"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Eye, KeyRound, RefreshCw } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDate, formatDateTime, formatRelative } from "@/lib/format"
import { maskLicenseKey } from "@/lib/mask"
import { AppShell } from "@/app/components/AppShell"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, CardHeader, CopyButton, DetailRow, EmptyState, ErrorState, Field, Input, Modal, PageHeader, formatApiDetail, type Tone } from "@/app/components/ui"

const TONES: Record<string, Tone> = { active: "success", pending: "info", suspended: "warning", expired: "danger", revoked: "neutral" }

export default function LicenseDetailPage() {
  const t = useT()
  const params = useParams<{ id: string }>()
  const toast = useToast()
  const id = Number(params.id)
  const lic = useApi<any>(`/licenses/${id}`)
  const audit = useApi<{ events: any[] }>("/licenses/audit?limit=200")
  const { pending, run } = useMutate()
  const [revealOpen, setRevealOpen] = useState(false)
  const [password, setPassword] = useState("")
  const [revealedKey, setRevealedKey] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [renewOpen, setRenewOpen] = useState(false)
  const [newExpiry, setNewExpiry] = useState("")
  const [confirmAction, setConfirmAction] = useState<"suspend" | "revoke" | "activate" | "reissue" | null>(null)
  const [newKey, setNewKey] = useState<string | null>(null)

  if (lic.error && !lic.loading) {
    return (
      <AppShell>
        <ErrorState message={lic.status === 404 ? t("lic.emptyTitle") : formatApiDetail(lic.error, t)} onRetry={lic.reload} />
      </AppShell>
    )
  }

  const l = lic.data
  const status = l ? l.effective_status || l.status : ""
  const history = (audit.data?.events || []).filter((e: any) => (e.entity_type === "license" || e.entity_type === "licence") && String(e.entity_id) === String(id))

  function openReveal() {
    setPassword("")
    setError("")
    setRevealedKey(null)
    setRevealOpen(true)
  }

  async function doReveal(e: FormEvent) {
    e.preventDefault()
    setError("")
    const res = await run(`/licenses/${id}/reveal`, { method: "POST", json: { password } })
    if (res.ok && res.data?.license_key) {
      setRevealedKey(res.data.license_key)
      setPassword("")
      toast.success(t("lic.revealed"))
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  async function doRenew(e: FormEvent) {
    e.preventDefault()
    if (!newExpiry) return
    const res = await run(`/licenses/${id}/renew`, { method: "POST", json: { expires_at: `${newExpiry}T00:00:00` } })
    if (res.ok) {
      toast.success(t("lic.done"))
      setRenewOpen(false)
      lic.reload()
      audit.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
  }

  async function doAction() {
    if (!confirmAction) return
    if (confirmAction === "reissue") {
      const res = await run(`/licenses/${id}/reissue`, { method: "POST" })
      if (res.ok && res.data?.license_key) {
        setNewKey(res.data.license_key)
        lic.reload()
        audit.reload()
      } else {
        toast.error(formatApiDetail(res.detail, t))
      }
      setConfirmAction(null)
      return
    }
    const res = await run(`/licenses/${id}/${confirmAction}`, { method: "POST" })
    if (res.ok) {
      toast.success(t("lic.done"))
      lic.reload()
      audit.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
    setConfirmAction(null)
  }

  return (
    <AppShell>
      <Link href="/licenses" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {t("lic.title")}
      </Link>

      {l ? (
        <>
          <PageHeader
            title={t("lic.detail")}
            subtitle={l.plan ? `${l.plan} · ${l.license_type} — #${l.customer_id}` : undefined}
            badge={
              <Badge tone={TONES[status] || "neutral"} dot>
                {t(`lic.status.${status}`)}
              </Badge>
            }
            actions={
              <>
                <Button variant="secondary" icon={Eye} onClick={openReveal}>
                  {t("lic.reveal")}
                </Button>
                <Button variant="secondary" icon={RefreshCw} onClick={() => { setNewExpiry(String(l.expires_at || "").slice(0, 10)); setRenewOpen(true) }}>
                  {t("lic.renew")}
                </Button>
                {status === "active" ? (
                  <Button variant="secondary" onClick={() => setConfirmAction("suspend")}>
                    {t("lic.suspend")}
                  </Button>
                ) : status === "suspended" || status === "expired" ? (
                  <Button onClick={() => setConfirmAction("activate")}>{t("staff.enable")}</Button>
                ) : null}
                <Button variant="secondary" icon={KeyRound} onClick={() => setConfirmAction("reissue")}>
                  {t("lic.reissue")}
                </Button>
                <Button variant="danger" onClick={() => setConfirmAction("revoke")}>
                  {t("lic.revoke")}
                </Button>
              </>
            }
          />

          {newKey ? (
            <Banner tone="success" className="mb-4">
              <p className="mb-1 font-medium">{t("lic.reissue")}</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-xs">{newKey}</code>
                <CopyButton value={newKey} />
              </div>
            </Banner>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title={t("lic.detail")} subtitle={t("lic.auditNote")} />
              <dl className="px-5 py-2">
                <DetailRow label={t("lic.key")}>
                  <span className="font-mono text-xs">{l.license_key ? maskLicenseKey(l.license_key) : "—"}</span>
                </DetailRow>
                <DetailRow label={t("lic.school")}>
                  <Link href={`/schools/${l.customer_id}`} className="text-brand-700 hover:underline dark:text-brand-300">
                    #{l.customer_id}
                  </Link>
                </DetailRow>
                <DetailRow label={t("lic.plan")}>{l.plan}</DetailRow>
                <DetailRow label={t("lic.type")}>{l.license_type}</DetailRow>
                <DetailRow label={t("lic.seats")}><span className="tabular">{l.seats}</span></DetailRow>
                <DetailRow label={t("lic.issued")}>{formatDate(l.issued_at)}</DetailRow>
                <DetailRow label={t("lic.expires")}>{formatDate(l.expires_at)}</DetailRow>
                <DetailRow label={t("schools.lastSeen")}>{l.last_validated ? formatDateTime(l.last_validated) : "—"}</DetailRow>
                <DetailRow label={t("common.status")}>
                  <Badge tone={l.is_active ? "success" : "neutral"}>{l.is_active ? t("staff.active") : t("staff.inactive")}</Badge>
                </DetailRow>
                {l.notes ? <DetailRow label={t("common.notes")}>{l.notes}</DetailRow> : null}
              </dl>
            </Card>

            <Card>
              <CardHeader title={t("lic.history")} />
              {history.length === 0 ? (
                <EmptyState title={t("lic.historyEmpty")} />
              ) : (
                <ul className="divide-y divide-line">
                  {history.map((e: any) => (
                    <li key={e.id} className="px-5 py-3">
                      <p className="font-mono text-xs text-brand-700 dark:text-brand-300">{e.action}</p>
                      {e.detail ? <p className="mt-0.5 break-words text-xs text-muted">{e.detail}</p> : null}
                      <p className="mt-0.5 text-[11px] text-subtle">
                        {e.actor || "admin"} · {e.created_at ? formatRelative(e.created_at) : "—"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <div className="skeleton h-8 w-64" />
          <div className="skeleton h-40 w-full" />
        </div>
      )}

      {/* Reveal: password-confirmed and audited */}
      <Modal
        open={revealOpen}
        onClose={() => setRevealOpen(false)}
        title={revealedKey ? t("lic.key") : t("lic.revealTitle")}
        description={revealedKey ? t("lic.revealed") : t("lic.revealBody")}
        size="sm"
        footer={
          revealedKey ? (
            <Button onClick={() => setRevealOpen(false)}>{t("common.close")}</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setRevealOpen(false)} disabled={pending}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" form="reveal-form" icon={Eye} loading={pending}>
                {t("lic.reveal")}
              </Button>
            </>
          )
        }
      >
        {revealedKey ? (
          <div className="flex items-center gap-2 rounded-control border border-line bg-panel2 p-3">
            <code className="min-w-0 flex-1 break-all font-mono text-sm text-ink">{revealedKey}</code>
            <CopyButton value={revealedKey} />
          </div>
        ) : (
          <form id="reveal-form" onSubmit={doReveal} className="space-y-3">
            {error ? <Banner tone="danger">{error}</Banner> : null}
            <Field label={t("login.password")} htmlFor="reveal-password">
              <Input id="reveal-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required />
            </Field>
          </form>
        )}
      </Modal>

      {/* Renew */}
      <Modal
        open={renewOpen}
        onClose={() => setRenewOpen(false)}
        title={t("lic.renewTitle")}
        description={t("lic.renewBody")}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRenewOpen(false)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="renew-form" loading={pending}>
              {t("lic.confirmRenew")}
            </Button>
          </>
        }
      >
        <form id="renew-form" onSubmit={doRenew}>
          <Field label={t("lic.expires")} htmlFor="renew-date">
            <Input id="renew-date" type="date" value={newExpiry} onChange={(e) => setNewExpiry(e.target.value)} required />
          </Field>
        </form>
      </Modal>

      {/* Danger confirms */}
      <Modal
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        title={confirmAction === "revoke" ? t("lic.revokeTitle") : confirmAction === "suspend" ? t("lic.suspendTitle") : confirmAction === "reissue" ? t("lic.reissue") : t("lic.renewTitle")}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmAction(null)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button variant={confirmAction === "activate" ? "primary" : "danger"} loading={pending} onClick={doAction}>
              {confirmAction === "revoke" ? t("lic.confirmRevoke") : confirmAction === "suspend" ? t("lic.confirmSuspend") : confirmAction === "reissue" ? t("lic.reissue") : t("staff.enable")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">{confirmAction === "revoke" ? t("lic.revokeBody") : confirmAction === "reissue" ? t("lic.revealBody") : t("lic.suspendBody")}</p>
      </Modal>
    </AppShell>
  )
}
