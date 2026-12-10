"use client"

import { useCallback, useEffect, useState } from "react"
import { Settings, ShieldCheck } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { useAuth } from "../hooks/useAuth"
import { SURFACES, THEMES, useTheme } from "../hooks/useTheme"
import { useToast } from "../components/Toast"

interface AuditEvent {
  id: number
  actor: string
  action: string
  entity_type: string
  entity_id: number
  detail: string
  ip: string
  created_at: string
}

function SettingsContent() {
  const { apiFetch, apiBase } = useAuth()
  const { showToast } = useToast()
  const { theme, setTheme, surface, setSurface } = useTheme()
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await apiFetch("/licenses/audit?limit=50")
    if (res && !res.__error) setAudit(res.events || [])
    else showToast({ type: "error", title: "Could not load audit log", message: "Check the Control Center server." })
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h3">Settings</h1>
        <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">Configuration, appearance, and administrative audit log</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="card-header"><h2 className="text-h4">Configuration</h2></div>
          <div className="card-body space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-body-sm font-medium text-slate-900 dark:text-white">API base URL</p>
                <p className="font-mono text-caption text-slate-500 dark:text-slate-400">{apiBase}</p>
              </div>
              <span className="badge badge-neutral">NEXT_PUBLIC_API_URL</span>
            </div>
            <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
              <p className="text-body-sm font-medium text-slate-900 dark:text-white">Theme</p>
              <p className="text-caption text-slate-500 dark:text-slate-400">Telegram-style themes, persisted per browser (cc_theme)</p>
              <div role="radiogroup" aria-label="Color theme" className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {THEMES.map((t) => {
                  const active = theme === t.id
                  return (
                    <button
                      key={t.id}
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTheme(t.id)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors
                        ${active
                          ? "border-brand-500 ring-2 ring-brand-500/30 text-slate-900 dark:text-white"
                          : "border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600"}
                      `}
                    >
                      <span
                        aria-hidden="true"
                        className="h-7 w-7 shrink-0 rounded-full border border-black/10 shadow-sm"
                        style={{ background: t.swatch }}
                      />
                      <span className="min-w-0">
                        <span className="block truncate">{t.name}</span>
                        <span className="block text-caption font-normal text-slate-500 dark:text-slate-400">
                          {t.mode === "dark" ? "Dark" : "Light"}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
              <p className="text-body-sm font-medium text-slate-900 dark:text-white">Surface style</p>
              <p className="text-caption text-slate-500 dark:text-slate-400">Depth/appearance axis — composes with any color theme (cc_surface)</p>
              <div role="radiogroup" aria-label="Surface style" className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SURFACES.map((s) => {
                  const active = surface === s.id
                  return (
                    <button
                      key={s.id}
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSurface(s.id)}
                      className={`rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors
                        ${active
                          ? "border-brand-500 ring-2 ring-brand-500/30 text-slate-900 dark:text-white"
                          : "border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600"}
                      `}
                    >
                      <span className="block">{s.name}</span>
                      <span className="block text-caption font-normal text-slate-500 dark:text-slate-400">{s.description}</span>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
              <div>
                <p className="text-body-sm font-medium text-slate-900 dark:text-white">Session</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">Bearer token (cc_token) with automatic 401 sign-out</p>
              </div>
              <span className="badge badge-success">Active</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="text-h4">Administrator Account</h2></div>
          <div className="card-body space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-900/30">
                <ShieldCheck className="h-5 w-5 text-brand-700 dark:text-brand-300" />
              </div>
              <div>
                <p className="text-body-sm font-medium text-slate-900 dark:text-white">Administrator</p>
                <p className="text-caption text-slate-500 dark:text-slate-400">admin@zenova.app · super admin</p>
              </div>
            </div>
            <p className="text-caption text-slate-500 dark:text-slate-400">
              Role and permission management is enforced by the backend on every endpoint (see the
              permission matrix in docs/). Account management UI is not part of the current architecture.
            </p>
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-h4 mb-3">Administrative Audit Log</h2>
        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-8"><div className="skeleton h-24" /></div>
          ) : audit.length === 0 ? (
            <div className="empty-state">
              <ShieldCheck className="empty-state-icon" />
              <p className="empty-state-title">No audit events yet</p>
              <p className="empty-state-desc">School and license state changes are recorded here, newest first.</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Detail</th></tr>
                </thead>
                <tbody>
                  {audit.map(e => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{e.created_at ? new Date(e.created_at).toLocaleString() : "—"}</td>
                      <td>{e.actor}</td>
                      <td><span className="font-mono text-xs">{e.action}</span></td>
                      <td>{e.entity_type} #{e.entity_id}</td>
                      <td className="max-w-xs break-words">{e.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SettingsPage() {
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
    <AppShell title="Settings" subtitle="Configuration and audit log">
      <SettingsContent />
    </AppShell>
  )
}
