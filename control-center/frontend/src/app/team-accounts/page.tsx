"use client"

import { useState, type FormEvent } from "react"
import { KeyRound, Plus, ShieldOff, UserCheck, UserX } from "lucide-react"
import { useT } from "@/lib/i18n"
import { useApi, useMutate } from "@/lib/session"
import { formatDateTime, formatRelative } from "@/lib/format"
import { TEAMS } from "@/lib/team-registry"
import { AppShell } from "@/app/components/AppShell"
import { useToast } from "@/app/components/Toast"
import { Badge, Banner, Button, Card, ConfirmDialog, CopyButton, Field, Input, Modal, PageHeader, Select, formatApiDetail } from "@/app/components/ui"
import { DataTable } from "@/app/components/DataTable"

interface StaffRow {
  id: number
  email: string
  team: string
  full_name: string
  title: string
  is_active: boolean
  mfa_enabled: boolean
  must_change_password: boolean
  last_login_at: string | null
  created_at: string | null
}

export default function TeamAccountsPage() {
  const t = useT()
  const toast = useToast()
  const staff = useApi<{ items: StaffRow[] }>("/team/staff")
  const { pending, run } = useMutate()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [form, setForm] = useState({ email: "", team: "support", full_name: "", title: "" })
  const [error, setError] = useState("")
  const [secret, setSecret] = useState<{ email: string; password: string; titleKey: string } | null>(null)
  const [editRow, setEditRow] = useState<StaffRow | null>(null)
  const [editForm, setEditForm] = useState({ team: "support", full_name: "", title: "" })
  const [disableRow, setDisableRow] = useState<StaffRow | null>(null)

  const forbidden = staff.status === 403
  const rows = staff.data?.items || []

  function teamLabel(key: string): string {
    if (key === "owner" || !key) return t("nav.owner")
    const def = TEAMS.find((x) => x.key === key)
    return def ? t(def.nameKey) : key
  }

  async function invite(e: FormEvent) {
    e.preventDefault()
    setError("")
    if (!form.email.trim()) {
      setError(t("common.required"))
      return
    }
    const res = await run("/team/staff", { method: "POST", json: { ...form, email: form.email.trim().toLowerCase() } })
    if (res.ok) {
      toast.success(t("staff.invited"))
      setInviteOpen(false)
      if (res.data?.one_time_password) {
        setSecret({ email: form.email.trim().toLowerCase(), password: res.data.one_time_password, titleKey: "staff.oneTime" })
      }
      setForm({ email: "", team: "support", full_name: "", title: "" })
      staff.reload()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  async function resetPassword(row: StaffRow) {
    const res = await run(`/team/staff/${row.id}/reset-password`, { method: "POST" })
    if (res.ok && res.data?.one_time_password) {
      setSecret({ email: row.email, password: res.data.one_time_password, titleKey: "staff.passwordReset" })
      staff.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
  }

  async function resetMfa(row: StaffRow) {
    const res = await run(`/team/staff/${row.id}/reset-mfa`, { method: "POST" })
    if (res.ok) {
      toast.success(t("staff.mfaReset"))
      staff.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
  }

  async function toggleActive(row: StaffRow, active: boolean) {
    const res = await run(`/team/staff/${row.id}`, { method: "PATCH", json: { is_active: active } })
    if (res.ok) {
      toast.success(t("staff.updated"))
      staff.reload()
    } else {
      toast.error(formatApiDetail(res.detail, t))
    }
    setDisableRow(null)
  }

  function openEdit(row: StaffRow) {
    setEditRow(row)
    setEditForm({ team: row.team, full_name: row.full_name || "", title: row.title || "" })
    setError("")
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editRow) return
    const res = await run(`/team/staff/${editRow.id}`, { method: "PATCH", json: editForm })
    if (res.ok) {
      toast.success(t("staff.updated"))
      setEditRow(null)
      staff.reload()
    } else {
      setError(formatApiDetail(res.detail, t))
    }
  }

  const teamOptions = (
    <>
      <option value="owner">{t("nav.owner")}</option>
      {TEAMS.map((team) => (
        <option key={team.key} value={team.key}>
          {t(team.nameKey)}
        </option>
      ))}
    </>
  )

  return (
    <AppShell>
      <PageHeader
        title={t("staff.title")}
        subtitle={t("staff.subtitle")}
        actions={
          !forbidden ? (
            <Button icon={Plus} onClick={() => { setError(""); setInviteOpen(true) }}>
              {t("staff.invite")}
            </Button>
          ) : null
        }
      />

      {forbidden ? <Banner tone="warning">{t("staff.ownerOnly")}</Banner> : null}

      {!forbidden ? (
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          loading={staff.loading}
          error={staff.error}
          onRetry={staff.reload}
          pageSize={10}
          searchable={(r) => `${r.email} ${r.full_name} ${r.title} ${r.team}`}
          emptyTitle={t("staff.empty")}
          mobileTitle={(r) => r.full_name || r.email}
          columns={[
            {
              key: "email",
              header: t("staff.email"),
              render: (r) => (
                <div>
                  <p className="font-medium text-ink">{r.email}</p>
                  {(r.full_name || r.title) && <p className="text-xs text-subtle">{[r.full_name, r.title].filter(Boolean).join(" · ")}</p>}
                </div>
              ),
              sortValue: (r) => r.email,
            },
            { key: "team", header: t("staff.team"), render: (r) => <Badge tone={r.team === "owner" ? "gold" : "brand"}>{teamLabel(r.team)}</Badge>, sortValue: (r) => r.team },
            {
              key: "status",
              header: t("staff.status"),
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={r.is_active ? "success" : "neutral"} dot>{r.is_active ? t("staff.active") : t("staff.inactive")}</Badge>
                  {r.must_change_password ? <Badge tone="warning">{t("staff.resetPassword")}</Badge> : null}
                </div>
              ),
              sortValue: (r) => (r.is_active ? 1 : 0),
            },
            { key: "mfa", header: t("staff.mfa"), render: (r) => <Badge tone={r.mfa_enabled ? "success" : "danger"}>{r.mfa_enabled ? t("staff.enrolled") : t("staff.notEnrolled")}</Badge> },
            {
              key: "last",
              header: t("staff.lastLogin"),
              render: (r) => <span title={formatDateTime(r.last_login_at)} className="text-xs text-muted">{r.last_login_at ? formatRelative(r.last_login_at) : t("staff.never")}</span>,
              sortValue: (r) => r.last_login_at || "",
            },
            {
              key: "actions",
              header: t("common.actions"),
              align: "right",
              hideOnMobile: true,
              render: (r) => (
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="icon" title={t("common.save")} aria-label={t("common.save")} onClick={() => openEdit(r)} icon={UserCheck} />
                  <Button variant="ghost" size="icon" title={t("staff.resetPassword")} aria-label={t("staff.resetPassword")} onClick={() => resetPassword(r)} icon={KeyRound} />
                  {r.mfa_enabled ? (
                    <Button variant="ghost" size="icon" title={t("staff.resetMfa")} aria-label={t("staff.resetMfa")} onClick={() => resetMfa(r)} icon={ShieldOff} />
                  ) : null}
                  {r.is_active ? (
                    <Button variant="ghost" size="icon" title={t("staff.disable")} aria-label={t("staff.disable")} onClick={() => setDisableRow(r)} icon={UserX} />
                  ) : (
                    <Button variant="ghost" size="icon" title={t("staff.enable")} aria-label={t("staff.enable")} onClick={() => toggleActive(r, true)} icon={UserCheck} />
                  )}
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {/* Invite */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={t("staff.invite")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="invite-form" loading={pending}>
              {t("common.create")}
            </Button>
          </>
        }
      >
        <form id="invite-form" onSubmit={invite} className="space-y-4">
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <Field label={t("staff.email")} htmlFor="inv-email">
            <Input id="inv-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoFocus />
          </Field>
          <Field label={t("staff.team")} htmlFor="inv-team">
            <Select id="inv-team" value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })}>
              {teamOptions}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("staff.name")} htmlFor="inv-name">
              <Input id="inv-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </Field>
            <Field label={t("staff.jobTitle")} htmlFor="inv-title">
              <Input id="inv-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      {/* One-time password */}
      <Modal
        open={!!secret}
        onClose={() => setSecret(null)}
        title={secret ? t(secret.titleKey) : ""}
        size="sm"
        footer={<Button onClick={() => setSecret(null)}>{t("common.close")}</Button>}
      >
        {secret ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">{t("staff.oneTimeWarn")}</p>
            <div className="flex items-center gap-2 rounded-control border border-line bg-panel2 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-sm text-ink">{t("staff.oneTime", { email: secret.email, password: secret.password })}</code>
              <CopyButton value={secret.password} />
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Edit */}
      <Modal
        open={!!editRow}
        onClose={() => setEditRow(null)}
        title={editRow?.email || ""}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditRow(null)} disabled={pending}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="edit-staff-form" loading={pending}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        <form id="edit-staff-form" onSubmit={saveEdit} className="space-y-4">
          {error ? <Banner tone="danger">{error}</Banner> : null}
          <Field label={t("staff.team")} htmlFor="edit-team">
            <Select id="edit-team" value={editForm.team} onChange={(e) => setEditForm({ ...editForm, team: e.target.value })}>
              {teamOptions}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("staff.name")} htmlFor="edit-name">
              <Input id="edit-name" value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} />
            </Field>
            <Field label={t("staff.jobTitle")} htmlFor="edit-title">
              <Input id="edit-title" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!disableRow}
        onClose={() => setDisableRow(null)}
        onConfirm={() => disableRow && toggleActive(disableRow, false)}
        title={t("staff.confirmDisable")}
        body={`${disableRow?.email || ""} — ${t("staff.confirmDisableBody")}`}
        confirmLabel={t("staff.disable")}
        destructive
        pending={pending}
      />
    </AppShell>
  )
}
