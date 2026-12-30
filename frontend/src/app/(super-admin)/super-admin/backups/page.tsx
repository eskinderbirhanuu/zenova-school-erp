"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { useApiQuery, useApiMutation } from "@/hooks/use-api"
import api from "@/services/api"
import { useToast } from "@/hooks/use-toast"
import { getApiUrl } from "@/lib/runtime-config"
import { pick, useLang } from "@/lib/i18n"
import { Loader2, HardDrive, Download, Trash2, Database } from "lucide-react"
import { KPICard } from "@/components/ui/kpi-card"
import { timeAgo } from "@/lib/time-ago"

const COPY = {
  en: {
    title: "Backup Manager", description: "Create, download, and manage database backups",
    creating: "Creating...", createBackup: "Create Backup",
    created: "Backup created", createFailed: "Backup failed",
    deleted: "Backup deleted", deleteFailed: "Delete failed",
    totalBackups: "Total Backups", latestBackup: "Latest Backup", latestSize: "Latest Size",
    history: "Backup History", historyDesc: "All database backups sorted by creation date",
    empty: 'No backups yet. Click "{action}" to start.',
    filename: "Filename", size: "Size", created_at: "Created", actions: "Actions",
    download: "Download", delete: "Delete", deleteAria: "Delete {name}",
    confirmTitle: "Delete backup?",
    confirmBefore: "This permanently deletes", confirmAfter: "from the server. It cannot be recovered — download a copy first if you might need it.",
    confirmLabel: "Delete backup",
  },
  am: {
    title: "የምትኬ አስተዳደር", description: "የውሂብ ጎታ ምትኬዎችን ፍጠር፣ አውርድ እና አስተዳድር",
    creating: "በመፍጠር ላይ...", createBackup: "ምትኬ ፍጠር",
    created: "ምትኬ ተፈጥሯል", createFailed: "ምትኬ መፍጠር አልተሳካም",
    deleted: "ምትኬ ተሰርዟል", deleteFailed: "መሰረዝ አልተሳካም",
    totalBackups: "ጠቅላላ ምትኬዎች", latestBackup: "የቅርብ ጊዜ ምትኬ", latestSize: "የቅርብ ጊዜ መጠን",
    history: "የምትኬ ታሪክ", historyDesc: "ሁሉም የውሂብ ጎታ ምትኬዎች በፍጠራ ቀን ተደራጅተው",
    empty: 'እስካሁን ምትኬ የለም። ለመጀመር "{action}" ን ጠቅ ያድርጉ።',
    filename: "የፋይል ስም", size: "መጠን", created_at: "የተፈጠረበት", actions: "እርምጃዎች",
    download: "አውርድ", delete: "አጥፋ", deleteAria: "{name} ን አጥፋ",
    confirmTitle: "ምትኬውን ልሰርዝ?",
    confirmBefore: "ይህ ከአገልጋዩ ላይ", confirmAfter: "ን በቋሚነት ይሰርዛል። መመለስ አይቻልም — ካስፈለገዎ ቅድሚያ ኮፒ ያውርዱ።",
    confirmLabel: "ምትኬ ሰርዝ",
  },
  om: {
    title: "Bulchaa Kuusaa Dabalataa", description: "Kuusaa dabalataa database uumi, buufadhu, fi bulchi",
    creating: "Uumaa jira...", createBackup: "Kuusaa Dabalataa Uumi",
    created: "Kuusaan dabalataa uumameera", createFailed: "Kuusaa dabalataa uumuu hin dandeenye",
    deleted: "Kuusaan dabalataa balleeffameera", deleteFailed: "Balleessuu hin dandeenye",
    totalBackups: "Kuusaawwan Dabalataa Waliigalaa", latestBackup: "Kuusaa Dabalataa Dhihoo", latestSize: "Hammamtaa Dhihoo",
    history: "Seenaa Kuusaa Dabalataa", historyDesc: "Kuusaa dabalataa database hunda guyyaa uumamunin tarteeffaman",
    empty: 'Ammaaf kuusaan dabalataa hin jiru. Jalqabuuf "{action}" tuqi.',
    filename: "Maqaa Faayilii", size: "Hammamtaa", created_at: "Uumame", actions: "Gochaawwan",
    download: "Buufadhu", delete: "Balleessi", deleteAria: "{name} balleessi",
    confirmTitle: "Kuusaa dabalataa balleessuu?",
    confirmBefore: "Kun server irraa", confirmAfter: "balleessa. Deebi'ee fidachuu hin danda'amu — yoo barbaachisu dura koppii buufadhu.",
    confirmLabel: "Kuusaa dabalataa balleessi",
  },
  ti: {
    title: "ኣማሓዳሪ ቅዳሕ", description: "ናይ ዳታቤዝ ቅዳሓት ፍጠር፣ ኣውርድ እና ኣማሓድር",
    creating: "ይፈጥር ኣሎ...", createBackup: "ቅዳሕ ፍጠር",
    created: "ቅዳሕ ተፈጢሩ", createFailed: "ቅዳሕ ምፍጣር ኣይተኻእለን",
    deleted: "ቅዳሕ ተሰሪዙ", deleteFailed: "ምስራዝ ኣይተኻእለን",
    totalBackups: "ጠቅላላ ቅዳሓት", latestBackup: "ናይ መወዳእታ ቅዳሕ", latestSize: "ናይ መወዳእታ ዓቐን",
    history: "ታሪኽ ቅዳሓት", historyDesc: "ኩሎም ናይ ዳታቤዝ ቅዳሓት ብዕለት ምፍጣር ተደሪዞም",
    empty: 'ክሳብ ሕጂ ቅዳሕ የለን። ንምጅማር "{action}" ጠውቕ።',
    filename: "ስም ፋይል", size: "ዓቐን", created_at: "ተፈጢሩ", actions: "ተግባራት",
    download: "ኣውርድ", delete: "ስረዝ", deleteAria: "{name} ስረዝ",
    confirmTitle: "ቅዳሕ ይስረዝ?",
    confirmBefore: "እዚ ንዘለኣለም ይስርዝ", confirmAfter: "ካብ ኣገልጋይ። ክመልስ ኣይክኣልን — እንተደሊኻዮ ቅድሚያ ቅዳሕ ኣውርድ።",
    confirmLabel: "ቅዳሕ ስረዝ",
  },
}

export default function SuperAdminBackups() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { toast } = useToast()
  const { data, isLoading, refetch } = useApiQuery(["backups"], () => api.get("/backups"))
  const backups = (data as any)?.backups || []

  const createMutation = useApiMutation(() => api.post("/backups"), {
    onSuccess: () => { toast({ title: t.created }); refetch() },
    onError: () => toast({ title: t.createFailed, variant: "destructive" }),
  })

  const deleteMutation = useApiMutation((filename: string) => api.delete(`/backups/${encodeURIComponent(filename)}`), {
    onSuccess: () => { toast({ title: t.deleted }); refetch() },
    onError: () => toast({ title: t.deleteFailed, variant: "destructive" }),
  })

  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  const handleCreate = () => createMutation.mutate()
  // ZEN-012: a backup is deleted only after the operator confirms which file.
  const handleDelete = (filename: string) => setPendingDelete(filename)

  const handleDownload = (filename: string) => {
    const a = document.createElement("a")
    a.href = `${getApiUrl()}/backups/${encodeURIComponent(filename)}/download`
    a.download = filename
    a.click()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          <Button onClick={handleCreate} disabled={createMutation.isPending}>
            {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <HardDrive className="h-4 w-4" />}
            {createMutation.isPending ? t.creating : t.createBackup}
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <KPICard title={t.totalBackups} value={backups.length} icon={HardDrive} />
        <KPICard title={t.latestBackup} value={timeAgo(backups[0]?.created_at)} icon={Download} iconColor="text-emerald-600" />
        <KPICard title={t.latestSize} value={backups[0]?.size_display || "—"} icon={Database} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="h-4 w-4 text-primary" /> {t.history}
          </CardTitle>
          <CardDescription>{t.historyDesc}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center p-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : backups.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">{t.empty.replace("{action}", t.createBackup)}</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="p-4 font-medium">{t.filename}</th>
                  <th className="p-4 font-medium">{t.size}</th>
                  <th className="p-4 font-medium">{t.created_at}</th>
                  <th className="p-4 font-medium w-24">{t.actions}</th>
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
                        <Button size="sm" variant="ghost" onClick={() => handleDownload(b.filename)} title={t.download}>
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDelete(b.filename)} title={t.delete} aria-label={t.deleteAria.replace("{name}", b.filename)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => { if (!open) setPendingDelete(null) }}
        title={t.confirmTitle}
        description={
          <>
            {t.confirmBefore} <span className="font-mono">{pendingDelete}</span> {t.confirmAfter}
          </>
        }
        confirmLabel={t.confirmLabel}
        variant="destructive"
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete)
          setPendingDelete(null)
        }}
      />
    </div>
  )
}
