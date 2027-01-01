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
import { pick, useLang } from "@/lib/i18n"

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

const COPY = {
  en: {
    created: "Backup created", failed: "Backup failed",
    verified: "Backup verified", checksumOk: "Checksum OK — test restore passed.",
    verifyFailed: "Backup verification failed", verificationFailed: "Verification failed",
    restoreComplete: "Restore complete", preRestore: "A pre-restore safety snapshot was taken first.",
    restoreFailed: "Restore failed",
    title: "Backup & Restore",
    description: "Automatic safety net for school data. Verify backups regularly and keep an offsite copy.",
    creating: "Creating...", createBackup: "Create Backup",
    healthy: "Backups healthy — {count} stored, latest {latest}",
    noBackupsYet: "No backups yet — create your first backup now.",
    backupStale: "Last backup is older than 24 hours — create a fresh backup.",
    noBackupsServer: "No backups on this server yet. The one you just created will appear here.",
    encrypted: "encrypted", verifiedBadge: "Verified", failedBadge: "Failed",
    verify: "Verify", download: "Download", restore: "Restore",
    restoreTitle: "Restore database?",
    restoreDesc: "This replaces ALL current data with the contents of {filename}. A pre-restore safety snapshot is taken automatically, but every change made after that backup will be lost.",
    typePrefix: "Type", typeSuffix: "to confirm",
    cancel: "Cancel", restoring: "Restoring...", restoreNow: "Restore now",
    minAgo: "{n} min ago", hoursAgo: "{n}h ago", daysAgo: "{n}d ago",
  },
  am: {
    created: "ምትኬ ተፈጥሯል", failed: "ምትኬ አልተሳካም",
    verified: "ምትኬ ተረጋግጧል", checksumOk: "Checksum ትክክል ነው — የሙከራ መልሶ ማዋቀር ተሳክቷል።",
    verifyFailed: "የምትኬ ማረጋገጫ አልተሳካም", verificationFailed: "ማረጋገጫ አልተሳካም",
    restoreComplete: "መልሶ ማዋቀር ተጠናቅቋል", preRestore: "በመጀመሪያ የመልሶ ማዋቀር ቅድመ-ደህንነት ቅጂ ተወስዷል።",
    restoreFailed: "መልሶ ማዋቀር አልተሳካም",
    title: "ምትኬ እና መልሶ ማዋቀር",
    description: "ለትምህርት ቤት ውሂብ አውቶማቲክ የደህንነት መረብ። ምትኬዎችን በመደበኛ ደረጃ ያረጋግጡ እና ከጣቢያ ውጪ ቅጂ ያስቀምጡ።",
    creating: "በመፍጠር ላይ...", createBackup: "ምትኬ ፍጠር",
    healthy: "ምትኬዎች ጤናማ ናቸው — {count} ተከማችተዋል፣ የቅርብ ጊዜ {latest}",
    noBackupsYet: "እስካሁን ምትኬ የለም — የመጀመሪያ ምትኬዎን አሁን ይፍጠሩ።",
    backupStale: "የመጨረሻው ምትኬ ከ24 ሰዓት በላይ አልፎበታል — አዲስ ምትኬ ይፍጠሩ።",
    noBackupsServer: "በዚህ አገልጋይ ላይ እስካሁን ምትኬ የለም። አሁን የፈጠሩት እዚህ ይታያል።",
    encrypted: "የተመሰጠረ", verifiedBadge: "ተረጋግጧል", failedBadge: "አልተሳካም",
    verify: "አረጋግጥ", download: "አውርድ", restore: "መልስ አዋቅር",
    restoreTitle: "ውሂቡን መልሶ ማዋቀር ይፈልጋሉ?",
    restoreDesc: "ይህ ሁሉንም አሁናዊ ውሂብ በ {filename} ይዘት ይተካል። የቅድመ-መልሶ ማዋቀር የደህንነት ቅጂ በራስ-ሰር ይወሰዳል፣ ነገር ግን ከዚያ ምትኬ በኋላ የተደረጉ ለውጦች ሁሉ ይጠፋሉ።",
    typePrefix: "ለማረጋገጥ", typeSuffix: "ብለው ይተይቡ",
    cancel: "ተወው", restoring: "በመመለስ ላይ...", restoreNow: "አሁን መልስ አዋቅር",
    minAgo: "ከ{n} ደቂቃ በፊት", hoursAgo: "ከ{n} ሰዓት በፊት", daysAgo: "ከ{n} ቀን በፊት",
  },
  om: {
    created: "Kuusaan uumameera", failed: "Kuusaan hin milkoofne",
    verified: "Kuusaan mirkanaa'eera", checksumOk: "Checksum sirrii dha — yaaliin deebisanii qindeessuu milkaa'eera.",
    verifyFailed: "Mirkaneessi kuusaa hin milkoofne", verificationFailed: "Mirkaneessuun hin milkoofne",
    restoreComplete: "Deebisanii qindeessuun xumurameera", preRestore: "Dursa snapshot nageenyaa deebisanii qindeessuu dura fudhatameera.",
    restoreFailed: "Deebisanii qindeessuun hin milkoofne",
    title: "Kuusaa fi Deebisanii Qindeessuu",
    description: "Deetaa manaa barnootaa keessatti network nageenyaa ofumaan. Kuusawwan yeroo yeroon mirkaneessaa qofa koppii ala jiru qabaadhaa.",
    creating: "Uumaa jira...", createBackup: "Kuusaa Uumi",
    healthy: "Kuusawwan fayyaa qabu — {count} kuufamaniiru, kan dhiyoo {latest}",
    noBackupsYet: "Ammaaf kuusni hin jiru — kuusaa jalqabaa keessan amma uumaa.",
    backupStale: "Kuusaan dhumaa sa'aatii 24 caalaa darbee — kuusaa haaraa uumaa.",
    noBackupsServer: "Sarvarii kana irratti ammaaf kuusni hin jiru. Kan amma uumtan asitti mul'ata.",
    encrypted: "iccitii", verifiedBadge: "Mirkanaa'e", failedBadge: "Hin milkoofne",
    verify: "Mirkaneessi", download: "Buufadhu", restore: "Deebisii Qindeessi",
    restoreTitle: "Database deebisanii qindeessuu?",
    restoreDesc: "Kun deetaa ammaa HUNDAA qaama {filename} waliin bakka buusa. Snapshot nageenyaa deebisanii qindeessuu dura ofumaan fudhatama, garuu jijjiiramni kuusaa sana booda godhame hundi ni badata.",
    typePrefix: "Mirkaneessuuf", typeSuffix: "barreessaa",
    cancel: "Dhiisi", restoring: "Deebisaa jira...", restoreNow: "Amma Deebisii Qindeessi",
    minAgo: "daqiiqaa {n} dura", hoursAgo: "sa'aa {n} dura", daysAgo: "guyaa {n} dura",
  },
  ti: {
    created: "ምትካ ተፈጥሩ", failed: "ምትካ ኣይተዓወተን",
    verified: "ምትካ ተረጋግጹ", checksumOk: "Checksum ቅኑዕ እዩ — ናይ ፈተነ ምምላስ ተዓዊቱ።",
    verifyFailed: "ምርግጋጽ ምትካ ኣይተዓወተን", verificationFailed: "ምርግጋጽ ኣይተዓወተን",
    restoreComplete: "ምምላስ ተዛዚሙ", preRestore: "ቅድሚ ምምላስ ናይ ውሑስነት ስናፕሾት ተወሲዱ እዩ።",
    restoreFailed: "ምምላስ ኣይተዓወተን",
    title: "ምትካን ምምላስን",
    description: "ንሓበሬታ ትምህርት ቤት ባዕሉ ዝሰርሕ ናይ ውሑስነት መርበብ። ምትካታት ብደጋገም ኣረጋግጽ ከምኡውን ኣብ ወጻኢ ቦታ ቅዳሕ ኣቕምጥ።",
    creating: "ይፈጥር ኣሎ...", createBackup: "ምትካ ፍጠር",
    healthy: "ምትካታት ጥዑያት — {count} ተቐሚጦም፣ ናይ መወዳእታ {latest}",
    noBackupsYet: "ክሳብ ሕጂ ምትካ የለን — ቀዳመይቲ ምትካኻ ሎሚ ፍጠር።",
    backupStale: "ናይ መወዳእታ ምትካ ካብ 24 ሰዓት ንላዕሊ ገይሩ — ሓድሽ ምትካ ፍጠር።",
    noBackupsServer: "ኣብዚ ሰርቨር ክሳብ ሕጂ ምትካ የለን። ሕጂ ዝፈጠርካዮ ኣብዚ ክራእይ እዩ።",
    encrypted: "ዝተመስጠረ", verifiedBadge: "ተረጋግጹ", failedBadge: "ኣይተዓወተን",
    verify: "ኣረጋግጽ", download: "ኣውርድ", restore: "ምለስ",
    restoreTitle: "ዳታቤዝ ትምልስ ዲኻ?",
    restoreDesc: "እዚ ኩሉ ህሉው ሓበሬታ ብዝርዝር {filename} ይትካኣወ። ቅድሚ ምምላስ ናይ ውሑስነት ስናፕሾት ባዕሉ ይውሰድ፣ ግን ድሕሪ እቲ ምትካ ዝተገበረ ኩሉ ለውጢ ክጠፍእ እዩ።",
    typePrefix: "ንምርግጋጽ", typeSuffix: "ብምባል ጸሕፍ",
    cancel: "ሰርዝ", restoring: "ይምልስ ኣሎ...", restoreNow: "ሕጂ ምለስ",
    minAgo: "ቅድሚ {n} ደቓይቕ", hoursAgo: "ቅድሚ {n} ሰዓት", daysAgo: "ቅድሚ {n} መዓልታት",
  },
}

export function BackupCard() {
  const { toast } = useToast()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const ageLabel = (entry: BackupEntry): string => {
    const created = new Date(entry.created_at)
    // eslint-disable-next-line react-hooks/purity -- "how long ago" is measured against now at render time.
    const hours = (Date.now() - created.getTime()) / 3_600_000
    if (hours < 1) return t.minAgo.replace("{n}", String(Math.max(1, Math.round(hours * 60))))
    if (hours < 24) return t.hoursAgo.replace("{n}", String(Math.round(hours)))
    return t.daysAgo.replace("{n}", String(Math.round(hours / 24)))
  }
  const [restoreTarget, setRestoreTarget] = useState<BackupEntry | null>(null)
  const [confirmText, setConfirmText] = useState("")
  const [verifyResult, setVerifyResult] = useState<Record<string, VerifyResult>>({})

  const statusQuery = useApiQuery<BackupStatus>(["backups", "status"], () => api.get("/backups/status"))
  const listQuery = useApiQuery<{ backups: BackupEntry[] }>(["backups"], () => api.get("/backups"))
  const status = statusQuery.data
  const backups = listQuery.data?.backups || []

  const invalidate = [["backups"], ["backups", "status"]]

  const createMutation = useApiMutation(() => api.post("/backups"), {
    onSuccess: () => { toast({ title: t.created }); listQuery.refetch(); statusQuery.refetch() },
    onError: () => toast({ title: t.failed, variant: "destructive" }),
    invalidate,
  })

  const verifyMutation = useApiMutation((filename: string) =>
    api.post(`/backups/${encodeURIComponent(filename)}/verify`), {
    onSuccess: (data, filename) => {
      const result = (data as { data?: VerifyResult })?.data || (data as unknown as VerifyResult)
      setVerifyResult(prev => ({ ...prev, [filename]: result }))
      if (result?.ok) {
        toast({ title: t.verified, description: t.checksumOk })
      } else {
        toast({ title: t.verifyFailed, description: result?.reason, variant: "destructive" })
      }
    },
    onError: () => toast({ title: t.verificationFailed, variant: "destructive" }),
  })

  const restoreMutation = useApiMutation((filename: string) =>
    api.post(`/backups/${encodeURIComponent(filename)}/restore`, { confirm: true }), {
    onSuccess: () => {
      toast({ title: t.restoreComplete, description: t.preRestore })
      setRestoreTarget(null)
      setConfirmText("")
      listQuery.refetch(); statusQuery.refetch()
    },
    onError: (err) => toast({
      title: t.restoreFailed,
      description: (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || t.restoreFailed,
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
          <CardTitle className="text-lg">{t.title}</CardTitle>
          <CardDescription>
            {t.description}
          </CardDescription>
        </div>
        <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending} size="sm">
          {createMutation.isPending
            ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            : <HardDrive className="h-4 w-4" aria-hidden="true" />}
          {createMutation.isPending ? t.creating : t.createBackup}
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
                  {t.healthy
                    .replace("{count}", String(status?.backup_count ?? 0))
                    .replace("{latest}", status?.latest?.filename ?? "")}{" "}
                  ({status?.age_hours != null ? t.hoursAgo.replace("{n}", String(status.age_hours)) : ""})
                </span>
              ) : (
                <span>
                  {status?.reason === "no_backups"
                    ? t.noBackupsYet
                    : t.backupStale}
                </span>
              )}
            </div>

            {/* Backup list */}
            {backups.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                {t.noBackupsServer}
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
                          {b.encrypted ? ` · ${t.encrypted}` : ""}
                        </p>
                      </div>
                      {vr && (
                        <Badge variant={vr.ok ? "default" : "destructive"} className="gap-1">
                          {vr.ok ? <ShieldCheck className="h-3 w-3" aria-hidden="true" /> : <ShieldQuestion className="h-3 w-3" aria-hidden="true" />}
                          {vr.ok ? t.verifiedBadge : (vr.reason || t.failedBadge)}
                        </Badge>
                      )}
                      <Button variant="outline" size="sm" onClick={() => verifyMutation.mutate(b.filename)}
                        disabled={verifyMutation.isPending}>
                        {verifyMutation.isPending
                          ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                        {t.verify}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDownload(b.filename)}>
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.download}
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => { setRestoreTarget(b); setConfirmText("") }}>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.restore}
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
              <AlertTriangle className="h-5 w-5" aria-hidden="true" /> {t.restoreTitle}
            </DialogTitle>
            <DialogDescription>
              {t.restoreDesc.replace("{filename}", restoreTarget?.filename ?? "")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="restore-confirm" className="text-sm font-medium">
              {t.typePrefix} <span className="font-mono font-semibold">RESTORE</span> {t.typeSuffix}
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
            <Button variant="outline" onClick={() => { setRestoreTarget(null); setConfirmText("") }}>{t.cancel}</Button>
            <Button
              variant="destructive"
              disabled={confirmText !== "RESTORE" || restoreMutation.isPending}
              onClick={() => restoreTarget && restoreMutation.mutate(restoreTarget.filename)}
            >
              {restoreMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
              {restoreMutation.isPending ? t.restoring : t.restoreNow}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
