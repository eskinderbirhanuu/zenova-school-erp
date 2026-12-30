"use client"

import { useState, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Upload, Download, CheckCircle, AlertCircle, FileSpreadsheet, ShieldCheck } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    excelPreviewInfo: "Excel file selected — preview available after import",
    csvHeaderRequired: "CSV must have header + at least 1 row",
    selectFile: "Select a file",
    validationComplete: "Validation complete",
    validationFailed: "Validation failed",
    importSuccessful: "Import successful",
    excelImportSuccessful: "Excel import successful",
    importFailed: "Import failed",
    invalidCsv: "Invalid CSV",
    importedFailed: "Imported {imported}, failed {failed}",
    rowsImported: "{count} imported",
    heading: "Import Students",
    backToStudents: "Back to Students",
    bulkImportFrom: "Bulk Import from {mode}",
    downloadTemplate: "Download {mode} Template",
    validating: "Validating...",
    validateFirst: "Validate first",
    importing: "Importing...",
    importAction: "Import",
    excelSelected: "Excel file selected: {name}",
    previewRows: "Preview ({count} rows):",
    wouldImport: "Would import",
    imported: "Imported",
    failed: "Failed",
    rowErrors: "Row-level errors:",
    downloadFailedRows: "Download failed rows",
    row: "Row",
    student: "Student",
    problem: "Problem",
    selectFileHint: "Select a CSV or Excel (.xlsx) file to import student records",
  },
  am: {
    excelPreviewInfo: "የExcel ፋይል ተመርጧል — ቅድመ እይታ ከማስገባት በኋላ ይገኛል",
    csvHeaderRequired: "CSV አርዕስት እና ቢያንስ 1 ረድፍ ሊኖረው ይገባል",
    selectFile: "ፋይል ይምረጡ",
    validationComplete: "ማረጋገጫ ተጠናቋል",
    validationFailed: "ማረጋገጫ አልተሳካም",
    importSuccessful: "ማስገባት ተሳክቷል",
    excelImportSuccessful: "የExcel ማስገባት ተሳክቷል",
    importFailed: "ማስገባት አልተሳካም",
    invalidCsv: "የተሳሳተ CSV",
    importedFailed: "የተገቡ {imported}፣ ያልተሳኩ {failed}",
    rowsImported: "{count} ተገብቷል",
    heading: "ተማሪዎችን አስገባ",
    backToStudents: "ወደ ተማሪዎች ተመለስ",
    bulkImportFrom: "ከ{mode} በጅምላ አስገባ",
    downloadTemplate: "የ{mode} አብነት አውርድ",
    validating: "በማረጋገጥ ላይ...",
    validateFirst: "መጀመሪያ አረጋግጥ",
    importing: "በማስገባት ላይ...",
    importAction: "አስገባ",
    excelSelected: "የExcel ፋይል ተመርጧል፡ {name}",
    previewRows: "ቅድመ እይታ ({count} ረድፎች)፦",
    wouldImport: "የሚገቡ",
    imported: "ተገብቷል",
    failed: "አልተሳኩም",
    rowErrors: "የረድፍ ደረጃ ስህተቶች፦",
    downloadFailedRows: "ያልተሳኩ ረድፎችን አውርድ",
    row: "ረድፍ",
    student: "ተማሪ",
    problem: "ችግር",
    selectFileHint: "የተማሪ መዝገቦችን ለማስገባት የCSV ወይም የExcel (.xlsx) ፋይል ይምረጡ",
  },
  om: {
    excelPreviewInfo: "Faayilii Excel filatameera — dursee ilaaluun erga galmeessee booda ni argama",
    csvHeaderRequired: "CSV mata-duree fi yoo xiqqaate sarara 1 qabaachuu qaba",
    selectFile: "Faayilii filadhaa",
    validationComplete: "Mirkaneessuun xumurameera",
    validationFailed: "Mirkaneessuun hin milkoofne",
    importSuccessful: "Galmeessuun milkaa'eera",
    excelImportSuccessful: "Galmeessuu Excel milkaa'eera",
    importFailed: "Galmeessuun hin milkoofne",
    invalidCsv: "CSV sirrii hin taane",
    importedFailed: "Galmaa'an {imported}, hin milkoofne {failed}",
    rowsImported: "{count} galmaa'an",
    heading: "Barattoota Galmeessi",
    backToStudents: "Gara Barattootaa Deebi'i",
    bulkImportFrom: "Baay'inaan {mode} irraa galmeessi",
    downloadTemplate: "Fakkeenya {mode} Buufadhu",
    validating: "Mirkaneessaa jira...",
    validateFirst: "Dursee mirkaneeffadhu",
    importing: "Galmeessaa jira...",
    importAction: "Galmeessi",
    excelSelected: "Faayilii Excel filatameera: {name}",
    previewRows: "Dursee ilaaluu (sarara {count}):",
    wouldImport: "Kan galma'an",
    imported: "Galmaa'an",
    failed: "Hin milkoofne",
    rowErrors: "Dogoggora sararaa:",
    downloadFailedRows: "Sararoota hin milkoofne buufadhu",
    row: "Sarara",
    student: "Barataa",
    problem: "Rakkoo",
    selectFileHint: "Galmee barattootaa galmeessuuf faayilii CSV yookaan Excel (.xlsx) filadhaa",
  },
  ti: {
    excelPreviewInfo: "ፋይል Excel ተመሪጹ — ቅድመ ትሕዝቶ ድሕሪ ምእታው ይርአ",
    csvHeaderRequired: "CSV ኣርእስቲን እንተወሓደ 1 መስመርን ክህልዎ ኣለዎ",
    selectFile: "ፋይል ምረጽ",
    validationComplete: "ምርግጋጽ ተዛዚሙ",
    validationFailed: "ምርግጋጽ ኣይተዓወተን",
    importSuccessful: "ምእታው ተዓዊቱ",
    excelImportSuccessful: "ምእታው Excel ተዓዊቱ",
    importFailed: "ምእታው ኣይተዓወተን",
    invalidCsv: "CSV ዘይቅኑዕ",
    importedFailed: "ተኣትዉ {imported}፡ ኣይተዓወቱን {failed}",
    rowsImported: "{count} ተኣትዉ",
    heading: "ተማሪዎች ኣእቱ",
    backToStudents: "ናብ ተማሪዎች ተመለስ",
    bulkImportFrom: "ካብ {mode} ብብዝሒ ኣእቱ",
    downloadTemplate: "ቅጽል {mode} ኣውርድ",
    validating: "የረጋግጽ ኣሎ...",
    validateFirst: "ቅድም ኣረጋግጽ",
    importing: "የኣቱ ኣሎ...",
    importAction: "ኣእቱ",
    excelSelected: "ፋይል Excel ተመሪጹ: {name}",
    previewRows: "ቅድመ ትሕዝቶ ({count} መስመራት):",
    wouldImport: "ዝኣቱ",
    imported: "ተኣትዩ",
    failed: "ኣይተዓወተን",
    rowErrors: "ናይ መስመር ጌጋታት:",
    downloadFailedRows: "ዘይተዓወቱ መስመራት ኣውርድ",
    row: "መስመር",
    student: "ተማሪ",
    problem: "ጸገም",
    selectFileHint: "ንምእታው መዝገባት ተማሪ ፋይል CSV ወይ Excel (.xlsx) ምረጽ",
  },
}

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { current += '"'; i++ } else { inQuotes = false }
      } else { current += ch }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ",") {
      result.push(current.trim())
      current = ""
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

export default function StudentImportPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<any[]>([])
  const [importing, setImporting] = useState(false)
  const [validating, setValidating] = useState(false)
  const [result, setResult] = useState<any>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [importMode, setImportMode] = useState<"csv" | "excel">("csv")

  const templateFields = ["first_name", "middle_name", "last_name", "gender", "date_of_birth", "nationality", "blood_group", "address", "emergency_contact", "stream", "medical_notes"]

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f)
    setResult(null)
    const isExcel = f.name.endsWith(".xlsx") || f.name.endsWith(".xls")
    setImportMode(isExcel ? "excel" : "csv")
    if (isExcel) {
      setPreview([{ info: t.excelPreviewInfo }])
      return
    }
    const reader = new FileReader()
    reader.onload = (evt) => {
      const text = evt.target?.result as string
      const lines = text.split("\n").filter(l => l.trim())
      if (lines.length < 2) { toast({ title: t.csvHeaderRequired, variant: "destructive" }); return }
      const headers = parseCsvLine(lines[0]).map(h => h.replace(/"/g, ""))
      const rows = lines.slice(1, 11).filter(l => l.trim()).map(line => {
        const vals = parseCsvLine(line)
        const row: Record<string, string> = {}
        headers.forEach((h, i) => { row[h] = vals[i] || "" })
        return row
      })
      setPreview(rows)
    }
    reader.readAsText(f)
  }

  const downloadTemplate = () => {
    api.get("/students/import-template", { responseType: "blob" }).then((res: any) => {
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement("a"); a.href = url; a.download = "student_import_template.xlsx"; a.click()
      URL.revokeObjectURL(url)
    }).catch(() => {
      const header = templateFields.join(",")
      const sample = "John,Abebe,Doe,Male,2010-01-15,Ethiopian,O+,Addis Ababa,+251911000000,natural,\"Asthma, allergic to penicillin\""
      const csv = [header, sample].join("\n")
      const blob = new Blob([csv], { type: "text/csv" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a"); a.href = url; a.download = "student_import_template.csv"; a.click()
      URL.revokeObjectURL(url)
    })
  }

  const doValidate = async () => {
    if (!file) { toast({ title: t.selectFile, variant: "destructive" }); return }
    setValidating(true)
    setResult(null)
    try {
      let res: any
      if (importMode === "excel") {
        const formData = new FormData()
        formData.append("file", file)
        res = await api.post("/students/import-excel?dry_run=true", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      } else {
        const text = await file.text()
        const lines = text.split("\n").filter(l => l.trim())
        const headers = parseCsvLine(lines[0]).map(h => h.replace(/"/g, ""))
        const rows = lines.slice(1).map(line => {
          const vals = parseCsvLine(line)
          const row: Record<string, any> = {}
          headers.forEach((h, i) => { row[h] = vals[i] || null })
          return row
        })
        res = await api.post("/students/bulk-import?dry_run=true", rows)
      }
      const d = res.data
      setResult({
        success: (d.would_create ?? 0) > 0 && (d.failed ?? 0) === 0,
        dryRun: true,
        message: d.message || t.validationComplete,
        count: d.would_create ?? 0,
        imported: d.would_create ?? 0,
        failed: d.failed ?? 0,
        errors: d.errors || [],
        errorDetails: d.error_details || [],
      })
    } catch (err: any) {
      setResult({ success: false, message: err.response?.data?.detail || t.validationFailed })
    }
    setValidating(false)
  }

  const doImport = async () => {
    if (!file) { toast({ title: t.selectFile, variant: "destructive" }); return }
    setImporting(true)
    setResult(null)

    if (importMode === "excel") {
      const formData = new FormData()
      formData.append("file", file)
      try {
        const res = await api.post("/students/import-excel", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        })
        setResult({ success: true, message: res.data.message || t.importSuccessful, count: res.data.count, imported: res.data.imported, failed: res.data.failed, errors: res.data.errors || [], errorDetails: res.data.error_details || [] })
        toast({ title: res.data.failed ? t.importedFailed.replace("{imported}", String(res.data.imported)).replace("{failed}", String(res.data.failed)) : t.excelImportSuccessful, variant: res.data.failed ? "destructive" : "default" })
      } catch (err: any) {
        setResult({ success: false, message: err.response?.data?.detail || t.importFailed })
        toast({ title: t.importFailed, variant: "destructive" })
      }
      setImporting(false)
      return
    }

    const reader = new FileReader()
    reader.onload = async (evt) => {
      const text = evt.target?.result as string
      const lines = text.split("\n").filter(l => l.trim())
      if (lines.length < 2) { toast({ title: t.invalidCsv, variant: "destructive" }); setImporting(false); return }
      const headers = parseCsvLine(lines[0]).map(h => h.replace(/"/g, ""))
      const rows = lines.slice(1).map(line => {
        const vals = parseCsvLine(line)
        const row: Record<string, any> = {}
        headers.forEach((h, i) => { row[h] = vals[i] || null })
        return row
      })
      try {
        const res = await api.post("/students/bulk-import", rows)
        setResult({ success: true, message: res.data.message || t.rowsImported.replace("{count}", String(rows.length)), count: res.data.count || rows.length, imported: res.data.imported, failed: res.data.failed, errors: res.data.errors || [], errorDetails: res.data.error_details || [] })
        toast({ title: res.data.failed ? t.importedFailed.replace("{imported}", String(res.data.imported)).replace("{failed}", String(res.data.failed)) : t.importSuccessful, variant: res.data.failed ? "destructive" : "default" })
      } catch (err: any) {
        setResult({ success: false, message: err.response?.data?.detail || t.importFailed })
        toast({ title: t.importFailed, variant: "destructive" })
      }
      setImporting(false)
    }
    reader.readAsText(file)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">{t.heading}</h1>
        <Link href="/registrar/students"><Button variant="outline" size="sm">{t.backToStudents}</Button></Link>
      </div>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t.bulkImportFrom.replace("{mode}", importMode === "excel" ? "Excel" : "CSV")}</CardTitle>
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="mr-2 h-4 w-4" />{t.downloadTemplate.replace("{mode}", importMode === "excel" ? "Excel" : "CSV")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleFile} className="text-sm" />
            <Button variant="outline" onClick={doValidate} disabled={!file || validating || importing}>
              <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />{validating ? t.validating : t.validateFirst}
            </Button>
            <Button onClick={doImport} disabled={!file || importing}>
              <Upload className="mr-2 h-4 w-4" aria-hidden="true" />{importing ? t.importing : t.importAction}
            </Button>
          </div>
          {file && importMode === "excel" && (
            <div className="flex items-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/10 p-4">
              <FileSpreadsheet className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span className="text-sm">{t.excelSelected.replace("{name}", file.name)}</span>
            </div>
          )}
          {preview.length > 0 && importMode === "csv" && (
            <div>
              <p className="text-sm text-muted-foreground mb-2">{t.previewRows.replace("{count}", String(preview.length))}</p>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted/50 text-left text-muted-foreground">
                      {Object.keys(preview[0]).map((h: any) => <th key={h} className="p-2 font-medium text-xs">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((row, i) => (
                      <tr key={i} className="border-t last:border-0">
                        {Object.values(row).map((v: any, j) => <td key={j} className="p-2 text-xs">{v}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {result && (
            <div className="space-y-3">
              <div className={`flex items-center gap-2 rounded-lg border p-4 ${result.success ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800" : "bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-800"}`}>
                {result.success ? <CheckCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" /> : <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />}
                <span className="text-sm">{result.message}</span>
              </div>
              {result.success && (result.failed > 0 || result.imported > 0) && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                    <p className="text-xs text-muted-foreground">{result.dryRun ? t.wouldImport : t.imported}</p>
                    <p className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">{result.imported ?? result.count ?? 0}</p>
                  </div>
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950/40">
                    <p className="text-xs text-muted-foreground">{t.failed}</p>
                    <p className="text-2xl font-semibold text-red-700 dark:text-red-400 tabular-nums">{result.failed ?? 0}</p>
                  </div>
                </div>
              )}
              {result.errors?.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium">{t.rowErrors}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const details = result.errorDetails?.length
                          ? result.errorDetails
                          : result.errors.map((e: string, i: number) => ({ row: i + 1, error: e }))
                        const header = "row,student_id,first_name,last_name,error"
                        const lines = details.map((d: any) => [
                          d.row ?? "", d.student_id ?? "", d.first_name ?? "", d.last_name ?? "",
                          String(d.error ?? "").replace(/"/g, '""'),
                        ].map(v => /[",\n]/.test(String(v)) ? `"${v}"` : v).join(","))
                        const blob = new Blob(["\ufeff" + header + "\n" + lines.join("\n")], { type: "text/csv;charset=utf-8" })
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement("a"); a.href = url; a.download = "failed_rows.csv"; a.click()
                        URL.revokeObjectURL(url)
                      }}
                    >
                      <Download className="mr-2 h-4 w-4" /> {t.downloadFailedRows}
                    </Button>
                  </div>
                  <div className="max-h-64 overflow-y-auto rounded-lg border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-muted/50 text-left text-muted-foreground">
                          <th className="p-2 font-medium text-xs">{t.row}</th>
                          <th className="p-2 font-medium text-xs">{t.student}</th>
                          <th className="p-2 font-medium text-xs">{t.problem}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(result.errorDetails?.length ? result.errorDetails : result.errors.map((e: string, i: number) => ({ row: i + 1, error: e }))).map((d: any, i: number) => (
                          <tr key={i} className="border-t last:border-0">
                            <td className="p-2 text-xs font-medium">{d.row ?? i + 1}</td>
                            <td className="p-2 text-xs">{[d.first_name, d.last_name].filter(Boolean).join(" ") || d.student_id || "—"}</td>
                            <td className="p-2 text-xs text-red-700">{d.error}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
          {!preview.length && !result && (
            <p className="text-sm text-muted-foreground py-4 text-center">{t.selectFileHint}</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
