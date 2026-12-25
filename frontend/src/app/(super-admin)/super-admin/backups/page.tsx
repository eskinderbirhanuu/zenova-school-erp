"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { PageHeader } from "@/components/ui/page-header"
import { useApiQuery, useApiMutation } from "@/hooks/use-api"
import api from "@/services/api"
import { useToast } from "@/hooks/use-toast"
import { getApiUrl } from "@/lib/runtime-config"
import { Loader2, HardDrive, Download, Trash2, RotateCcw } from "lucide-react"

export default function SuperAdminBackups() {
  const { toast } = useToast()
  const { data, isLoading, refetch } = useApiQuery(["backups"], () => api.get("/backups"))
  const backups = (data as any)?.backups || []
  // A list of files says nothing about last night. The status endpoint reports
  // the last success, the last error and whether encryption really happened.
  const { data: statusData } = useApiQuery(["backups-status"], () => api.get("/backups/status"))
  const status = (statusData as any) || null
  const keyMissing = status?.encryption?.enabled && !status?.encryption?.key_present
  // Deleting a backup is irreversible, so the filename is held here until the
  // operator confirms in the dialog (ZEN-012). Restoring replaces the live
  // database, so it gets the same treatment plus a written warning.
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [pendingRestore, setPendingRestore] = useState<string | null>(null)

  const createMutation = useApiMutation(() => api.post("/backups"), {
    onSuccess: () => { toast({ title: "Backup created" }); refetch() },
    onError: () => toast({ title: "Backup failed", variant: "destructive" }),
  })

  const deleteMutation = useApiMutation((filename: string) => api.delete(`/backups/${encodeURIComponent(filename)}`), {
    onSuccess: () => { toast({ title: "Backup deleted" }); refetch() },
    onError: () => toast({ title: "Delete failed", variant: "destructive" }),
  })

  // The backend takes a safety snapshot of the current database first, then
  // restores. Both names come back so the operator can undo a wrong choice.
  const restoreMutation = useApiMutation(
    (filename: string) => api.post(`/backups/${encodeURIComponent(filename)}/restore`, { confirm: true }),
    {
      onSuccess: (res: any) => {
        const h = res?.data?.health
        toast({
          title: res?.data?.success ? "Restore finished" : "Restore needs attention",
          description: res?.data?.success
            ? `Restored ${res.data.restored_from}. Safety copy: ${res.data.safety_backup}. Users: ${h?.users ?? "?"}, schools: ${h?.schools ?? "?"}.`
            : `Restored, but the health check reported: ${h?.detail ?? "unknown error"}.`,
          variant: res?.data?.success ? undefined : "destructive",
        })
        refetch()
      },
      onError: (err: any) => toast({
        title: "Restore failed",
        description: err?.response?.data?.detail || "The database was not changed.",
        variant: "destructive",
      }),
    },
  )

  const handleCreate = () => createMutation.mutate()

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return
    try {
      await deleteMutation.mutateAsync(pendingDelete)
    } catch {
      // The mutation's onError already reported it; the dialog closes either way.
    }
  }

  const handleDownload = (filename: string) => {
    const a = document.createElement("a")
    a.href = `${getApiUrl()}/backups/${encodeURIComponent(filename)}/download`
    a.download = filename
    a.click()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup Manager"
        description="Create, download, and manage database backups"
        actions={
          <Button onClick={handleCreate} disabled={createMutation.isPending}>
            {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardDrive className="h-4 w-4" />}
            {createMutation.isPending ? "Creating..." : "Create Backup"}
          </Button>
        }
      />

      {status && (!status.healthy || keyMissing || status.last_error) && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900" role="alert">
          <p className="font-medium">
            {status.last_error
              ? "The last backup failed."
              : status.backup_count === 0
                ? "This school has no backup yet."
                : `No successful backup for ${status.age_hours ?? "?"} hours.`}
          </p>
          {status.last_error && <p className="mt-1 font-mono text-xs">{status.last_error}</p>}
          {keyMissing && <p className="mt-1">Encryption is on but no key exists yet. The next backup creates one.</p>}
          <ul className="mt-2 list-disc pl-5 text-xs">
            {(status.warnings || []).map((w: string, i: number) => <li key={i}>{w}</li>)}
          </ul>
        </div>
      )}

      {status && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
          <span>
            Last successful backup:{" "}
            {status.last_success_at ? new Date(status.last_success_at).toLocaleString() : "never"}
          </span>
          <span>
            Encryption: {status.encryption?.enabled ? "on" : "off"}
            {status.encryption?.enabled && (status.encryption?.key_present ? " (key present)" : " (no key yet)")}
          </span>
          <span>Off-server copy: {status.off_site_configured ? "configured" : "not configured"}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="h-4 w-4 text-primary" /> Backup History
          </CardTitle>
          <CardDescription>All database backups sorted by creation date</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center p-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : backups.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">No backups yet. Click &quot;Create Backup&quot; to start.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-4 font-medium">Filename</th>
                    <th className="p-4 font-medium">Size</th>
                    <th className="p-4 font-medium">Created</th>
                    <th className="p-4 font-medium w-24">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {backups.map((b: any, i: number) => (
                    <tr key={i} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="p-4 font-mono text-xs font-medium">{b.filename}</td>
                      <td className="p-4 text-muted-foreground">{b.size_display || "—"}</td>
                      <td className="p-4 text-muted-foreground text-xs">
                        {b.created_at ? new Date(b.created_at).toLocaleString() : "—"}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => handleDownload(b.filename)} title="Download" aria-label={`Download ${b.filename}`}>
                            <Download className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPendingRestore(b.filename)}
                            disabled={restoreMutation.isPending}
                            title="Restore this backup"
                            aria-label={`Restore ${b.filename}`}
                          >
                            {restoreMutation.isPending && pendingRestore === b.filename
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <RotateCcw className="h-4 w-4 text-amber-600" />}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setPendingDelete(b.filename)} title="Delete" aria-label={`Delete ${b.filename}`}>
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={pendingRestore !== null}
        onOpenChange={(open) => { if (!open) setPendingRestore(null) }}
        title="Restore this backup over the live database?"
        description={
          <>
            Every record written after{" "}
            <span className="font-mono text-foreground">{pendingRestore}</span> was
            taken will be replaced by the backup's contents. A safety copy of the
            current database is made first, and its name is shown when the restore
            finishes. Users must sign in again afterwards.
          </>
        }
        confirmLabel="Restore database"
        variant="destructive"
        onConfirm={async () => {
          const filename = pendingRestore
          setPendingRestore(null)
          if (!filename) return
          try {
            await restoreMutation.mutateAsync(filename)
          } catch {
            // onError already reported the failure.
          }
        }}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null) }}
        title="Delete this backup?"
        description={
          <>
            This permanently deletes{" "}
            <span className="font-mono text-foreground">{pendingDelete}</span> from the server.
            The file cannot be recovered from this screen.
          </>
        }
        confirmLabel="Delete backup"
        variant="destructive"
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
