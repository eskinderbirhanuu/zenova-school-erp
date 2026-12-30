"use client"

import { useState, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/ui/page-header"
import { nfcV2Service } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Upload, CheckCircle, XCircle, Download, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Bulk Card Assignment",
    subheading: "Assign multiple NFC cards at once via CSV upload",
    noValidRows: "No valid rows",
    csvColumnsNeeded: "CSV needs card_type,reference_id,card_uid columns",
    assigned: "Assigned {count} cards",
    failed: "Bulk assign failed",
    uploadCsv: "Upload CSV",
    columnsDesc: "Columns: card_type, reference_id, card_uid, card_tier (optional)",
    uploadCsvFile: "Upload CSV File",
    fieldType: "card_type: student | staff | parent | employee",
    fieldReference: "reference_id: UUID of the person in the system",
    fieldUid: "card_uid: NFC card UID (e.g., 04:A7:12:9C:B1)",
    fieldTier: "card_tier: standard (default) | premium",
    assigning: "Assigning...",
    assignCards: "Assign {count} Cards",
    results: "Results",
    resultsDesc: "Assignment results will appear here",
    uploadAndClick: "Upload a CSV and click assign",
    success: "Success",
    failedCount: "Failed",
    errors: "Errors:",
    rowError: "Row {row}: {reason}",
  },
  am: {
    heading: "የካርድ ብዛት ምደባ",
    subheading: "በCSV ማስገባት ብዙ NFC ካርዶችን በአንድ ጊዜ ይመድቡ",
    noValidRows: "ትክክለኛ ረድፎች የሉም",
    csvColumnsNeeded: "CSV የcard_type፣ reference_id፣ card_uid አምዶችን ይፈልጋል",
    assigned: "{count} ካርዶች ተመድበዋል",
    failed: "የብዛት ምደባ አልተሳካም",
    uploadCsv: "CSV ስቀል",
    columnsDesc: "አምዶች፦ card_type፣ reference_id፣ card_uid፣ card_tier (አማራጭ)",
    uploadCsvFile: "የCSV ፋይል ስቀል",
    fieldType: "card_type: student | staff | parent | employee",
    fieldReference: "reference_id: የሰውየው UUID በስርዓቱ ውስጥ",
    fieldUid: "card_uid: የNFC ካርድ UID (ለምሳሌ 04:A7:12:9C:B1)",
    fieldTier: "card_tier: standard (ነባሪ) | premium",
    assigning: "በመመደብ ላይ...",
    assignCards: "{count} ካርዶችን መድብ",
    results: "ውጤቶች",
    resultsDesc: "የምደባ ውጤቶች እዚህ ይታያሉ",
    uploadAndClick: "CSV ስቀልና መድብን ጠቅ ያድርጉ",
    success: "ተሳክቷል",
    failedCount: "አልተሳካም",
    errors: "ስህተቶች፦",
    rowError: "ረድፍ {row}: {reason}",
  },
  om: {
    heading: "Ramaddii Kaardii Baay'ee",
    subheading: "Kaardiiwwan NFC hedduu CSV ol-fe'uun al tokko ramadi",
    noValidRows: "Tarreewwan sirrii hin jiran",
    csvColumnsNeeded: "CSVn utubaa card_type,reference_id,card_uid barbaada",
    assigned: "Kaardiiwwan {count} ramadamanii jiru",
    failed: "Ramaddiin baay'ee hin milkoofne",
    uploadCsv: "CSV Olfe'i",
    columnsDesc: "Utubaa: card_type, reference_id, card_uid, card_tier (filannoo)",
    uploadCsvFile: "Faayilii CSV Olfe'i",
    fieldType: "card_type: student | staff | parent | employee",
    fieldReference: "reference_id: UUID nama sirna keessa jiruu",
    fieldUid: "card_uid: UID kaardii NFC (fkn., 04:A7:12:9C:B1)",
    fieldTier: "card_tier: standard (durtii) | premium",
    assigning: "Ramaddaa jira...",
    assignCards: "Kaardiiwwan {count} Ramadi",
    results: "Bu'aa",
    resultsDesc: "Bu'aan ramaddii asitti mul'ata",
    uploadAndClick: "CSV olfe'iitii ramadi cuqaasi",
    success: "Milkaa'eera",
    failedCount: "Hin milkoofne",
    errors: "Dogongoroota:",
    rowError: "Tarree {row}: {reason}",
  },
  ti: {
    heading: "ብዝሒ ናይ ካርድ ምድባብ",
    subheading: "ብCSV ምስቃል ብዙሓት ካርዳት NFC ብሓደ ግዜ መድብ",
    noValidRows: "ቅኑዓት ረድፍታት የለዉን",
    csvColumnsNeeded: "CSV ኣምዳት card_type,reference_id,card_uid የድልዮ",
    assigned: "{count} ካርዳት ተመዲበን",
    failed: "ብዝሒ ምድባብ ኣይሰለጠን",
    uploadCsv: "CSV ስቀል",
    columnsDesc: "ኣምዳት፦ card_type, reference_id, card_uid, card_tier (ኣማራጺ)",
    uploadCsvFile: "ፋይል CSV ስቀል",
    fieldType: "card_type: student | staff | parent | employee",
    fieldReference: "reference_id: UUID ናይቲ ሰብ ኣብ ስርዓት",
    fieldUid: "card_uid: UID ናይ ካርድ NFC (ኣብነት፦ 04:A7:12:9C:B1)",
    fieldTier: "card_tier: standard (ነባሪ) | premium",
    assigning: "ኣብ ምድባብ ኣሎ...",
    assignCards: "{count} ካርዳት መድብ",
    results: "ውጽኢታት",
    resultsDesc: "ውጽኢታት ምድባብ ኣብዚ ክርአ እዩ",
    uploadAndClick: "CSV ስቀልን መድብ ጠውቕን",
    success: "ተዓወተ",
    failedCount: "ኣይሰለጠን",
    errors: "ጌጋታት፦",
    rowError: "ረድፍ {row}: {reason}",
  },
}

export default function BulkAssignPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [csvText, setCsvText] = useState("")
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState<any>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => setCsvText(ev.target?.result as string || "")
    reader.readAsText(file)
  }

  const parseCsv = (text: string): any[] => {
    const lines = text.trim().split("\n")
    if (lines.length < 2) return []
    const headers = lines[0].split(",").map(h => h.trim())
    const items: any[] = []
    for (let i = 1; i < lines.length; i++) {
      const vals = lines[i].split(",").map(v => v.trim())
      if (vals.length < 3) continue
      const item: any = {}
      headers.forEach((h, idx) => { if (vals[idx]) item[h] = vals[idx] })
      if (item.card_type && item.reference_id && item.card_uid) {
        items.push(item)
      }
    }
    return items
  }

  const doBulkAssign = async () => {
    const items = parseCsv(csvText)
    if (items.length === 0) {
      toast({ title: t.noValidRows, description: t.csvColumnsNeeded, variant: "destructive" })
      return
    }
    setProcessing(true)
    setResult(null)
    try {
      const res = await nfcV2Service.bulkAssign(items)
      setResult(res.data)
      toast({ title: t.assigned.replace("{count}", String((res.data as any).success_count)) })
    } catch (err: any) {
      toast({ title: t.failed, description: err.response?.data?.detail || err.message, variant: "destructive" })
    }
    setProcessing(false)
  }

  const sampleCsv = `card_type,reference_id,card_uid,card_tier
student,stu-uuid-1,04:A7:12:9C:B1,standard
employee,emp-uuid-2,04:A7:12:9C:B2,premium
staff,staff-uuid-3,04:A7:12:9C:B3,standard`

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.heading}
        description={t.subheading}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" /> {t.uploadCsv}
            </CardTitle>
            <CardDescription>{t.columnsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
              <Button variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()}>
                <Download className="h-4 w-4 mr-2" /> {t.uploadCsvFile}
              </Button>
            </div>

            <textarea
              value={csvText}
              onChange={e => setCsvText(e.target.value)}
              placeholder={sampleCsv}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs font-mono h-48 resize-y"
            />

            <div className="text-xs text-muted-foreground space-y-1">
              <p>{t.fieldType}</p>
              <p>{t.fieldReference}</p>
              <p>{t.fieldUid}</p>
              <p>{t.fieldTier}</p>
            </div>

            <Button onClick={doBulkAssign} disabled={processing} className="w-full">
              {processing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              {processing ? t.assigning : t.assignCards.replace("{count}", String(parseCsv(csvText).length))}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {result ? <CheckCircle className="h-5 w-5 text-green-600" /> : <XCircle className="h-5 w-5" />}
              {t.results}
            </CardTitle>
            <CardDescription>{t.resultsDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {!result ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Upload className="h-12 w-12 mb-4 opacity-30" />
                <p className="text-sm">{t.uploadAndClick}</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-4">
                  <div className="flex-1 rounded-lg border border-green-200 bg-green-50 p-3 text-center">
                    <p className="text-2xl font-bold text-green-700">{result.success_count}</p>
                    <p className="text-xs text-green-600">{t.success}</p>
                  </div>
                  <div className="flex-1 rounded-lg border border-red-200 bg-red-50 p-3 text-center">
                    <p className="text-2xl font-bold text-red-700">{result.failure_count}</p>
                    <p className="text-xs text-red-600">{t.failedCount}</p>
                  </div>
                </div>

                {result.errors?.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{t.errors}</p>
                    {result.errors.map((err: any, i: number) => (
                      <Badge key={i} variant="outline" className="block text-left text-xs font-normal p-2 border-red-200 bg-red-50">
                        {t.rowError.replace("{row}", String(err.row)).replace("{reason}", String(err.reason))}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
