"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { StatusBadge } from "@/components/ui/status-badge"
import { nfcV2Service } from "@/services/api"
import { useStudents } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { QrCode, Printer, Search, RefreshCw } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "QR Code Print Requests",
    description: "Select students and send QR print requests. Only the Control Center printing team prints QR codes and assigns NFC cards.",
    searchStudents: "Search students by name or ID...",
    selectAll: "Select all",
    clear: "Clear",
    requestPrint: "Request QR print",
    requesting: "Sending requests...",
    noStudents: "No students found",
    noStudentsDesc: "Register a student first, then request their QR print here.",
    requests: "Print Request Status",
    refresh: "Refresh",
    noRequests: "No print requests yet",
    noRequestsDesc: "Submitted requests appear here with their status from the Control Center printing team.",
    student: "Student", status: "Status", date: "Requested", notes: "Type",
    pending: "Pending", approved: "Approved", printed: "Printed", rejected: "Rejected",
    qrLabel: "QR label", nfcCard: "QR / NFC card",
    selected: "{n} selected",
    enterSelection: "Select at least one student",
    sent: "Print request sent to the Control Center printing team",
    failed: "Could not send the request",
    note: "The registrar does not print or assign NFC. The printing team does that from the Control Center print desk.",
  },
  am: {
    title: "የQR ማተም ጥያቄዎች",
    description: "ተማሪዎችን መርጠው የQR ማተም ጥያቄ ይላኩ። QR የሚያትመውና NFC የሚሰይመው የኮንትሮል ሴንተር ፕሪንቲንግ ቡድን ብቻ ነው።",
    searchStudents: "ተማሪ በስም ወይም በመለያ ፈልግ...",
    selectAll: "ሁሉንም ምረጥ",
    clear: "አጽዳ",
    requestPrint: "የQR ማተም ጠይቅ",
    requesting: "ጥያቄ በመላክ ላይ...",
    noStudents: "ተማሪ አልተገኘም",
    noStudentsDesc: "መጀመሪያ ተማሪ ይመዝግቡ፣ ከዚያ የQR ማተም ጥያቄ ይላኩ።",
    requests: "የማተም ጥያቄ ሁኔታ",
    refresh: "አድስ",
    noRequests: "እስካሁን የማተም ጥያቄ የለም",
    noRequestsDesc: "የላኩት ጥያቄዎች ከኮንትሮል ሴንተር ፕሪንቲንግ ቡድን ሁኔታ ጋር እዚህ ይታያሉ።",
    student: "ተማሪ", status: "ሁኔታ", date: "የተጠየቀበት", notes: "ዓይነት",
    pending: "በመጠባበቅ ላይ", approved: "ጸድቋል", printed: "ታትሟል", rejected: "ተቀባይነት አልተሰጠውም",
    qrLabel: "QR ስቲከር", nfcCard: "QR / NFC ካርድ",
    selected: "{n} ተመርጠዋል",
    enterSelection: "ቢያንስ አንድ ተማሪ ይምረጡ",
    sent: "ማተሚያ ጥያቄ ወደ ኮንትሮል ሴንተር ፕሪንቲንግ ቡድን ተልኳል",
    failed: "ጥያቄውን መላክ አልተቻለም",
    note: "ሬጅስትራሩ QR አያትምም እንዲሁም NFC አይሰይምም። ይህን የሚያደርገው የኮንትሮል ሴንተር ፕሪንት ዴስክ ብቻ ነው።",
  },
}

export default function RegistrarQRPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang) as typeof COPY.en
  const { data: students = [], isLoading: loadingStudents, refetch: refetchStudents } = useStudents({ page_size: 200 })
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [sending, setSending] = useState(false)

  const [requests, setRequests] = useState<any[]>([])
  const [loadingRequests, setLoadingRequests] = useState(true)

  const loadRequests = async () => {
    setLoadingRequests(true)
    try {
      const res = await nfcV2Service.listPrintRequests()
      setRequests(res.data || [])
    } catch {
      setRequests([])
    } finally { setLoadingRequests(false) }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount-only fetch; loadRequests flips its loading flag before awaiting.
    loadRequests()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = (students || []).filter((s: any) => s.status !== "transferred" && s.status !== "withdrawn")
    if (!q) return list
    return list.filter((s: any) =>
      `${s.first_name} ${s.middle_name || ""} ${s.last_name} ${s.student_id}`.toLowerCase().includes(q),
    )
  }, [students, query])

  const selectedIds = Object.keys(selected).filter((k) => selected[k])
  const allSelected = filtered.length > 0 && filtered.every((s: any) => selected[s.id])

  const toggleAll = () => {
    if (allSelected) {
      setSelected({})
    } else {
      const next: Record<string, boolean> = {}
      filtered.forEach((s: any) => { next[s.id] = true })
      setSelected(next)
    }
  }

  const submitRequest = async () => {
    if (selectedIds.length === 0) {
      toast({ title: t.enterSelection, variant: "destructive" })
      return
    }
    setSending(true)
    let ok = 0
    let failed = 0
    for (const id of selectedIds) {
      try {
        await nfcV2Service.createPrintRequest({ card_type: "student", reference_id: id } as any)
        ok += 1
      } catch {
        failed += 1
      }
    }
    setSending(false)
    if (ok > 0) {
      toast({ title: t.sent, description: failed > 0 ? `${ok} ✓ / ${failed} ✗` : `${ok}` })
      setSelected({})
      loadRequests()
    } else {
      toast({ title: t.failed, variant: "destructive" })
    }
  }

  const studentName = (refId: string) => {
    const s: any = (students || []).find((st: any) => st.id === refId)
    return s ? `${s.first_name} ${s.last_name} (${s.student_id})` : refId
  }

  const statusLabel = (status: string) =>
    (t as any)[status] || status

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />

      <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-primary">
        <Printer className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t.note}</span>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2"><QrCode className="h-5 w-5" /> {t.requestPrint}</CardTitle>
          <Button variant="outline" size="sm" onClick={() => refetchStudents()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> {t.refresh}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchStudents} className="pl-9" />
            </div>
            <Button variant="outline" size="sm" onClick={toggleAll} disabled={filtered.length === 0}>
              {t.selectAll}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setSelected({})} disabled={selectedIds.length === 0}>
              {t.clear}
            </Button>
            <Button onClick={submitRequest} disabled={sending || selectedIds.length === 0}>
              <QrCode className="mr-1.5 h-4 w-4" />
              {sending ? t.requesting : `${t.requestPrint} (${selectedIds.length})`}
            </Button>
          </div>

          {loadingStudents ? (
            <EmptyState variant="loading" title={t.noStudents} />
          ) : filtered.length === 0 ? (
            <EmptyState title={t.noStudents} description={t.noStudentsDesc} />
          ) : (
            <div className="max-h-80 overflow-auto rounded-lg border">
              <table className="w-full text-sm">
                <tbody>
                  {filtered.map((s: any) => (
                    <tr key={s.id} className="border-b last:border-0">
                      <td className="w-10 px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={s.student_id}
                          checked={!!selected[s.id]}
                          onChange={(e) => setSelected((prev) => ({ ...prev, [s.id]: e.target.checked }))}
                        />
                      </td>
                      <td className="px-2 py-2 font-medium">{s.first_name} {s.last_name}</td>
                      <td className="px-2 py-2 font-mono text-xs text-muted-foreground">{s.student_id}</td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">{s.grade_name || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {selectedIds.length > 0 && (
            <p className="text-xs text-muted-foreground">{t.selected.replace("{n}", String(selectedIds.length))}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2"><Printer className="h-5 w-5" /> {t.requests}</CardTitle>
          <Button variant="outline" size="sm" onClick={loadRequests} disabled={loadingRequests}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> {t.refresh}
          </Button>
        </CardHeader>
        <CardContent>
          {loadingRequests ? (
            <EmptyState variant="loading" title={t.requests} />
          ) : requests.length === 0 ? (
            <EmptyState title={t.noRequests} description={t.noRequestsDesc} />
          ) : (
            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 font-medium">{t.student}</th>
                    <th className="pb-2 font-medium">{t.notes}</th>
                    <th className="pb-2 font-medium">{t.status}</th>
                    <th className="pb-2 font-medium">{t.date}</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r: any) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2.5">{studentName(r.reference_id)}</td>
                      <td className="py-2.5 text-xs text-muted-foreground">{r.card_type === "student" ? t.qrLabel : r.card_type}</td>
                      <td className="py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="py-2.5 text-xs text-muted-foreground">
                        {r.created_at ? new Date(r.created_at).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            {requests.filter((r: any) => r.status === "pending").length} {t.pending} ·{" "}
            {requests.filter((r: any) => r.status === "approved").length} {t.approved} ·{" "}
            {requests.filter((r: any) => r.status === "printed").length} {t.printed} ·{" "}
            {requests.filter((r: any) => r.status === "rejected").length} {t.rejected}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
