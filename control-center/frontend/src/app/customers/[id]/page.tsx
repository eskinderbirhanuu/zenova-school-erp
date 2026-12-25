"use client"

import { maskLicenseKey } from "../../../lib/mask";
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Building2, Key, Wifi } from "lucide-react"
import { AppShell } from "../../components/AppShell"
import { LoginScreen } from "../../components/LoginScreen"
import { LicenseBadge } from "../../components/FleetStatus"
import { useAuth } from "../../hooks/useAuth"
import { useToast } from "../../components/Toast"

interface Customer {
  id: number
  name: string
  domain: string
  email: string
  phone: string
  school_code: string
  school_type: string
  country: string
  city: string
  address: string
  notes: string
  version: string
  is_active: boolean
  created_at: string
}

interface License {
  id: number
  license_key: string
  license_type: string
  plan: string
  seats: number
  status: string
  // Derived by the Control Center: a stored "active" row past its expiry is
  // expired. Use it for display so this card agrees with the schools table.
  effective_status: string
  expires_at: string
  issued_at: string
  activated_at: string
}

interface Heartbeat {
  id: number
  customer_id: number
  version: string
  recorded_at: string
}

function SchoolDetailContent() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [licenses, setLicenses] = useState<License[]>([])
  const [heartbeats, setHeartbeats] = useState<Heartbeat[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    const [c, l, hb] = await Promise.all([
      apiFetch(`/customers/${id}`),
      apiFetch(`/licenses?customer_id=${id}&limit=50`),
      apiFetch(`/monitoring/heartbeats/${id}?limit=25`),
    ])
    if (c && !c.__error) setCustomer(c)
    else showToast({ type: "error", title: "School not found", message: "It may have been deleted." })
    if (l && !l.__error) setLicenses(Array.isArray(l) ? l : l.items || [])
    if (hb && !hb.__error) setHeartbeats(Array.isArray(hb) ? hb : [])
    setLoading(false)
  }, [apiFetch, id, showToast])

  useEffect(() => { load() }, [load])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-8 w-48" />
        <div className="skeleton h-48" />
        <div className="skeleton h-32" />
      </div>
    )
  }

  if (!customer) {
    return (
      <div className="card">
        <div className="empty-state">
          <Building2 className="empty-state-icon" />
          <p className="empty-state-title">School not found</p>
          <p className="empty-state-desc">This school may have been deleted or the link is incorrect.</p>
          <Link href="/customers" className="btn btn-secondary">Back to Schools</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/customers" className="mb-3 inline-flex items-center gap-2 text-body-sm text-slate-500 hover:text-brand-600 dark:text-slate-400">
          <ArrowLeft className="h-4 w-4" /> Back to Schools
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-h3">{customer.name}</h1>
            <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">
              <span className="font-mono">{customer.school_code || `#${customer.id}`}</span> · <span className="capitalize">{customer.school_type}</span>
            </p>
          </div>
          <span className={`status-badge ${customer.is_active ? "status-active" : "status-inactive"}`}>
            {customer.is_active ? "Active" : "Inactive"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="card-header"><h2 className="text-h4">School Identity & Contact</h2></div>
          <div className="card-body">
            <dl className="space-y-3 text-body-sm">
              <DetailRow label="Domain" value={customer.domain || "—"} mono />
              <DetailRow label="Email" value={customer.email || "—"} />
              <DetailRow label="Phone" value={customer.phone || "—"} />
              <DetailRow label="Location" value={[customer.city, customer.country].filter(Boolean).join(", ") || "—"} />
              <DetailRow label="Address" value={customer.address || "—"} />
              <DetailRow label="Reported version" value={customer.version || "—"} mono />
              <DetailRow label="Registered" value={customer.created_at ? new Date(customer.created_at).toLocaleString() : "—"} />
              {customer.notes && <DetailRow label="Notes" value={customer.notes} />}
            </dl>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="text-h4 flex items-center gap-2"><Key className="h-4 w-4 text-brand-600" /> Licenses</h2></div>
          <div className="card-body">
            {licenses.length === 0 ? (
              <p className="text-body-sm text-slate-500 dark:text-slate-400">No licenses assigned to this school.</p>
            ) : (
              <ul className="space-y-3">
                {licenses.map(l => (
                  <li key={l.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/licenses/${l.id}`} className="break-all font-mono text-xs text-brand-600 hover:text-brand-700 dark:text-brand-400">
                        {maskLicenseKey(l.license_key)}
                      </Link>
                      <LicenseBadge status={l.effective_status || l.status} />
                    </div>
                    <p className="mt-2 text-caption text-slate-500 dark:text-slate-400">
                      {l.license_type} · {l.plan} · {l.seats} seats · expires {l.expires_at ? new Date(l.expires_at).toLocaleDateString() : "—"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="card-header"><h2 className="text-h4 flex items-center gap-2"><Wifi className="h-4 w-4 text-brand-600" /> Recent Heartbeats</h2></div>
        {heartbeats.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">No heartbeats</p>
            <p className="empty-state-desc">The school ERP reports a heartbeat after installation and periodically while online.</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead><tr><th>Time</th><th>Version</th></tr></thead>
              <tbody>
                {heartbeats.map(hb => (
                  <tr key={hb.id}>
                    <td>{new Date(hb.recorded_at).toLocaleString()}</td>
                    <td className="font-mono text-xs">v{hb.version || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={`text-right break-words text-slate-900 dark:text-white ${mono ? "font-mono text-xs" : ""}`}>{value}</dd>
    </div>
  )
}

export default function SchoolDetailPage() {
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
    <AppShell title="School Details" subtitle="Identity, licenses, and activity">
      <SchoolDetailContent />
    </AppShell>
  )
}
