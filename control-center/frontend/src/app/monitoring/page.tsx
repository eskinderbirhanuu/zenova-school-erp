"use client"

import { useCallback, useEffect, useState } from "react"
import { Activity, Database, Server, Wifi } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { StatCard } from "../components/StatCard"
import { LastSeen, LicenseBadge } from "../components/FleetStatus"
import { useAuth } from "../hooks/useAuth"
import { useToast } from "../components/Toast"

interface ServiceHealth {
  status: string
  database: string
  license_server: { reachable: boolean; authenticated?: boolean; detail: string }
  demo: { configured: boolean; school_name: string | null; active: boolean }
}

interface CustomerRow {
  id: number
  name: string
  school_code: string
  version: string
  is_active: boolean
  last_seen_at: string | null
  license_status: string
}

function MonitoringContent() {
  const { apiFetch } = useAuth()
  const { showToast } = useToast()
  const [health, setHealth] = useState<ServiceHealth | null>(null)
  const [stats, setStats] = useState<{ total_customers: number; active_licenses: number; online_now: number; online_window_minutes?: number } | null>(null)
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const [h, d, c] = await Promise.all([
      apiFetch("/health/services"),
      apiFetch("/monitoring/dashboard"),
      apiFetch("/customers?limit=200"),
    ])
    if (h && !h.__error) setHealth(h)
    else showToast({ type: "error", title: "Health check failed", message: "The Control Center server did not respond." })
    if (d && !d.__error) setStats(d)
    if (c && !c.__error) setCustomers(c.items || [])
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  const rows = [
    { label: "Control Center backend", icon: Server, ok: health?.status === "ok", detail: loading ? "Checking…" : health ? "API responding" : "Unreachable" },
    { label: "Database", icon: Database, ok: health?.database === "ok", detail: health?.database ?? "—" },
    {
      label: "License server", icon: Activity,
      ok: health?.license_server?.reachable ?? false,
      detail: [
        health?.license_server?.detail ?? "—",
        health?.license_server?.authenticated ? "authenticated" : undefined,
      ].filter(Boolean).join(" · "),
    },
    {
      label: "Demo environment", icon: Wifi,
      ok: health?.demo?.configured ?? false,
      detail: health?.demo?.configured
        ? `${health.demo.school_name ?? "ETA-DEMO"}${health.demo.active ? " (active)" : " (inactive)"}`
        : "Not seeded — run backend/scripts/seed_local_demo.py",
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h3">Monitoring</h1>
        <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">Service health, connectivity, and school heartbeats</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered Schools" value={stats?.total_customers ?? 0} loading={loading}
          icon={<Server />} color="text-brand-600" bg="bg-brand-50 dark:bg-brand-900/30" />
        <StatCard label="Active Licenses" value={stats?.active_licenses ?? 0} loading={loading}
          icon={<Activity />} color="text-success-600" bg="bg-success-50 dark:bg-success-900/30" />
        <StatCard label={`Online (last ${Math.round((stats?.online_window_minutes ?? 120) / 60)} h)`} value={stats?.online_now ?? 0} loading={loading}
          icon={<Wifi />} color="text-info-600" bg="bg-info-50 dark:bg-info-900/30" />
        <StatCard
          label="License Server"
          value={health?.license_server?.reachable ? "Reachable" : "Down"}
          loading={loading}
          icon={<Server />} color="text-brand-600" bg="bg-brand-50 dark:bg-brand-900/30"
        />
      </div>

      <div className="card">
        <div className="card-header"><h2 className="text-h4">Service Health</h2></div>
        <div className="card-body space-y-4">
          {rows.map(({ label, icon: Icon, ok, detail }) => (
            <div key={label} className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-body-sm font-medium text-slate-900 dark:text-white">{label}</p>
                  <p className="break-words text-caption text-slate-500 dark:text-slate-400">{detail}</p>
                </div>
              </div>
              <span className={`badge shrink-0 ${ok ? "badge-success" : "badge-error"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-success-500" : "bg-error-500"}`} aria-hidden="true" />
                {ok ? "OK" : "Down"}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="card-header"><h2 className="text-h4">Schools & Reported Versions</h2></div>
        {/* Presence and licence come from the school's own heartbeat: a school
            that stops reporting reads as offline instead of frozen at "Active". */}
        {loading ? (
          <div className="p-8"><div className="skeleton h-24" /></div>
        ) : customers.length === 0 ? (
          <div className="empty-state">
            <Server className="empty-state-icon" />
            <p className="empty-state-title">No schools yet</p>
            <p className="empty-state-desc">Schools report heartbeats and versions after installation.</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr><th>School</th><th>Code</th><th>Version</th><th>Last Seen</th><th>Licence</th><th>Status</th></tr>
              </thead>
              <tbody>
                {customers.map(c => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.name}</td>
                    <td className="font-mono text-xs">{c.school_code || "—"}</td>
                    <td>{c.version || "—"}</td>
                    <td><LastSeen at={c.last_seen_at} dot /></td>
                    <td><LicenseBadge status={c.license_status} /></td>
                    <td>
                      <span className={`status-badge ${c.is_active ? "status-active" : "status-inactive"}`}>
                        {c.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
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

export default function MonitoringPage() {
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
    <AppShell title="Monitoring" subtitle="Service health and school connectivity">
      <MonitoringContent />
    </AppShell>
  )
}
