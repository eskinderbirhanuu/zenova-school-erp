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
import api from "@/services/api"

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

function getErrorMessage(error: unknown): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail
  if (typeof detail === "string") return detail
  if (detail && typeof detail === "object" && "message" in detail) {
    const message = (detail as { message?: unknown }).message
    if (typeof message === "string") return message
  }
  return error instanceof Error ? error.message : "The request failed. Please try again."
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
      setErrorMessage(getErrorMessage(error))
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
      setErrorMessage("Choose a CSV or .xlsx file. Legacy .xls files are not supported.")
      return
    }
    if (selectedFile.size > MAX_FILE_BYTES) {
      setFile(null)
      setRows([])
      setOriginalTotal(0)
      setRemovedCount(0)
      setResult(null)
      setErrorMessage("File is too large. Maximum size is 10 MB.")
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
      setErrorMessage(getErrorMessage(error))
      toast({ title: "Template download failed", description: getErrorMessage(error), variant: "destructive" })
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
      setErrorMessage(getErrorMessage(error))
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
        message: `${importedTotal} students imported; ${response.data.failed_count} row(s) need attention.`,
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
          message: `${importedTotal} students imported; ${detail.failed_count} row(s) need attention.`,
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
        setErrorMessage(getErrorMessage(error))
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
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Import students</h1>
          <p className="mt-1 text-sm text-muted-foreground">Validate a CSV or Excel file before creating student records.</p>
        </div>
        <Button variant="outline" onClick={downloadTemplate}>
          <Download className="mr-2 h-4 w-4" /> Download blank template
        </Button>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Choose an import file</CardTitle>
          <CardDescription>CSV and .xlsx files up to 10 MB. The blank template lists accepted fields and contains no sample student data.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx"
              onChange={handleFile}
              aria-label="Choose student import file"
              className="block w-full max-w-xl rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm file:font-medium"
            />
            {file && <span className="flex items-center gap-2 text-sm text-muted-foreground"><FileSpreadsheet className="h-4 w-4" />{file.name}</span>}
          </div>
          {loadingPreview && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Reading and validating rows…</p>}
          {errorMessage && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{errorMessage}</p>}
        </CardContent>
      </Card>

      {rows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Review before import</CardTitle>
            <CardDescription>
              {originalTotal} total rows · {rows.length - failedRows} valid · {failedRows} with errors · {duplicateCount} duplicates · {Math.max(originalTotal - rows.length, 0)} removed
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void revalidate()} disabled={!needsValidation || revalidating || importing}>
                {revalidating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCw className="mr-2 h-4 w-4" />}
                Revalidate edits
              </Button>
              <Button onClick={() => setConfirmOpen(true)} disabled={!canImport}>
                <Upload className="mr-2 h-4 w-4" /> Review and import valid rows
              </Button>
              {needsValidation && <span className="self-center text-sm text-warning">Revalidate edited rows before import.</span>}
            </div>

            <div className="space-y-4">
              {rows.map((row) => (
                <fieldset key={row.row_number} className="min-w-0 rounded-lg border border-border p-4">
                  <legend className="px-2 text-sm font-semibold">Source row {row.row_number}</legend>
                  {row.errors.length > 0 && (
                    <ul className="mb-3 space-y-1 text-sm text-destructive" aria-label={`Errors for row ${row.row_number}`}>
                      {row.errors.map((error) => <li key={error} className="flex items-start gap-2"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</li>)}
                    </ul>
                  )}
                  {originalTotal > 0 && rows.length === 0 && !result && (
                    <p role="status" className="rounded-md border border-border p-4 text-sm text-muted-foreground">
                      No rows remain to import. {removedCount} row(s) were skipped; select another file to start over.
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
                          aria-label={`Row ${row.row_number} ${field.replaceAll("_", " ")}`}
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
                      <Trash2 className="mr-2 h-4 w-4" /> Remove row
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
              Import summary
            </CardTitle>
            <CardDescription>{result.message}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              <p>Total rows <strong className="block text-lg tabular-nums">{result.total_rows}</strong></p>
              <p>Imported <strong className="block text-lg tabular-nums">{result.imported_count}</strong></p>
              <p>Failed <strong className="block text-lg tabular-nums">{result.failed_count}</strong></p>
              <p>Duplicates <strong className="block text-lg tabular-nums">{result.duplicate_count}</strong></p>
              <p>Skipped <strong className="block text-lg tabular-nums">{result.skipped_count}</strong></p>
            </div>
            {result.row_errors.length > 0 && (
              <ul className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-3 text-sm text-destructive" aria-label="Import row errors">
                {result.row_errors.map((error) => <li key={`${error.row_number}-${error.message}`}>Row {error.row_number}: {error.message}</li>)}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm student import</DialogTitle>
            <DialogDescription>
              Create {rows.length} new student record{rows.length === 1 ? "" : "s"}? Existing records will not be overwritten. The server will validate all rows again before saving.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={importing}>Cancel</Button>
            <Button onClick={() => void importRows()} disabled={!canImport}>
              {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
