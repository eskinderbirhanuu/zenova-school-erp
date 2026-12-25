"use client"

import { maskLicenseKey } from "../../../lib/mask";
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Key, ShieldCheck } from "lucide-react"
import { AppShell } from "../../components/AppShell"
import { LoginScreen } from "../../components/LoginScreen"
import { ConfirmModal, useConfirm } from "../../components/ConfirmModal"
import { useAuth } from "../../hooks/useAuth"
import { useDialogA11y } from "../../hooks/useDialogA11y"
import { useToast } from "../../components/Toast"

interface License {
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
  issued_at: string
  activated_at: string
  last_validated: string
  revoked_at: string
  notes: string
}

interface AuditEvent {
  id: number
  actor: string
  action: string
  entity_type: string
  entity_id: number
  detail: string
  created_at: string
}

function LicenseDetailContent() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const confirm = useConfirm()
  const [license, setLicense] = useState<License | null>(null)
  const [customerName, setCustomerName] = useState("")
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [showRenew, setShowRenew] = useState(false)
  const [renewDate, setRenewDate] = useState("")

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    const [l, a] = await Promise.all([
      apiFetch(`/licenses/${id}`),
      apiFetch("/licenses/audit?limit=200"),
    ])
    if (l && !l.__error) {
      setLicense(l)
      const c = await apiFetch(`/customers/${l.customer_id}`)
      if (c && !c.__error) setCustomerName(c.name)
    } else {
      showToast({ type: "error", title: "License not found", message: "It may have been deleted." })
    }
    if (a && !a.__error) {
      setAudit((a.events || []).filter((e: AuditEvent) => e.entity_type === "license" && String(e.entity_id) === String(id)))
    }
    setLoading(false)
  }, [apiFetch, id, showToast])

  useEffect(() => { load() }, [load])

  const parseError = (raw: unknown, fallback: string) => {
    try { return JSON.parse(String(raw)).detail || fallback } catch { return fallback }
  }

  const post = async (path: string, successTitle: string, successMessage: string) => {
    if (!id) return
    const res = await apiFetch(`/licenses/${id}/${path}`, { method: "POST" })
    if (res && res.__error) {
      showToast({ type: "error", title: "Operation failed", message: parseError(res.detail, "The license server may be unreachable.") })
      return
    }
    showToast({ type: "success", title: successTitle, message: successMessage })
    load()
  }

  const renew = async () => {
    if (!id || !renewDate) { setShowRenew(false); return }
    setShowRenew(false)
    const res = await apiFetch(`/licenses/${id}/renew`, {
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

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-48" />
      </div>
    )
  }

  if (!license) {
    return (
      <div className="card">
        <div className="empty-state">
          <Key className="empty-state-icon" />
          <p className="empty-state-title">License not found</p>
          <p className="empty-state-desc">This license may have been deleted or the link is incorrect.</p>
          <Link href="/licenses" className="btn btn-secondary">Back to Licenses</Link>
        </div>
      </div>
    )
  }

  const eff = license.effective_status || license.status
  const statusOk = ["active", "expired", "suspended", "revoked", "pending"].includes(eff)

  return (
    <div className="space-y-6">
      <div>
        <Link href="/licenses" className="mb-3 inline-flex items-center gap-2 text-body-sm text-slate-500 hover:text-brand-600 dark:text-slate-400">
          <ArrowLeft className="h-4 w-4" /> Back to Licenses
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="break-all text-h3 font-mono">{maskLicenseKey(license.license_key)}</h1>
            <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">
              <span className="capitalize">{license.license_type}</span> · <span className="capitalize">{license.plan}</span> · {license.seats} seats
            </p>
          </div>
          <span className={`status-badge ${statusOk ? `status-${eff}` : "status-inactive"}`}>{eff}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="card-header"><h2 className="text-h4">License Details</h2></div>
          <div className="card-body">
            <dl className="space-y-3 text-body-sm">
              <Row label="School">
                <Link href={`/customers/${license.customer_id}`} className="text-brand-600 hover:text-brand-700 dark:text-brand-400">
                  {customerName || `School #${license.customer_id}`}
                </Link>
              </Row>
              <Row label="Issued">{license.issued_at ? new Date(license.issued_at).toLocaleString() : "—"}</Row>
              <Row label="Activated">{license.activated_at ? new Date(license.activated_at).toLocaleString() : "—"}</Row>
              <Row label="Expires">{license.expires_at ? new Date(license.expires_at).toLocaleString() : "—"}</Row>
              {license.last_validated && <Row label="Last validated">{new Date(license.last_validated).toLocaleString()}</Row>}
              {license.revoked_at && <Row label="Revoked">{new Date(license.revoked_at).toLocaleString()}</Row>}
              {license.notes && <Row label="Notes">{license.notes}</Row>}
            </dl>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="text-h4">Lifecycle Actions</h2></div>
          <div className="card-body space-y-2">
            {(eff === "pending" || eff === "suspended") && (
              <button className="btn btn-primary w-full" onClick={() => post("activate", "License activated", "Validation is enabled again.")}>
                Activate
              </button>
            )}
            {eff === "expired" && (
              <p className="text-body-sm text-slate-600 dark:text-slate-400">
                This licence is past its expiry date, so the school cannot validate it. Renew to set a new expiry date.
              </p>
            )}
            {eff === "active" && (
              <button
                className="btn btn-secondary w-full"
                onClick={() => confirm.open("Suspend license?", "Suspension stops validation for this school immediately (propagated to the license server). You can re-activate later.",
                  () => post("suspend", "License suspended", "The license server was notified."),
                  { variant: "warning", confirmText: "Suspend" })}
              >Suspend License</button>
            )}
            <button className="btn btn-secondary w-full" onClick={() => { setRenewDate(""); setShowRenew(true) }}>
              Renew / Extend Expiry
            </button>
            {license.status !== "revoked" && (
              <button
                className="btn btn-danger w-full"
                onClick={() => confirm.open("Revoke license?", "Revocation is permanent and cannot be undone. The school will lose access immediately and the license server will reject the key.",
                  () => post("revoke", "License revoked", "The license server was notified."),
                  { variant: "danger", confirmText: "Revoke permanently" })}
              >Revoke License</button>
            )}
            <p className="pt-2 text-caption text-slate-500 dark:text-slate-400">
              All state changes are recorded in the Control Center audit log and propagated to the license server, which is the validation authority.
            </p>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="card-header">
          <h2 className="text-h4 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-600" /> License Audit History</h2>
        </div>
        {audit.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">No audit events</p>
            <p className="empty-state-desc">State changes for this license appear here, newest first.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700/50">
            {audit.map(e => (
              <li key={e.id} className="flex items-start justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-body-sm">
                    <span className="font-medium text-slate-900 dark:text-white">{e.action}</span>
                    {e.detail && <span className="ml-2 text-slate-500 dark:text-slate-400">{e.detail}</span>}
                  </p>
                  <p className="text-caption text-slate-400">{e.actor} · {new Date(e.created_at).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmModal
        isOpen={confirm.isOpen} onClose={confirm.close} onConfirm={confirm.onConfirm}
        title={confirm.title} message={confirm.message}
        confirmText={confirm.confirmText} cancelText={confirm.cancelText} variant={confirm.variant}
      />

      {showRenew && (
        <RenewLicenseModal
          currentExpiry={license.expires_at}
          renewDate={renewDate}
          onDateChange={setRenewDate}
          onClose={() => setShowRenew(false)}
          onRenew={renew}
        />
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-right break-words text-slate-900 dark:text-white">{children}</dd>
    </div>
  )
}

function RenewLicenseModal({ currentExpiry, renewDate, onDateChange, onClose, onRenew }: {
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
          Current expiry: {currentExpiry ? new Date(currentExpiry).toLocaleDateString() : "—"}.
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

export default function LicenseDetailPage() {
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
    <AppShell title="License Details" subtitle="Status, lifecycle actions, and audit history">
      <LicenseDetailContent />
    </AppShell>
  )
}
