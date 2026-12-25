"use client"

import { maskLicenseKey } from "../../lib/mask";
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Key, Plus } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { DataTable, Column } from "../components/DataTable"
import { ConfirmModal, useConfirm } from "../components/ConfirmModal"
import { useAuth } from "../hooks/useAuth"
import { useDialogA11y } from "../hooks/useDialogA11y"
import { useToast } from "../components/Toast"

export interface LicenseRow {
  id: number
  customer_id: number
  license_key: string
  license_type: string
  plan: string
  seats: number
  status: string
  // Server-derived: a stored "active" row past its expiry reads "expired".
  effective_status: string
  expires_at: string
  notes: string
}

const EMPTY_LICENSE_CREATE = { customer_id: 0, license_type: "main", plan: "standard", seats: 500, expires_at: "", notes: "" }

function LicensesContent() {
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const confirm = useConfirm()
  const [licenses, setLicenses] = useState<LicenseRow[]>([])
  const [customers, setCustomers] = useState<{ id: number; name: string; school_code: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_LICENSE_CREATE })
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const [renewTarget, setRenewTarget] = useState<LicenseRow | null>(null)
  const [renewDate, setRenewDate] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    const [l, c] = await Promise.all([
      apiFetch("/licenses?limit=200"),
      apiFetch("/customers?limit=200"),
    ])
    if (l && !l.__error) setLicenses(Array.isArray(l) ? l : l.items || [])
    else showToast({ type: "error", title: "Could not load licenses", message: "Check the Control Center server." })
    if (c && !c.__error) setCustomers(c.items || [])
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  const parseError = (raw: unknown, fallback: string) => {
    try { return JSON.parse(String(raw)).detail || fallback } catch { return fallback }
  }

  const create = async () => {
    setFormError("")
    if (!form.customer_id) { setFormError("Select a school."); return }
    if (!form.expires_at) { setFormError("Expiry date is required."); return }
    setSaving(true)
    const res = await apiFetch("/licenses", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, "Failed to create license.")); return }
    showToast({ type: "success", title: "License created", message: "License is pending — activate it when ready." })
    setShowForm(false)
    setForm({ ...EMPTY_LICENSE_CREATE })
    load()
  }

  const generateKey = async () => {
    setFormError("")
    if (!form.customer_id) { setFormError("Select a school."); return }
    if (!form.expires_at) { setFormError("Expiry date is required."); return }
    setSaving(true)
    const res = await apiFetch("/licenses/generate-key", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
    })
    setSaving(false)
    if (res && res.__error) { setFormError(parseError(res.detail, "License server could not generate a license.")); return }
    showToast({ type: "success", title: "License issued via license server", message: "Active and ready to install." })
    setShowForm(false)
    setForm({ ...EMPTY_LICENSE_CREATE })
    load()
  }

  const post = async (id: number, path: string, successTitle: string, successMessage: string) => {
    const res = await apiFetch(`/licenses/${id}/${path}`, { method: "POST" })
    if (res && res.__error) {
      showToast({ type: "error", title: "Operation failed", message: parseError(res.detail, "The license server may be unreachable.") })
      return
    }
    showToast({ type: "success", title: successTitle, message: successMessage })
    load()
  }

  const renew = async () => {
    if (!renewTarget || !renewDate) return
    const target = renewTarget
    setRenewTarget(null)
    const res = await apiFetch(`/licenses/${target.id}/renew`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expires_at: new Date(`${renewDate}T23:59:59`).toISOString() }),
    })
    if (res && res.__error) {
      showToast({ type: "error", title: "Renewal failed", message: parseError(res.detail, "Check the expiry date and server connection.") })
      return
    }
    showToast({ type: "success", title: "License renewed", message: `New expiry: ${renewDate}` })
    load()
  }

  const getCustomerName = (id: number) => customers.find(c => c.id === id)?.name || `School #${id}`

  const statusBadge = (status: string) => {
    const allowed = ["active", "expired", "suspended", "revoked", "pending"]
    const cls = allowed.includes(status) ? `status-${status}` : "status-inactive"
    return <span className={`status-badge ${cls}`}>{status}</span>
  }

  const columns: Column<LicenseRow>[] = [
    {
      key: "license_key", header: "License Key", sortable: true,
      render: (row) => (
        <Link href={`/licenses/${row.id}`} className="font-mono text-xs text-brand-600 hover:text-brand-700 dark:text-brand-400">
          {maskLicenseKey(row.license_key)}
        </Link>
      ),
    },
    { key: "customer_id", header: "School", sortable: true, render: (row) => getCustomerName(row.customer_id) },
    { key: "license_type", header: "Type", sortable: true, render: (row) => <span className="capitalize">{row.license_type}</span> },
    { key: "plan", header: "Plan", sortable: true, render: (row) => <span className="capitalize">{row.plan}</span> },
    { key: "seats", header: "Seats", align: "center" },
    { key: "status", header: "Status", sortable: true, render: (row) => statusBadge(row.effective_status || row.status) },
    {
      key: "expires_at", header: "Expires", sortable: true,
      render: (row) => row.expires_at ? new Date(row.expires_at).toLocaleDateString() : "—",
    },
    {
      key: "actions", header: "", sortable: false, align: "right",
      render: (row) => {
        // Lifecycle actions follow the effective status: an expired licence
        // cannot be activated back to life, only renewed.
        const eff = row.effective_status || row.status
        return (
        <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
          {eff === "active" && (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => setRenewTarget(row)}>Renew</button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => confirm.open("Suspend license?", `Suspension stops validation for ${getCustomerName(row.customer_id)} immediately (propagated to the license server). You can re-activate later.`,
                  () => post(row.id, "suspend", "License suspended", "The license server was notified."),
                  { variant: "warning", confirmText: "Suspend" })}
              >Suspend</button>
              <button
                className="btn btn-ghost btn-sm text-error-600 hover:text-error-700"
                onClick={() => confirm.open("Revoke license?", `Revocation is permanent and cannot be undone. ${getCustomerName(row.customer_id)} will lose access immediately.`,
                  () => post(row.id, "revoke", "License revoked", "The license server was notified."),
                  { variant: "danger", confirmText: "Revoke" })}
              >Revoke</button>
            </>
          )}
          {(eff === "pending" || eff === "suspended") && (
            <button className="btn btn-ghost btn-sm" onClick={() => post(row.id, "activate", "License activated", "Validation is enabled again.")}>
              Activate
            </button>
          )}
          {eff !== "active" && (
            <button className="btn btn-ghost btn-sm" onClick={() => { setRenewTarget(row); setRenewDate("") }}>Renew</button>
          )}
        </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-h3">Licenses</h1>
          <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">{licenses.length} licenses</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); setFormError("") }}>
          <Plus className="h-4 w-4" /> Generate License
        </button>
      </div>

      {showForm && (
        <div className="card">
          <div className="card-header"><h3 className="text-h4">Generate New License</h3></div>
          <div className="card-body space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="form-label" htmlFor="lic-school">School <span className="text-error-500" aria-hidden="true">*</span></label>
                <select id="lic-school" className="form-input" value={form.customer_id} onChange={e => setForm({ ...form, customer_id: +e.target.value })}>
                  <option value={0}>Select school…</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.school_code || `#${c.id}`})</option>)}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lic-type">License type</label>
                <select id="lic-type" className="form-input" value={form.license_type} onChange={e => setForm({ ...form, license_type: e.target.value })}>
                  <option value="main">Main</option><option value="branch">Branch</option><option value="trial">Trial</option>
                  <option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="lifetime">Lifetime</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lic-plan">Plan</label>
                <select id="lic-plan" className="form-input" value={form.plan} onChange={e => setForm({ ...form, plan: e.target.value })}>
                  <option value="standard">Standard</option><option value="premium">Premium</option><option value="enterprise">Enterprise</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="lic-seats">Seats</label>
                <input id="lic-seats" className="form-input" type="number" min={1} value={form.seats} onChange={e => setForm({ ...form, seats: +e.target.value })} />
              </div>
              <div>
                <label className="form-label" htmlFor="lic-expires">Expires <span className="text-error-500" aria-hidden="true">*</span></label>
                <input id="lic-expires" className="form-input" type="date" value={form.expires_at} onChange={e => setForm({ ...form, expires_at: e.target.value })} required />
              </div>
              <div>
                <label className="form-label" htmlFor="lic-notes">Notes</label>
                <input id="lic-notes" className="form-input" placeholder="Optional notes" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-secondary" onClick={create} disabled={saving}>
                {saving ? "Working…" : "Create License (Pending)"}
              </button>
              <button className="btn btn-primary" onClick={generateKey} disabled={saving}>
                {saving ? "Working…" : "Issue via License Server (Active)"}
              </button>
              <button className="btn btn-ghost" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <DataTable
        data={licenses}
        columns={columns}
        loading={loading}
        filterable
        pageSize={10}
        emptyMessage="No licenses issued yet. Generate one from the button above."
        emptyIcon={<Key className="empty-state-icon" />}
      />

      <ConfirmModal
        isOpen={confirm.isOpen} onClose={confirm.close} onConfirm={confirm.onConfirm}
        title={confirm.title} message={confirm.message}
        confirmText={confirm.confirmText} cancelText={confirm.cancelText} variant={confirm.variant}
      />

      {renewTarget && (
        <RenewLicenseModal
          customerName={getCustomerName(renewTarget.customer_id)}
          currentExpiry={renewTarget.expires_at}
          renewDate={renewDate}
          onDateChange={setRenewDate}
          onClose={() => setRenewTarget(null)}
          onRenew={renew}
        />
      )}
    </div>
  )
}

function RenewLicenseModal({ customerName, currentExpiry, renewDate, onDateChange, onClose, onRenew }: {
  customerName: string
  currentExpiry: string | null
  renewDate: string
  onDateChange: (v: string) => void
  onClose: () => void
  onRenew: () => void
}) {
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose)
  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="renew-modal-title" aria-describedby="renew-modal-desc" tabIndex={-1} className="relative w-full max-w-md card p-6 animate-scale-in">
        <h3 id="renew-modal-title" className="text-h4">Renew license</h3>
        <p id="renew-modal-desc" className="mt-1.5 text-body-sm text-slate-600 dark:text-slate-400">
          Extend the expiry for <strong>{customerName}</strong>. Current expiry:{" "}
          {currentExpiry ? new Date(currentExpiry).toLocaleDateString() : "—"}.
          Expired licenses are re-activated on renewal.
        </p>
        <label className="form-label mt-4" htmlFor="renew-date">New expiry date <span className="text-error-500" aria-hidden="true">*</span></label>
        <input id="renew-date" className="form-input" type="date" value={renewDate} onChange={e => onDateChange(e.target.value)} />
        <div className="mt-5 flex justify-end gap-3">
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={onRenew} disabled={!renewDate}>Renew License</button>
        </div>
      </div>
    </div>
  )
}

export default function LicensesPage() {
  const { token, ready } = useAuth()
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin h-8 w-8 border-2 border-brand-600 border-t-transparent rounded-full" aria-label="Loading" />
      </div>
    )
  }
  if (!token) return <LoginScreen />
  return (
    <AppShell title="Licenses" subtitle="License inventory, issuance, and lifecycle management">
      <LicensesContent />
    </AppShell>
  )
}
