"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { qrService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { QrCode, Download, Copy, Check } from "lucide-react"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "QR Code Generation",
    description: "Create student QR identity codes in batch — one per student, reused if one already exists.",
    downloadCsv: "Download CSV",
    batchGenerate: "Batch Generate",
    studentIds: "Student IDs (one per line)",
    generating: "Generating...",
    generate: "Generate QR Codes",
    qrCodes: "QR Codes",
    generated: "generated",
    reused: "reused",
    failed: "failed",
    student: "Student",
    status: "Status",
    actions: "Actions",
    existingReused: "Existing QR reused",
    isNew: "New",
    noQr: "No QR codes yet",
    noQrDesc: "Enter student IDs above (one per line, e.g. STU-2026-00001) and click Generate QR Codes.",
    enterId: "Enter at least one student ID",
    readyFailed: "{n} QR code(s) ready, {f} failed",
    genSummary: "{g} generated, {r} reused",
    genFailed: "Generation failed",
    checkIds: "Check student IDs",
    copyFailed: "Copy failed",
  },
  am: {
    title: "የQR ኮድ ማመንጨት",
    description: "በቡድን የተማሪ QR የማንነት ኮዶችን ይፍጠሩ — ለእያንዳንዱ ተማሪ አንድ፣ አስቀድሞ ካለ እንደገና ጥቅም ላይ ይውላል።",
    downloadCsv: "CSV አውርድ",
    batchGenerate: "በቡድን ፍጠር",
    studentIds: "የተማሪ መለያዎች (በአንድ መስመር አንድ)",
    generating: "በማመንጨት ላይ...",
    generate: "QR ኮዶችን ፍጠር",
    qrCodes: "QR ኮዶች",
    generated: "ተፈጥሯል",
    reused: "እንደገና ጥቅም ላይ ውሏል",
    failed: "አልተሳካም",
    student: "ተማሪ",
    status: "ሁኔታ",
    actions: "ተግባራት",
    existingReused: "ያለው QR እንደገና ጥቅም ላይ ውሏል",
    isNew: "አዲስ",
    noQr: "እስካሁን QR ኮድ የለም",
    noQrDesc: "ከላይ የተማሪ መለያዎችን ያስገቡ (በአንድ መስመር አንድ፣ ለምሳሌ STU-2026-00001) እና QR ኮዶችን ፍጠር ይጫኑ።",
    enterId: "ቢያንስ አንድ የተማሪ መለያ ያስገቡ",
    readyFailed: "{n} የQR ኮድ(ዎች) ዝግጁ ናቸው፣ {f} አልተሳካም",
    genSummary: "{g} ተፈጥሯል፣ {r} እንደገና ጥቅም ላይ ውሏል",
    genFailed: "ማመንጨት አልተሳካም",
    checkIds: "የተማሪ መለያዎችን ያረጋግጡ",
    copyFailed: "መቅዳት አልተሳካም",
  },
  om: {
    title: "Qo'icha Koodii QR",
    description: "Koodii eenyummaa QR barattootaa kunuunsiin uumi — tokko tokkoof tokko, yoo duraan jiraate deebi'ee fayyadama.",
    downloadCsv: "CSV Buufadhu",
    batchGenerate: "Kunuunsiin Uumi",
    studentIds: "Eenyummaa Barattootaa (tokko tokko sarara tokko)",
    generating: "Uumaa jira...",
    generate: "Koodii QR Uumi",
    qrCodes: "Koodii QR",
    generated: "uumame",
    reused: "deebi'ee fayyadame",
    failed: "hin milkoofne",
    student: "Barataa",
    status: "Haala",
    actions: "Gochaalee",
    existingReused: "QR jiru deebi'ee fayyadame",
    isNew: "Haaraa",
    noQr: "Ammaaf koodii QR hin jiru",
    noQrDesc: "Eenyummaa barattootaa armaan olitti galchaa (tokko tokko sarara tokko, fkn STU-2026-00001) Koodii QR Uumi cuqaasaa.",
    enterId: "Yoo xiqqaate eenyummaa barataa tokko galchi",
    readyFailed: "Koodiin QR {n} qophii, {f} hin milkoofne",
    genSummary: "{g} uumame, {r} deebi'ee fayyadame",
    genFailed: "Uumuun hin milkoofne",
    checkIds: "Eenyummaa barattootaa ilaali",
    copyFailed: "Waraabbii hin milkoofne",
  },
  ti: {
    title: "QR ኮድ ምፍጣር",
    description: "ናይ ተማሪ QR መለያ ኮዶች ብዕዳን ፍጠር — ንነፍሲ ወከፍ ተማሪ ሓደ፡ ኮድ ስለዝነበረ ደጊምካ ይጥቀም።",
    downloadCsv: "CSV ኣውርድ",
    batchGenerate: "ብዕዳን ፍጠር",
    studentIds: "መለያታት ተማሪ (ንነፍሲ ወከፍ ሓደ መስመር)",
    generating: "ይፈጥር ኣሎ...",
    generate: "QR ኮዶች ፍጠር",
    qrCodes: "QR ኮዶች",
    generated: "ተፈጢሩ",
    reused: "ደጊሙ ተጠቒሙ",
    failed: "ኣይተዓወተን",
    student: "ተማሪ",
    status: "ኩነታት",
    actions: "ተግባራት",
    existingReused: "ዝነበረ QR ደጊሙ ተጠቒሙ",
    isNew: "ሓድሽ",
    noQr: "ክሳብ ሕጂ QR ኮድ የለን",
    noQrDesc: "ኣብ ላዕሊ መለያታት ተማሪ ኣእቱ (ንነፍሲ ወከፍ ሓደ መስመር፡ ንኣብነት STU-2026-00001) እሞ 'QR ኮዶች ፍጠር' ጠውቕ።",
    enterId: "እንተወሓደ ሓደ መለያ ተማሪ ኣእቱ",
    readyFailed: "{n} QR ኮድ(ታት) ተዳሒሩ፡ {f} ኣይተዓወተን",
    genSummary: "{g} ተፈጢሩ፡ {r} ደጊሙ ተጠቒሙ",
    genFailed: "ምፍጣር ኣይተዓወተን",
    checkIds: "መለያታት ተማሪ ተመልከት",
    copyFailed: "ምቕዳሕ ኣይተዓወተን",
  },
}

export default function QRPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [studentIds, setStudentIds] = useState("")
  const [qrCodes, setQrCodes] = useState<any[]>([])
  const [summary, setSummary] = useState<{ generated: number; reused: number; failed: number } | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const generateAll = async () => {
    const ids = studentIds.split("\n").map(s => s.trim()).filter(Boolean)
    if (ids.length === 0) { toast({ title: t.enterId, variant: "destructive" }); return }
    setGenerating(true)
    try {
      const res = await qrService.generateBatch({ student_ids: ids })
      const data = res.data?.results || []
      setQrCodes(data)
      setSummary({ generated: res.data.generated, reused: res.data.reused, failed: res.data.failed })
      if (res.data.failed > 0) {
        toast({ title: t.readyFailed.replace("{n}", String(res.data.generated + res.data.reused)).replace("{f}", String(res.data.failed)), variant: "destructive" })
      } else {
        toast({ title: t.genSummary.replace("{g}", String(res.data.generated)).replace("{r}", String(res.data.reused)) })
      }
    } catch (err: any) {
      toast({ title: t.genFailed, description: err.response?.data?.detail || t.checkIds, variant: "destructive" })
    }
    setGenerating(false)
  }

  const copyUuid = async (uuid: string) => {
    try {
      await navigator.clipboard.writeText(uuid)
      setCopiedId(uuid)
      setTimeout(() => setCopiedId(null), 2000)
    } catch { toast({ title: t.copyFailed, variant: "destructive" }) }
  }

  const downloadAll = () => {
    if (qrCodes.length === 0) return
    const lines = qrCodes.map((q: any) => `${q.student_id || q.student_name || ""},${q.uuid}`).join("\n")
    const blob = new Blob(["student_id,uuid\n" + lines], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a"); a.href = url; a.download = "qr_codes.csv"; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title={t.title}
          description={t.description}
        />
        {qrCodes.length > 0 && (
          <Button variant="outline" onClick={downloadAll}><Download className="mr-2 h-4 w-4" />{t.downloadCsv}</Button>
        )}
      </div>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><QrCode className="h-5 w-5" /> {t.batchGenerate}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">{t.studentIds}</label>
            <textarea value={studentIds} onChange={e => setStudentIds(e.target.value)}
              placeholder="STU-001&#10;STU-002&#10;STU-003"
              className="flex h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" />
          </div>
          <Button onClick={generateAll} disabled={generating}>
            <QrCode className="mr-2 h-4 w-4" />{generating ? t.generating : t.generate}
          </Button>
        </CardContent>
      </Card>
      {qrCodes.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t.qrCodes} ({qrCodes.length})</CardTitle>
              {summary && (
                <p className="text-sm text-muted-foreground">
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{summary.generated} {t.generated}</span>
                  {" · "}
                  <span className="text-blue-600 dark:text-blue-400 font-medium">{summary.reused} {t.reused}</span>
                  {summary.failed > 0 && (
                    <>
                      {" · "}
                      <span className="text-red-600 dark:text-red-400 font-medium">{summary.failed} {t.failed}</span>
                    </>
                  )}
                </p>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 font-medium">{t.student}</th>
                  <th className="pb-3 font-medium">UUID</th>
                  <th className="pb-3 font-medium">{t.status}</th>
                  <th className="pb-3 font-medium">{t.actions}</th>
                </tr>
              </thead>
              <tbody>
                {qrCodes.map((q: any, i: number) => (
                  <tr key={q.uuid || `row-${i}`} className="border-b last:border-0">
                    <td className="py-3">{q.student_id || `#${i + 1}`}</td>
                    <td className="py-3 font-mono text-xs">{q.uuid || "—"}</td>
                    <td className="py-3">
                      {q.error ? (
                        <span className="text-xs text-red-700">{q.error}</span>
                      ) : q.reused ? (
                        <span className="text-xs text-blue-700">{t.existingReused}</span>
                      ) : (
                        <span className="text-xs text-green-700">{t.isNew}</span>
                      )}
                    </td>
                    <td className="py-3">
                      {q.uuid && (
                        <Button variant="ghost" size="sm" onClick={() => copyUuid(q.uuid)}>
                          {copiedId === q.uuid ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
      {qrCodes.length === 0 && (
        <EmptyState
          title={t.noQr}
          description={t.noQrDesc}
        />
      )}
    </div>
  )
}
