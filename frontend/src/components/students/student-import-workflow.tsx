"use client"

import { useMemo, useRef, useState } from "react"
import { AlertCircle, CheckCircle, Download, FileSpreadsheet, Loader2, RotateCw, Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"
import api from "@/services/api"

const COPY = {
  en: {
    heading: "Import students",
    subheading: "Validate a CSV or Excel file before creating student records.",
    downloadTemplate: "Download blank template",
    chooseTitle: "Choose an import file",
    chooseDesc: "CSV and .xlsx files up to 10 MB. The blank template lists accepted fields and contains no sample student data.",
    chooseFileAria: "Choose student import file",
    reading: "Reading and validating rows…",
    reviewTitle: "Review before import",
    reviewStats: "{total} total rows · {valid} valid · {failed} with errors · {dup} duplicates · {removed} removed",
    revalidate: "Revalidate edits",
    reviewImport: "Review and import valid rows",
    revalidateWarning: "Revalidate edited rows before import.",
    sourceRow: "Source row {number}",
    errorsForRow: "Errors for row {number}",
    noRowsLeft: "No rows remain to import. {count} row(s) were skipped; select another file to start over.",
    rowFieldAria: "Row {row} {field}",
    removeRow: "Remove row",
    importSummary: "Import summary",
    totalRows: "Total rows",
    imported: "Imported",
    failed: "Failed",
    duplicates: "Duplicates",
    skipped: "Skipped",
    importRowErrors: "Import row errors",
    rowLabel: "Row",
    confirmTitle: "Confirm student import",
    confirmDescOne: "Create {count} new student record? Existing records will not be overwritten. The server will validate all rows again before saving.",
    confirmDescMany: "Create {count} new student records? Existing records will not be overwritten. The server will validate all rows again before saving.",
    cancel: "Cancel",
    confirmImport: "Confirm import",
    requestFailed: "The request failed. Please try again.",
    templateFailed: "Template download failed",
    invalidFile: "Choose a CSV or .xlsx file. Legacy .xls files are not supported.",
    fileTooLarge: "File is too large. Maximum size is 10 MB.",
    summaryMessage: "{imported} students imported; {failed} row(s) need attention.",
  },
  am: {
    heading: "ተማሪዎችን አስመጣ",
    subheading: "የተማሪ መዝገቦችን ከመፍጠር በፊት የCSV ወይም የExcel ፋይል ያረጋግጡ።",
    downloadTemplate: "ባዶ አብነት አውርድ",
    chooseTitle: "የማስገቢያ ፋይል ይምረጡ",
    chooseDesc: "እስከ 10 MB የሆኑ CSV እና .xlsx ፋይሎች። ባዶው አብነት ተቀባይነት ያላቸውን መስኮች ይዘረዝራል እና ምሳሌ የተማሪ መረጃ አያካትትም።",
    chooseFileAria: "የተማሪ ማስገቢያ ፋይል ይምረጡ",
    reading: "መስመሮችን በማንበብ እና በማረጋገጥ ላይ…",
    reviewTitle: "ከማስገባት በፊት ይመልከቱ",
    reviewStats: "ጠቅላላ {total} መስመሮች · {valid} ትክክል · {failed} ስህተት ያላቸው · {dup} ተደጋጋሚ · {removed} ተወግደዋል",
    revalidate: "ማስተካከያዎችን እንደገና አረጋግጥ",
    reviewImport: "ትክክሎቹን መስመሮች ይመልከቱ እና ያስገቡ",
    revalidateWarning: "ከማስገባት በፊት የተስተካከሉ መስመሮችን እንደገና ያረጋግጡ።",
    sourceRow: "የመነሻ መስመር {number}",
    errorsForRow: "የመስመር {number} ስህተቶች",
    noRowsLeft: "ለማስገባት ምንም መስመር አልቀረም። {count} መስመር(ዎች) ተዘለሉ፤ ለመጀመር ሌላ ፋይል ይምረጡ።",
    rowFieldAria: "መስመር {row} {field}",
    removeRow: "መስመሩን አስወግድ",
    importSummary: "የማስገቢያ ማጠቃለያ",
    totalRows: "ጠቅላላ መስመሮች",
    imported: "የተስገቡ",
    failed: "ያልተሳኩ",
    duplicates: "ተደጋጋሚዎች",
    skipped: "የተዘለሉ",
    importRowErrors: "የማስገቢያ መስመር ስህተቶች",
    rowLabel: "መስመር",
    confirmTitle: "የተማሪ ማስገባትን ያረጋግጡ",
    confirmDescOne: "አዲስ {count} የተማሪ መዝገብ ይፈጠር? ያሉ መዝገቦች አይተረጉሙም። አገልጋዩ ከማስቀመጥ በፊት ሁሉንም መስመሮች እንደገና ያረጋግጣል።",
    confirmDescMany: "አዲስ {count} የተማሪ መዝገቦች ይፈጠሩ? ያሉ መዝገቦች አይተረጉሙም። አገልጋዩ ከማስቀመጥ በፊት ሁሉንም መስመሮች እንደገና ያረጋግጣል።",
    cancel: "ተወው",
    confirmImport: "ማስገባትን አረጋግጥ",
    requestFailed: "ጥያቄው አልተሳካም። እባክዎ እንደገና ይሞክሩ።",
    templateFailed: "አብነት ማውረድ አልተሳካም",
    invalidFile: "የCSV ወይም .xlsx ፋይል ይምረጡ። አሮጌዎቹ .xls ፋይሎች አይደገፉም።",
    fileTooLarge: "ፋይሉ በጣም ትልቅ ነው። ከፍተኛው መጠን 10 MB ነው።",
    summaryMessage: "{imported} ተማሪዎች ተስገብተዋል፤ {failed} መስመር(ዎች) ትኩረት ይፈልጋሉ።",
  },
  om: {
    heading: "Barattoota Galchi",
    subheading: "Galmee barattootaa uumuu dura faayilii CSV yookaan Excel mirkaneessi.",
    downloadTemplate: "Fakkeenyaa duwwaa buufadhu",
    chooseTitle: "Faayilii galchii filadhaa",
    chooseDesc: "Faayiliiwwan CSV fi .xlsx hanga 10 MB. Fakkeenyaan duwwaan dirreewwan fudhataman tarreessee, daataa barataa fakkeenyaa hin qabu.",
    chooseFileAria: "Faayilii galchii barataa filadhaa",
    reading: "Tarreeffama dubbisaa fi mirkaneessaa jira…",
    reviewTitle: "Galchuu dura ilaali",
    reviewStats: "Tarreeffama waliigalaa {total} · {valid} sirriidha · {failed} dogoggora qabu · {dup} irradeebi'ame · {removed} haqame",
    revalidate: "Gulaallii irra deebi'ii mirkaneessi",
    reviewImport: "Tarreeffamoota sirrii ilaaliitii galchi",
    revalidateWarning: "Galchuu dura tarreeffamoota gulaalaman irra deebi'ii mirkaneessi.",
    sourceRow: "Tarreeffama madda {number}",
    errorsForRow: "Dogoggora tarreeffama {number}",
    noRowsLeft: "Galchuuf tarreeffamni hin hafunne. Tarreeffama {count} darbee; irra deebi'ii jalqabuuf faayilii biraa filadhaa.",
    rowFieldAria: "Tarreeffama {row} {field}",
    removeRow: "Tarreeffama haqi",
    importSummary: "Cuunfaa Galchii",
    totalRows: "Tarreeffama waliigalaa",
    imported: "Galchame",
    failed: "Hin milkoofne",
    duplicates: "Irradeebi'aman",
    skipped: "Darban",
    importRowErrors: "Dogoggorawwan tarreeffama galchii",
    rowLabel: "Tarreeffama",
    confirmTitle: "Galchii barataa mirkaneessi",
    confirmDescOne: "Galmee barataa haaraa {count} uumuu? Galmeewwan jiran hin irraayyamani. Server guuu tarreeffamoota irra deebi'ee mirkaneessa.",
    confirmDescMany: "Galmeewwan barataa haaraa {count} uumuu? Galmeewwan jiran hin irraayyamani. Server guuu tarreeffamoota irra deebi'ee mirkaneessa.",
    cancel: "Dhiisi",
    confirmImport: "Galchii mirkaneessi",
    requestFailed: "Gaaffiin hin milkoofne. Maaloo irra deebi'ii yaalaa.",
    templateFailed: "Fakkeenyaa buufachuu hin dandeenye",
    invalidFile: "Faayilii CSV yookaan .xlsx filadhaa. Faayiliiwwan .xls durii hin deeggaraman.",
    fileTooLarge: "Faayiliin baay'ee guddaadha. Hammamni ol'aanaa 10 MB dha.",
    summaryMessage: "Barattoota {imported} galchamaniiru; tarreeffamni {failed} xiyyeeffannoo barbaada.",
  },
  ti: {
    heading: "ተማሃሮ ኣእቱ",
    subheading: "ቅድሚ መዝገብ ተማሃሮ ምፍጣር ፋይል CSV ወይ Excel ኣረጋግጽ።",
    downloadTemplate: "ባዶ ኣብነት ኣውርድ",
    chooseTitle: "ፋይል ምእታው ምረጽ",
    chooseDesc: "CSV ከምኡ'ውን .xlsx ፋይላት ክሳብ 10 MB። እቲ ባዶ ኣብነት ተቐባልነት ዘለዎም ቅርጻት ይዘርዝር፣ ናሙና ዳታ ተማሃሮ ዘይብሉ እዩ።",
    chooseFileAria: "ፋይል ምእታው ተማሃሮ ምረጽ",
    reading: "መስመራት ይንበቡን ይረጋገጹን ኣለዉ…",
    reviewTitle: "ቅድሚ ምእታው ተመልከት",
    reviewStats: "{total} ጠቕላላ መስመራት · {valid} ቅኑዕ · {failed} ጌጋ ዘለዎም · {dup} ዝተደጋገሙ · {removed} ተወገዱ",
    revalidate: "ምስተኻኽሎታት እንደገና ኣረጋግጽ",
    reviewImport: "ቅኑዓት መስመራት ተመልከትን ኣእቱን",
    revalidateWarning: "ቅድሚ ምእታው ዝተስተኻኸሉ መስመራት እንደገና ኣረጋግጽ።",
    sourceRow: "መስመር ምንጪ {number}",
    errorsForRow: "ጌጋታት መስመር {number}",
    noRowsLeft: "ዝእተው ዝበቀለ መስመር የለን። {count} መስመራት ተሰጊርዎም፤ ንምጅማር ካልእ ፋይል ምረጽ።",
    rowFieldAria: "መስመር {row} {field}",
    removeRow: "መስመር ኣውጽእ",
    importSummary: "ማጠቃለያ ምእታው",
    totalRows: "ጠቕላላ መስመራት",
    imported: "ዝኣተዉ",
    failed: "ዘይተዓወቱ",
    duplicates: "ዝተደጋገሙ",
    skipped: "ዝተሰገሩ",
    importRowErrors: "ጌጋታት መስመር ምእታው",
    rowLabel: "መስመር",
    confirmTitle: "ምእታው ተማሃሮ ኣረጋግጽ",
    confirmDescOne: "ሓድሽ {count} መዝገብ ተማሃራይ ይፍጠር? ዘለዉ መዝገባት ኣይትካኸሙን። ሰርቨር ቅድሚ ምዕቃቡ ኩሎም መስመራት እንደገና ይረጋግጽ።",
    confirmDescMany: "ሓድሽ {count} መዝገባት ተማሃሮ ይፍጠሩ? ዘለዉ መዝገባት ኣይትካኸሙን። ሰርቨር ቅድሚ ምዕቃቡ ኩሎም መስመራት እንደገና ይረጋግጽ።",
    cancel: "ሰርዝ",
    confirmImport: "ምእታው ኣረጋግጽ",
    requestFailed: "ሕቶይ ኣይተዓወተን። በጃኻ እንደገና ፈትን።",
    templateFailed: "ማውርዲ ኣብነት ኣይተዓወተን",
    invalidFile: "ፋይል CSV ወይ .xlsx ምረጽ። ናይ ቀደም .xls ፋይላት ኣይድገፉን።",
    fileTooLarge: "እቲ ፋይል ኣዝዩ ዓቢ እዩ። ዝለዓለ ዓቐን 10 MB እዩ።",
    summaryMessage: "{imported} ተማሃሮ ኣትዮም፤ {failed} መስመር(ታት) ኣቓልቦ የድልዮም።",
  },
}

const MAX_FILE_BYTES = 10 * 1024 * 1024
const EDITABLE_FIELDS = [
  "student_id", "first_name", "middle_name", "last_name", "gender", "date_of_birth",
  "grade_id", "section_id", "academic_year_id", "parent_id", "relationship",
  "address", "nationality", "stream", "medical_notes", "blood_group",
  "emergency_contact", "admission_date",
] as const

type ImportValue = string | number | null
type ImportRow = {
  row_number: number
  data: Record<string, ImportValue>
  errors: string[]
}

interface PreviewResponse {
  total_rows: number
  valid_count: number
  failed_count: number
  duplicate_count: number
  rows: ImportRow[]
}

interface ImportResponse {
  message: string
  total_rows: number
  imported_count: number
  failed_count: number
  duplicate_count: number
  skipped_count: number
  row_errors: Array<{ row_number: number; message: string; kind: string }>
}

function getErrorMessage(error: unknown, fallback: string): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail
  if (typeof detail === "string") return detail
  if (detail && typeof detail === "object" && "message" in detail) {
    const message = (detail as { message?: unknown }).message
    if (typeof message === "string") return message
  }
  return error instanceof Error ? error.message : fallback
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function StudentImportWorkflow() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [rows, setRows] = useState<ImportRow[]>([])
  const [originalTotal, setOriginalTotal] = useState(0)
  const [removedCount, setRemovedCount] = useState(0)
  const [importedCount, setImportedCount] = useState(0)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [revalidating, setRevalidating] = useState(false)
  const [importing, setImporting] = useState(false)
  const [needsValidation, setNeedsValidation] = useState(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [result, setResult] = useState<ImportResponse | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const duplicateCount = useMemo(
    () => rows.reduce((count, row) => count + row.errors.filter((error) => /duplicate|already exists/i.test(error)).length, 0),
    [rows],
  )
  const failedRows = useMemo(() => rows.filter((row) => row.errors.length > 0).length, [rows])

  const loadPreview = async (selectedFile: File) => {
    setLoadingPreview(true)
    setErrorMessage("")
    setResult(null)
    setRemovedCount(0)
    setImportedCount(0)
    const formData = new FormData()
    formData.append("file", selectedFile)
    try {
      const response = await api.post<PreviewResponse>("/students/import-preview-file", formData)
      setRows(response.data.rows)
      setOriginalTotal(response.data.total_rows)
      setNeedsValidation(false)
    } catch (error) {
      setRows([])
      setOriginalTotal(0)
      setErrorMessage(getErrorMessage(error, t.requestFailed))
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0]
    if (!selectedFile) return
    const extension = selectedFile.name.split(".").pop()?.toLowerCase()
    if (!["csv", "xlsx"].includes(extension || "")) {
      setFile(null)
      setRows([])
      setOriginalTotal(0)
      setRemovedCount(0)
      setResult(null)
      setErrorMessage(t.invalidFile)
      return
    }
    if (selectedFile.size > MAX_FILE_BYTES) {
      setFile(null)
      setRows([])
      setOriginalTotal(0)
      setRemovedCount(0)
      setResult(null)
      setErrorMessage(t.fileTooLarge)
      return
    }
    setFile(selectedFile)
    await loadPreview(selectedFile)
  }

  const downloadTemplate = async () => {
    try {
      const response = await api.get<Blob>("/students/import-template", { responseType: "blob" })
      downloadBlob(response.data, "student_import_template.xlsx")
    } catch (error) {
      setErrorMessage(getErrorMessage(error, t.requestFailed))
      toast({ title: t.templateFailed, description: getErrorMessage(error, t.requestFailed), variant: "destructive" })
    }
  }

  const updateCell = (rowNumber: number, field: string, value: string) => {
    setRows((current) => current.map((row) => row.row_number === rowNumber
      ? { ...row, data: { ...row.data, [field]: value } }
      : row))
    setNeedsValidation(true)
    setResult(null)
    setResult(null)
  }

  const revalidate = async () => {
    setRevalidating(true)
    setErrorMessage("")
    try {
      const payload = rows.map((row) => ({
        ...row.data,
        _source_row_number: row.row_number,
      }))
      const response = await api.post<PreviewResponse>("/students/import-preview", payload)
      setRows(response.data.rows)
      setNeedsValidation(false)
    } catch (error) {
      setErrorMessage(getErrorMessage(error, t.requestFailed))
    } finally {
      setRevalidating(false)
    }
  }

  const importRows = async () => {
    setImporting(true)
    setErrorMessage("")
    try {
      const payload = rows.map((row) => ({
        ...row.data,
        _source_row_number: row.row_number,
      }))
      const response = await api.post<ImportResponse>("/students/bulk-import", payload)
      const importedTotal = importedCount + response.data.imported_count
      const failedRowNumbers = new Set(response.data.row_errors.map((error) => error.row_number))
      setImportedCount(importedTotal)
      setResult({
        ...response.data,
        message: t.summaryMessage.replace("{imported}", String(importedTotal)).replace("{failed}", String(response.data.failed_count)),
        total_rows: originalTotal,
        imported_count: importedTotal,
        skipped_count: removedCount,
      })
      setRows((current) => current.filter((row) => failedRowNumbers.has(row.row_number))
        .map((row) => ({
          ...row,
          errors: response.data.row_errors
            .filter((error) => error.row_number === row.row_number)
            .map((error) => error.message),
        })))
      setConfirmOpen(false)
      toast({ title: response.data.message })
    } catch (error) {
      const detail = (error as { response?: { data?: { detail?: ImportResponse } } })?.response?.data?.detail
      if (detail && typeof detail === "object" && Array.isArray(detail.row_errors)) {
        const importedTotal = importedCount + detail.imported_count
        setImportedCount(importedTotal)
        setResult({
          ...detail,
          message: t.summaryMessage.replace("{imported}", String(importedTotal)).replace("{failed}", String(detail.failed_count)),
          total_rows: originalTotal,
          imported_count: importedTotal,
          skipped_count: removedCount,
        })
        setRows((current) => current.filter((row) => detail.row_errors.some((error) => error.row_number === row.row_number))
          .map((row) => ({
            ...row,
            errors: detail.row_errors
              .filter((error) => error.row_number === row.row_number)
              .map((error) => error.message),
          })))
      } else {
        setErrorMessage(getErrorMessage(error, t.requestFailed))
      }
      setConfirmOpen(false)
    } finally {
      setImporting(false)
    }
  }

  const canImport = rows.length > 0 && failedRows === 0 && !needsValidation && !loadingPreview && !revalidating && !importing

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t.heading}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.subheading}</p>
        </div>
        <Button variant="outline" onClick={downloadTemplate}>
          <Download className="mr-2 h-4 w-4" /> {t.downloadTemplate}
        </Button>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t.chooseTitle}</CardTitle>
          <CardDescription>{t.chooseDesc}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx"
              onChange={handleFile}
              aria-label={t.chooseFileAria}
              className="block w-full max-w-xl rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium"
            />
            {file && <span className="flex items-center gap-2 text-sm text-muted-foreground"><FileSpreadsheet className="h-4 w-4" />{file.name}</span>}
          </div>
          {loadingPreview && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {t.reading}</p>}
          {errorMessage && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errorMessage}</p>}
        </CardContent>
      </Card>

      {rows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t.reviewTitle}</CardTitle>
            <CardDescription>
              {t.reviewStats
                .replace("{total}", String(originalTotal))
                .replace("{valid}", String(rows.length - failedRows))
                .replace("{failed}", String(failedRows))
                .replace("{dup}", String(duplicateCount))
                .replace("{removed}", String(Math.max(originalTotal - rows.length, 0)))}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void revalidate()} disabled={!needsValidation || revalidating || importing}>
                {revalidating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCw className="mr-2 h-4 w-4" />}
                {t.revalidate}
              </Button>
              <Button onClick={() => setConfirmOpen(true)} disabled={!canImport}>
                <Upload className="mr-2 h-4 w-4" /> {t.reviewImport}
              </Button>
              {needsValidation && <span className="self-center text-sm text-warning">{t.revalidateWarning}</span>}
            </div>

            <div className="space-y-4">
              {rows.map((row) => (
                <fieldset key={row.row_number} className="min-w-0 rounded-lg border border-border p-4">
                  <legend className="px-2 text-sm font-semibold">{t.sourceRow.replace("{number}", String(row.row_number))}</legend>
                  {row.errors.length > 0 && (
                    <ul className="mb-3 space-y-1 text-sm text-destructive" aria-label={t.errorsForRow.replace("{number}", String(row.row_number))}>
                      {row.errors.map((error) => <li key={error} className="flex items-start gap-2"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</li>)}
                    </ul>
                  )}
                  {originalTotal > 0 && rows.length === 0 && !result && (
                    <p role="status" className="rounded-md border border-border p-4 text-sm text-muted-foreground">
                      {t.noRowsLeft.replace("{count}", String(removedCount))}
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {EDITABLE_FIELDS.map((field) => (
                      <label key={field} className="space-y-1">
                        <span className="text-xs font-medium text-muted-foreground">{field.replaceAll("_", " ")}</span>
                        <input
                          type={field === "date_of_birth" || field === "admission_date" ? "date" : "text"}
                          value={row.data[field] == null ? "" : String(row.data[field]).slice(0, 10)}
                          onChange={(event) => updateCell(row.row_number, field, event.target.value)}
                          aria-label={t.rowFieldAria.replace("{row}", String(row.row_number)).replace("{field}", field.replaceAll("_", " "))}
                          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setRows((current) => current.filter((item) => item.row_number !== row.row_number))
                        setRemovedCount((count) => count + 1)
                        setNeedsValidation(true)
                        setResult(null)
                      }}
                    >
                      <Trash2 className="mr-2 h-4 w-4" /> {t.removeRow}
                    </Button>
                  </div>
                </fieldset>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card role="status">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              {result.failed_count === 0 ? <CheckCircle className="h-5 w-5 text-success" /> : <AlertCircle className="h-5 w-5 text-warning" />}
              {t.importSummary}
            </CardTitle>
            <CardDescription>{result.message}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              <p>{t.totalRows} <strong className="block text-lg tabular-nums">{result.total_rows}</strong></p>
              <p>{t.imported} <strong className="block text-lg tabular-nums">{result.imported_count}</strong></p>
              <p>{t.failed} <strong className="block text-lg tabular-nums">{result.failed_count}</strong></p>
              <p>{t.duplicates} <strong className="block text-lg tabular-nums">{result.duplicate_count}</strong></p>
              <p>{t.skipped} <strong className="block text-lg tabular-nums">{result.skipped_count}</strong></p>
            </div>
            {result.row_errors.length > 0 && (
              <ul className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-3 text-sm text-destructive" aria-label={t.importRowErrors}>
                {result.row_errors.map((error) => <li key={`${error.row_number}-${error.message}`}>{t.rowLabel} {error.row_number}: {error.message}</li>)}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.confirmTitle}</DialogTitle>
            <DialogDescription>
              {(rows.length === 1 ? t.confirmDescOne : t.confirmDescMany).replace("{count}", String(rows.length))}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={importing}>{t.cancel}</Button>
            <Button onClick={() => void importRows()} disabled={!canImport}>
              {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t.confirmImport}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
