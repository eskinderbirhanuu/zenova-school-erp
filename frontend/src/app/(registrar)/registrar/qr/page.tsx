"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { qrService } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { QrCode, Download, Copy, Check } from "lucide-react"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"

export default function QRPage() {
  const [studentIds, setStudentIds] = useState("")
  const [qrCodes, setQrCodes] = useState<any[]>([])
  const [summary, setSummary] = useState<{ generated: number; reused: number; failed: number } | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const generateAll = async () => {
    const ids = studentIds.split("\n").map(s => s.trim()).filter(Boolean)
    if (ids.length === 0) { toast({ title: "Enter at least one student ID", variant: "destructive" }); return }
    setGenerating(true)
    try {
      const res = await qrService.generateBatch({ student_ids: ids })
      const data = res.data?.results || []
      setQrCodes(data)
      setSummary({ generated: res.data.generated, reused: res.data.reused, failed: res.data.failed })
      if (res.data.failed > 0) {
        toast({ title: `${res.data.generated + res.data.reused} QR code(s) ready, ${res.data.failed} failed`, variant: "destructive" })
      } else {
        toast({ title: `${res.data.generated} generated, ${res.data.reused} reused` })
      }
    } catch (err: any) {
      toast({ title: "Generation failed", description: err.response?.data?.detail || "Check student IDs", variant: "destructive" })
    }
    setGenerating(false)
  }

  const copyUuid = async (uuid: string) => {
    try {
      await navigator.clipboard.writeText(uuid)
      setCopiedId(uuid)
      setTimeout(() => setCopiedId(null), 2000)
    } catch { toast({ title: "Copy failed", variant: "destructive" }) }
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
          title="QR Code Generation"
          description="Create student QR identity codes in batch — one per student, reused if one already exists."
        />
        {qrCodes.length > 0 && (
          <Button variant="outline" onClick={downloadAll}><Download className="mr-2 h-4 w-4" />Download CSV</Button>
        )}
      </div>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><QrCode className="h-5 w-5" /> Batch Generate</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">Student IDs (one per line)</label>
            <textarea value={studentIds} onChange={e => setStudentIds(e.target.value)}
              placeholder="STU-001&#10;STU-002&#10;STU-003"
              className="flex h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none" />
          </div>
          <Button onClick={generateAll} disabled={generating}>
            <QrCode className="mr-2 h-4 w-4" />{generating ? "Generating..." : "Generate QR Codes"}
          </Button>
        </CardContent>
      </Card>
      {qrCodes.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>QR Codes ({qrCodes.length})</CardTitle>
              {summary && (
                <p className="text-sm text-muted-foreground">
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">{summary.generated} generated</span>
                  {" · "}
                  <span className="text-blue-600 dark:text-blue-400 font-medium">{summary.reused} reused</span>
                  {summary.failed > 0 && (
                    <>
                      {" · "}
                      <span className="text-red-600 dark:text-red-400 font-medium">{summary.failed} failed</span>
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
                  <th className="pb-3 font-medium">Student</th>
                  <th className="pb-3 font-medium">UUID</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Actions</th>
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
                        <span className="text-xs text-blue-700">Existing QR reused</span>
                      ) : (
                        <span className="text-xs text-green-700">New</span>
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
          title="No QR codes yet"
          description="Enter student IDs above (one per line, e.g. STU-2026-00001) and click Generate QR Codes."
        />
      )}
    </div>
  )
}
