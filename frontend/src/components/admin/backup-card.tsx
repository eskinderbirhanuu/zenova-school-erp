"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useApiQuery, useApiMutation } from "@/hooks/use-api"
import api from "@/services/api"
import { useToast } from "@/hooks/use-toast"
import { getApiUrl } from "@/lib/runtime-config"
import { Loader2, HardDrive, DatabaseBackup, ShieldCheck, AlertTriangle, RotateCcw, Download, ShieldQuestion } from "lucide-react"

interface BackupEntry {
  filename: string
  created_at: string
  size_display?: string
  size_bytes?: number
  encrypted?: boolean
  format?: string
}

interface BackupStatus {
  healthy: boolean
  reason?: string
  backup_count: number
  latest?: BackupEntry
  age_hours?: number
}

interface VerifyResult {
  ok: boolean
  reason?: string
  checksum_sha256?: string
  rows?: number
  tables?: number
  test_restore_rows?: Record<string, number>
}

function ageLabel(entry: BackupEntry): string {
  const created = new Date(entry.created_at)
  const hours = (Date.now() - created.getTime()) / 3_600_000
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min ago`
  if (hours < 24) return `${Math.round(hours)}h ago`
  return `${Math.round(hours / 24)}d ago`
}

export function BackupCard() {
  const { toast } = useToast()
  const [restoreTarget, setRestoreTarget] = useState<BackupEntry | null>(null)
  const [confirmText, setConfirmText] = useState("")
  const [verifyResult, setVerifyResult] = useState<Record<string, VerifyResult>>({})

  const statusQuery = useApiQuery<BackupStatus>(["backups", "status"], () => api.get("/backups/status"))
  const listQuery = useApiQuery<{ backups: BackupEntry[] }>(["backups"], () => api.get("/backups"))
  const status = statusQuery.data
  const backups = listQuery.data?.backups || []

  const invalidate = [["backups"], ["backups", "status"]]

  const createMutation = useApiMutation(() => api.post("/backups"), {
    onSuccess: () => { toast({ title: "Backup created" }); listQuery.refetch(); statusQuery.refetch() },
    onError: () => toast({ title: "Backup failed", variant: "destructive" }),
    invalidate,
  })

  const verifyMutation = useApiMutation((filename: string) =>
    api.post(`/backups/${encodeURIComponent(filename)}/verify`), {
    onSuccess: (data, filename) => {
      const result = (data as { data?: VerifyResult })?.data || (data as unknown as VerifyResult)
      setVerifyResult(prev => ({ ...prev, [filename]: result }))
      if (result?.ok) {
        toast({ title: "Backup verified", description: "Checksum OK — test restore passed." })
      } else {
        toast({ title: "Backup verification failed", description: result?.reason, variant: "destructive" })
      }
    },
    onError: () => toast({ title: "Verification failed", variant: "destructive" }),
  })

  const restoreMutation = useApiMutation((filename: string) =>
    api.post(`/backups/${encodeURIComponent(filename)}/restore`, { confirm: true }), {
    onSuccess: () => {
      toast({ title: "Restore complete", description: "A pre-restore safety snapshot was taken first." })
      setRestoreTarget(null)
      setConfirmText("")
      listQuery.refetch(); statusQuery.refetch()
    },
    onError: (err) => toast({
      title: "Restore failed",
      description: (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Restore failed",
      variant: "destructive",
    }),
  })

  const handleDownload = (filename: string) => {
    const a = document.createElement("a")
    a.href = `${getApiUrl()}/backups/${encodeURIComponent(filename)}/download`
    a.download = filename
    a.click()
  }

  const healthy = status?.healthy
  const loading = statusQuery.isLoading || listQuery.isLoading

  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-4">
        <div className="rounded-lg bg-primary/10 p-2">
          <DatabaseBackup className="h-5 w-5 text-primary" aria-hidden="true" />
        </div>
        <div className="flex-1">
          <CardTitle className="text-lg">Backup &amp; Restore</CardTitle>
          <CardDescription>
            Automatic safety net for school data. Verify backups regularly and keep an offsite copy.
          </CardDescription>
        </div>
        <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending} size="sm">
          {createMutation.isPending
            ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            : <HardDrive className="h-4 w-4" aria-hidden="true" />}
          {createMutation.isPending ? "Creating..." : "Create Backup"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>
        ) : (
          <>
            {/* Health banner */}
            <div
              className={
                healthy
                  ? "flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm"
                  : "flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              }
              role="status"
            >
              {healthy ? (
                <ShieldCheck className="h-4 w-4 shrink-0 text-green-600 dark:text-green-400" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              {healthy ? (
                <span>
                  Backups healthy — {status?.backup_count} stored, latest {status?.latest?.filename}{" "}
                  ({status?.age_hours != null ? `${status.age_hours}h ago` : ""})
                </span>
              ) : (
                <span>
                  {status?.reason === "no_backups"
                    ? "No backups yet — create your first backup now."
                    : "Last backup is older than 24 hours — create a fresh backup."}
                </span>
              )}
            </div>

            {/* Backup list */}
            {backups.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                No backups on this server yet. The one you just created will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {backups.slice(0, 6).map((b) => {
                  const vr = verifyResult[b.filename]
                  return (
                    <li key={b.filename} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-sm" title={b.filename}>{b.filename}</p>
                        <p className="text-xs text-muted-foreground">
                          {ageLabel(b)} · {b.size_display || `${((b.size_bytes || 0) / 1024).toFixed(0)} KB`}
                          {b.encrypted ? " · encrypted" : ""}
                        </p>
                      </div>
                      {vr && (
                        <Badge variant={vr.ok ? "default" : "destructive"} className="gap-1">
                          {vr.ok ? <ShieldCheck className="h-3 w-3" aria-hidden="true" /> : <ShieldQuestion className="h-3 w-3" aria-hidden="true" />}
                          {vr.ok ? "Verified" : (vr.reason || "Failed")}
                        </Badge>
                      )}
                      <Button variant="outline" size="sm" onClick={() => verifyMutation.mutate(b.filename)}
                        disabled={verifyMutation.isPending}>
                        {verifyMutation.isPending
                          ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                        Verify
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDownload(b.filename)}>
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => { setRestoreTarget(b); setConfirmText("") }}>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Restore
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </CardContent>

      {/* Restore confirmation dialog */}
      <Dialog open={restoreTarget !== null} onOpenChange={(open) => { if (!open) { setRestoreTarget(null); setConfirmText("") } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" /> Restore database?
            </DialogTitle>
            <DialogDescription>
              This replaces ALL current data with the contents of{" "}
              <span className="font-mono">{restoreTarget?.filename}</span>. A pre-restore safety snapshot is taken
              automatically, but every change made after that backup will be lost.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="restore-confirm" className="text-sm font-medium">
              Type <span className="font-mono font-semibold">RESTORE</span> to confirm
            </label>
            <Input
              id="restore-confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="RESTORE"
              autoComplete="off"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRestoreTarget(null); setConfirmText("") }}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={confirmText !== "RESTORE" || restoreMutation.isPending}
              onClick={() => restoreTarget && restoreMutation.mutate(restoreTarget.filename)}
            >
              {restoreMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
              {restoreMutation.isPending ? "Restoring..." : "Restore now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
