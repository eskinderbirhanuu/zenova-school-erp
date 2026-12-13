"use client"

import { useCallback, useEffect, useState } from "react"
import { Package, Upload } from "lucide-react"
import { AppShell } from "../components/AppShell"
import { LoginScreen } from "../components/LoginScreen"
import { DataTable, Column } from "../components/DataTable"
import { useAuth, getStoredToken } from "../hooks/useAuth"
import { useToast } from "../components/Toast"

interface UpdateRow {
  id: number
  version: string
  min_version: string
  file_size: number
  is_mandatory: boolean
  changelog: string
  created_at: string
}

function UpdatesContent() {
  const { token, ready, apiFetch, apiBase } = useAuth()
  const { showToast } = useToast()
  const [updates, setUpdates] = useState<UpdateRow[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  const download = async (row: UpdateRow) => {
    setDownloadingId(row.id)
    try {
      const res = await fetch(`${apiBase}/updates/${row.id}/download`, {
        headers: { Authorization: `Bearer ${getStoredToken()}` },
      })
      if (!res.ok) {
        showToast({ type: "error", title: "Download failed", message: `Server returned ${res.status}.` })
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `zenova-${row.version}.tar.gz`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch {
      showToast({ type: "error", title: "Download failed", message: "Network error." })
    } finally {
      setDownloadingId(null)
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    const res = await apiFetch("/updates")
    if (res && !res.__error) setUpdates(Array.isArray(res) ? res : res.items || [])
    else showToast({ type: "error", title: "Could not load updates", message: "Check the Control Center server." })
    setLoading(false)
  }, [apiFetch, showToast])

  useEffect(() => {
    if (ready && token) load()
  }, [ready, token, load])

  const upload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setUploading(true)
    const fd = new FormData(e.currentTarget)
    const res = await apiFetch("/updates", { method: "POST", body: fd })
    setUploading(false)
    if (res && res.__error) {
      showToast({ type: "error", title: "Upload failed", message: "Check the file and try again." })
      return
    }
    showToast({ type: "success", title: "Update uploaded", message: "The new version is available to schools." })
    e.currentTarget.reset()
    load()
  }

  const columns: Column<UpdateRow>[] = [
    { key: "version", header: "Version", sortable: true, render: (row) => <span className="font-medium">v{row.version}</span> },
    { key: "min_version", header: "Min Version", render: (row) => <span className="font-mono text-xs">v{row.min_version}</span> },
    { key: "file_size", header: "Size", render: (row) => `${(row.file_size / 1024 / 1024).toFixed(1)} MB` },
    {
      key: "download", header: "", sortable: false,
      render: (row) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={downloadingId === row.id}
          onClick={() => download(row)}
        >
          {downloadingId === row.id ? "Downloading…" : "Download"}
        </button>
      ),
    },
    {
      key: "is_mandatory", header: "Mandatory", sortable: true,
      render: (row) => row.is_mandatory
        ? <span className="badge badge-error">Mandatory</span>
        : <span className="badge badge-neutral">Optional</span>,
    },
    { key: "created_at", header: "Date", sortable: true, render: (row) => new Date(row.created_at).toLocaleDateString() },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h3">Updates</h1>
        <p className="mt-0.5 text-body-sm text-slate-500 dark:text-slate-400">Upload and manage ERP versions distributed to schools</p>
      </div>

      <div className="card">
        <div className="card-header"><h2 className="text-h4 flex items-center gap-2"><Upload className="h-4 w-4 text-brand-600" /> Upload New Version</h2></div>
        <div className="card-body">
          <form onSubmit={upload} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="form-label" htmlFor="up-version">Version <span className="text-error-500" aria-hidden="true">*</span></label>
                <input id="up-version" name="version" className="form-input" placeholder="1.1.0" required />
              </div>
              <div>
                <label className="form-label" htmlFor="up-min">Min version</label>
                <input id="up-min" name="min_version" className="form-input" placeholder="0.0.0" defaultValue="0.0.0" />
              </div>
              <label className="flex items-end gap-2 pb-2 text-body-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" name="is_mandatory" value="true" className="h-4 w-4 rounded border-slate-300" />
                Mandatory update
              </label>
            </div>
            <div>
              <label className="form-label" htmlFor="up-changelog">Changelog</label>
              <textarea id="up-changelog" name="changelog" className="form-input" placeholder="What changed in this version?" rows={3} />
            </div>
            <div>
              <label className="form-label" htmlFor="up-file">Package file <span className="text-error-500" aria-hidden="true">*</span></label>
              <input id="up-file" type="file" name="file" className="form-input" required accept=".tar.gz,.tgz" />
            </div>
            <button type="submit" className="btn btn-primary" disabled={uploading || !ready || !token}>
              {uploading ? "Uploading…" : "Upload"}
            </button>
          </form>
        </div>
      </div>

      <DataTable
        data={updates}
        columns={columns}
        loading={loading}
        pageSize={10}
        emptyMessage="No updates uploaded yet."
        emptyIcon={<Package className="empty-state-icon" />}
      />
    </div>
  )
}

export default function UpdatesPage() {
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
    <AppShell title="Updates" subtitle="ERP version management and distribution">
      <UpdatesContent />
    </AppShell>
  )
}
