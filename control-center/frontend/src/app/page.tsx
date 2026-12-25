"use client"

import { maskLicenseKey } from "../lib/mask";
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  Building2, Key, Wifi, AlertTriangle, ShieldCheck, Activity, ArrowRight,
} from "lucide-react"
import { AppShell } from "./components/AppShell"
import { LoginScreen } from "./components/LoginScreen"
import { StatCard } from "./components/StatCard"
import { DataTable, Column } from "./components/DataTable"
import { useAuth } from "./hooks/useAuth"
import { useToast } from "./components/Toast"

interface DashboardStats {
  total_customers: number
  active_licenses: number
  online_now: number
  online_window_minutes?: number
}

interface ServiceHealth {
  status: string
  database: string
  license_server: { reachable: boolean; authenticated?: boolean; detail: string }
  demo: { configured: boolean; school_name: string | null; active: boolean }
}

interface LicenseRow {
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
}

interface CustomerRow {
  id: number
  name: string
  domain: string
  school_code: string
  version: string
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

function DashboardContent() {
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [health, setHealth] = useState<ServiceHealth | null>(null)
  const [licenses, setLicenses] = useState<LicenseRow[]>([])
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const [d, h, l, c, a] = await Promise.all([
      apiFetch("/monitoring/dashboard"),
      apiFetch("/health/services"),
      apiFetch("/licenses?limit=200"),
      apiFetch("/customers?limit=10"),
      apiFetch("/licenses/audit?limit=8"),
    ])
    if (d && !d.__error) setStats(d)
    if (h && !h.__error) setHealth(h)
    if (l && !l.__error) setLicenses(Array.isArray(l) ? l : l.items || [])
    else showToast({ type: "error", title: "Could not load licenses", message: "Check the Control Center server." })
    if (c && !c.__error) setCustomers(c.items || [])
    if (a && !a.__error) setAudit(a.events || [])
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => {
    load()
  }, [load])

  const now = Date.now()
  const in30 = now + 30 * 24 * 3600 * 1000
  const effective = (l: LicenseRow) => l.effective_status || l.status
  const statusCounts = licenses.reduce<Record<string, number>>((acc, l) => {
    const s = effective(l)
    acc[s] = (acc[s] || 0) + 1
    return acc
  }, {})
  const expiringSoon = licenses.filter(l => {
    if (effective(l) !== "active" || !l.expires_at) return false
    const t = new Date(l.expires_at).getTime()
    return t > now && t <= in30
  })
  const trialSchools = statusCounts["pending"] || 0

  const customerColumns: Column<CustomerRow>[] = [
    {
      key: "name",
      header: "School",
      render: (row) => (
        <Link href={`/customers/${row.id}`} className="font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400">
          {row.name}
        </Link>
      ),
    },
    { key: "domain", header: "Domain" },
    { key: "school_code", header: "Code", render: (row) => <span className="font-mono text-xs">{row.school_code || "—"}</span> },
    { key: "version", header: "Version" },
  ]

  return (
    <div className="space-y-6">
      {/* Alerts */}
      {health && (!health.license_server?.reachable || health.database !== "ok") && (
        <div className="flex items-start gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 dark:border-warning-800 dark:bg-warning-900/20">
          <AlertTriangle className="h-5 w-5 shrink-0 text-warning-600 dark:text-warning-400" />
          <div className="text-body-sm text-warning-800 dark:text-warning-200">
            {health.database !== "ok" && <p>Database health check failed.</p>}
            {!health.license_server?.reachable && (
              <p>License server unreachable — license validation falls back to local checks. Detail: {health.license_server?.detail}</p>
            )}
          </div>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered Schools" value={stats?.total_customers ?? 0} loading={loading}
          icon={<Building2 />} color="text-brand-600" bg="bg-brand-50 dark:bg-brand-900/30" />
        <StatCard label="Active Licenses" value={stats?.active_licenses ?? 0} loading={loading}
          icon={<Key />} color="text-success-600" bg="bg-success-50 dark:bg-success-900/30" />
        {/* Presence, not http pings: a school reports hourly, so the window is
            measured in the school's own reporting interval. */}
        <StatCard label={`Online (last ${Math.round((stats?.online_window_minutes ?? 120) / 60)} h)`} value={stats?.online_now ?? 0} loading={loading}
          icon={<Wifi />} color="text-info-600" bg="bg-info-50 dark:bg-info-900/30" />
        <StatCard label="Expiring (30 days)" value={expiringSoon.length} loading={loading}
          icon={<AlertTriangle />} color="text-warning-600" bg="bg-warning-50 dark:bg-warning-900/30" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Service health */}
        <div className="card xl:col-span-1">
          <div className="card-header">
            <h2 className="text-h4 flex items-center gap-2"><Activity className="h-4 w-4 text-brand-600" /> Service Health</h2>
          </div>
          <div className="card-body space-y-4">
            <HealthRow label="Control Center backend" ok={health?.status === "ok"} detail={loading ? "Checking…" : health ? "API responding" : "Unreachable"} />
            <HealthRow label="Database" ok={health?.database === "ok"} detail={health?.database ?? "—"} />
            <HealthRow
              label="License server"
              ok={health?.license_server?.reachable ?? false}
              detail={health?.license_server?.detail ?? "—"}
            />
            <HealthRow
              label="Demo environment"
              ok={health?.demo?.configured ?? false}
              detail={health?.demo?.configured ? `${health.demo.school_name ?? "ETA-DEMO"}${health.demo.active ? " (active)" : " (inactive)"}` : "Not seeded"}
            />
          </div>
        </div>

        {/* License status breakdown */}
        <div className="card xl:col-span-1">
          <div className="card-header">
            <h2 className="text-h4 flex items-center gap-2"><Key className="h-4 w-4 text-brand-600" /> License Status</h2>
          </div>
          <div className="card-body">
            {loading ? (
              <div className="space-y-3">
                <div className="skeleton h-8" /><div className="skeleton h-8" /><div className="skeleton h-8" />
              </div>
            ) : licenses.length === 0 ? (
              <p className="text-body-sm text-slate-500 dark:text-slate-400">No licenses issued yet.</p>
            ) : (
              <ul className="space-y-3">
                {["active", "pending", "suspended", "expired", "revoked"].map(s =>
                  statusCounts[s] ? (
                    <li key={s} className="flex items-center justify-between">
                      <span className={`status-badge status-${s}`}>{s}</span>
                      <span className="text-body font-semibold text-slate-900 dark:text-white">{statusCounts[s]}</span>
                    </li>
                  ) : null
                )}
                <li className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-700">
                  <span className="text-body-sm text-slate-500 dark:text-slate-400">Trial / pending schools</span>
                  <span className="text-body-sm font-medium text-slate-700 dark:text-slate-300">{trialSchools}</span>
                </li>
              </ul>
            )}
          </div>
        </div>

        {/* Expiration alerts + quick actions */}
        <div className="card xl:col-span-1">
          <div className="card-header">
            <h2 className="text-h4 flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-warning-600" /> Expiring Licenses</h2>
          </div>
          <div className="card-body">
            {loading ? (
              <div className="skeleton h-16" />
            ) : expiringSoon.length === 0 ? (
              <p className="text-body-sm text-slate-500 dark:text-slate-400">No active licenses expire in the next 30 days.</p>
            ) : (
              <ul className="space-y-2">
                {expiringSoon.slice(0, 5).map(l => (
                  <li key={l.id}>
                    <Link href={`/licenses/${l.id}`} className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                      <span className="truncate font-mono text-xs text-slate-700 dark:text-slate-300">{maskLicenseKey(l.license_key)}</span>
                      <span className="ml-2 shrink-0 text-caption text-warning-700 dark:text-warning-400">
                        {new Date(l.expires_at).toLocaleDateString()}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
              <Link href="/customers" className="flex items-center justify-between rounded-lg px-2 py-2 text-body-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                <span className="flex items-center gap-2"><Building2 className="h-4 w-4 text-brand-600" /> Manage schools</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
              <Link href="/licenses" className="flex items-center justify-between rounded-lg px-2 py-2 text-body-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                <span className="flex items-center gap-2"><Key className="h-4 w-4 text-brand-600" /> Manage licenses</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
              <Link href="/monitoring" className="flex items-center justify-between rounded-lg px-2 py-2 text-body-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                <span className="flex items-center gap-2"><Activity className="h-4 w-4 text-brand-600" /> Monitoring</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Recent schools */}
      <div>
        <h2 className="text-h4 mb-3">Recent Schools</h2>
        <DataTable
          data={customers}
          columns={customerColumns}
          loading={loading}
          pagination={false}
          emptyMessage="No schools registered yet. Add your first school from the Schools page."
          emptyIcon={<Building2 className="empty-state-icon" />}
        />
      </div>

      {/* Recent audit activity */}
      <div>
        <h2 className="text-h4 mb-3">Recent Administrative Activity</h2>
        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8"><div className="skeleton h-16" /></div>
          ) : audit.length === 0 ? (
            <div className="empty-state">
              <ShieldCheck className="empty-state-icon" />
              <p className="empty-state-title">No activity yet</p>
              <p className="empty-state-desc">Administrative actions (school changes, license state changes) appear here.</p>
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
                  <span className="badge badge-neutral shrink-0">{e.entity_type}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function HealthRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-body-sm font-medium text-slate-900 dark:text-white">{label}</p>
        <p className="truncate text-caption text-slate-500 dark:text-slate-400">{detail}</p>
      </div>
      <span className={`badge shrink-0 ${ok ? "badge-success" : loadingBadge(ok)}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-success-500" : "bg-error-500"}`} aria-hidden="true" />
        {ok ? "OK" : "Down"}
      </span>
    </div>
  )
}

function loadingBadge(ok: boolean) {
  return ok ? "badge-success" : "badge-error"
}

export default function Home() {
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
    <AppShell title="Dashboard" subtitle="ZENOVA Control Center — schools, licenses, and monitoring">
      <DashboardContent />
    </AppShell>
  )
}
