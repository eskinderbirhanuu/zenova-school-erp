"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/ui/page-header"
import { useNfcPrintRequests, useNfcCreatePrintRequest } from "@/hooks/queries"
import { nfcV2Service } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Printer, Plus, Loader2, Download } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Card Printing", description: "Manage NFC card print requests",
    newPrintRequest: "New Print Request", refRequired: "Reference ID is required",
    printCreated: "Print request created", failed: "Failed",
    requestApproved: "Request approved", requestPrinted: "Marked as printed", requestRejected: "Request rejected",
    actionFailed: "Action failed", pdfFailed: "PDF download failed",
    cardType: "Card Type", student: "Student", staff: "Staff", parent: "Parent", employee: "Corporate Employee",
    referenceId: "Reference ID *", refPlaceholder: "Student/Staff/Parent/Employee ID",
    notes: "Notes", notesPlaceholder: "Optional notes",
    submitting: "Submitting...", submitRequest: "Submit Request", cancel: "Cancel",
    printRequests: "Print Requests", allStatus: "All Status",
    statusPending: "Pending", statusApproved: "Approved", statusPrinted: "Printed", statusRejected: "Rejected",
    colCardType: "Card Type", colReference: "Reference", colStatus: "Status",
    colRequested: "Requested", colActions: "Actions", noRequests: "No print requests",
    approve: "Approve", reject: "Reject", markPrinted: "Mark Printed", reprint: "Reprint",
  },
  am: {
    title: "የካርድ ህትመት", description: "የNFC ካርድ ህትመት ጥያቄዎችን ያስተዳድሩ",
    newPrintRequest: "አዲስ የህትመት ጥያቄ", refRequired: "የማጠቃለያ መለያ ያስፈልጋል",
    printCreated: "የህትመት ጥያቄ ተፈጥሯል", failed: "አልተሳካም",
    requestApproved: "ጥያቄው ጸድቋል", requestPrinted: "እንደተተመ ምልክት ተደርጓል", requestRejected: "ጥያቄው ተመልሷል",
    actionFailed: "ተግባሩ አልተሳካም", pdfFailed: "PDF ማውረድ አልተሳካም",
    cardType: "የካርድ ዓይነት", student: "ተማሪ", staff: "ሠራተኛ", parent: "ወላጅ", employee: "የኩባንያ ሠራተኛ",
    referenceId: "የማጠቃለያ መለያ *", refPlaceholder: "የተማሪ/ሠራተኛ/ወላጅ/ሠራተኛ መለያ",
    notes: "ማስታወሻዎች", notesPlaceholder: "አማራጭ ማስታወሻዎች",
    submitting: "በመላክ ላይ...", submitRequest: "ጥያቄ ላክ", cancel: "ተወው",
    printRequests: "የህትመት ጥያቄዎች", allStatus: "ሁሉም ሁኔታዎች",
    statusPending: "በመጠባበቅ ላይ", statusApproved: "ጸድቋል", statusPrinted: "ተትሟል", statusRejected: "ተመልሷል",
    colCardType: "የካርድ ዓይነት", colReference: "ማጠቃለያ", colStatus: "ሁኔታ",
    colRequested: "የተጠየቀበት", colActions: "ተግባራት", noRequests: "ምንም የህትመት ጥያቄዎች የሉም",
    approve: "አጽድቅ", reject: "መልስ", markPrinted: "ተትሟል ብለው ምልክት አድርግ", reprint: "እንደገና አትም",
  },
  om: {
    title: "Maxxansuu Kaardii", description: "Gaaffiiwwan maxxansaa kaardii NFC bulchaa",
    newPrintRequest: "Gaaffii Maxxansaa Haaraa", refRequired: "Eenyummaan wabii barbaachisa",
    printCreated: "Gaaffiin maxxansaa uumameera", failed: "Hin milkoofne",
    requestApproved: "Gaaffiin hayyamameera", requestPrinted: "Maxxanfame jedhamee mallattaa'eera", requestRejected: "Gaaffiin didameera",
    actionFailed: "Gochuun hin milkoofne", pdfFailed: "PDF buufachuun hin milkoofne",
    cardType: "Gosa Kaardii", student: "Barataa", staff: "Hojjetaa", parent: "Maatii", employee: "Hojjetaa Daldalaa",
    referenceId: "Eenyummaa Wabii *", refPlaceholder: "Eenyummaa Barataa/Hojjetaa/Maatii/Hojjetaa",
    notes: "Yaadannoo", notesPlaceholder: "Yaadannoo filannoo",
    submitting: "Ergaa jira...", submitRequest: "Gaaffii Ergi", cancel: "Dhiisi",
    printRequests: "Gaaffiiwwan Maxxansaa", allStatus: "Haala Hunda",
    statusPending: "Eegaa jira", statusApproved: "Hayyamameera", statusPrinted: "Maxxanfameera", statusRejected: "Didameera",
    colCardType: "Gosa Kaardii", colReference: "Wabii", colStatus: "Haala",
    colRequested: "Gaafatame", colActions: "Gochoota", noRequests: "Gaaffiiwwan maxxansaa hin jiran",
    approve: "Hayyami", reject: "Didi", markPrinted: "Maxxanfame Mallattaa'i", reprint: "Irra deebi'ii Maxxansi",
  },
  ti: {
    title: "ህትመት ካርድ", description: "ናይ NFC ካርድ ጥያቄታት ህትመት ኣመሓድር",
    newPrintRequest: "ሓድሽ ጥያቄ ህትመት", refRequired: "መለያ ማጣቀሻ የድለ",
    printCreated: "ጥያቄ ህትመት ተፈጢሩ", failed: "ኣይተዓወተን",
    requestApproved: "ጥያቄ ተፈቒዱ", requestPrinted: "ተሓቲሙ ተባሂሉ ተምልክቱ", requestRejected: "ጥያቄ ተኸልኪሉ",
    actionFailed: "ተግባር ኣይተዓወተን", pdfFailed: "PDF ምውራድ ኣይተዓወተን",
    cardType: "ዓይነት ካርድ", student: "ተማሃራይ", staff: "ሰራሕተኛ", parent: "ወላድ", employee: "ሰራሕተኛ ድርጅት",
    referenceId: "መለያ ማጣቀሻ *", refPlaceholder: "መለያ ተማሃራይ/ሰራሕተኛ/ወላድ/ሰራሕተኛ",
    notes: "ማስታወሻታት", notesPlaceholder: "ኣማራጺ ማስታወሻታት",
    submitting: "ይልእኽ ኣሎ...", submitRequest: "ጥያቄ ስደድ", cancel: "ሰርዝ",
    printRequests: "ጥያቄታት ህትመት", allStatus: "ኩሉ ኩነታት",
    statusPending: "ኣብ መጽበት", statusApproved: "ተፈቒዱ", statusPrinted: "ተሓቲሙ", statusRejected: "ተኸልኪሉ",
    colCardType: "ዓይነት ካርድ", colReference: "ማጣቀሻ", colStatus: "ኩነታት",
    colRequested: "ተሓቲቱ", colActions: "ተግባራት", noRequests: "ጥያቄታት ህትመት የለን",
    approve: "ፍቐድ", reject: "ክልከል", markPrinted: "ተሓቲሙ ምልክት ግበር", reprint: "ደጊም ህትመት",
  },
}

export default function CardPrintingPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [filterStatus, setFilterStatus] = useState("")
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ card_type: "student", reference_id: "", notes: "" })
  const { data: requests, isLoading } = useNfcPrintRequests(filterStatus || undefined)
  const createMutation = useNfcCreatePrintRequest()

  const doSubmit = async () => {
    if (!form.reference_id) { toast({ title: t.refRequired, variant: "destructive" }); return }
    try {
      await createMutation.mutateAsync(form as any)
      toast({ title: t.printCreated })
      setShowForm(false)
      setForm({ card_type: "student", reference_id: "", notes: "" })
    } catch (err: any) {
      toast({ title: t.failed, description: err.response?.data?.detail, variant: "destructive" })
    }
  }

  const downloadPdf = async (cardType: string, referenceId: string) => {
    try {
      const res = await nfcV2Service.downloadCardPdf(cardType, referenceId)
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `${cardType}_${referenceId}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch { toast({ title: t.pdfFailed, variant: "destructive" }) }
  }

  const doAction = async (id: string, action: string) => {
    try {
      await nfcV2Service.processPrintRequest(id, action)
      toast({ title: action === "approve" ? t.requestApproved : action === "print" ? t.requestPrinted : t.requestRejected })
    } catch { toast({ title: t.actionFailed, variant: "destructive" }) }
  }

  const statusBadge = (s: string) => {
    const map: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
      pending: { label: t.statusPending, variant: "secondary" },
      approved: { label: t.statusApproved, variant: "default" },
      printed: { label: t.statusPrinted, variant: "outline" },
      rejected: { label: t.statusRejected, variant: "destructive" },
    }
    const m = map[s] || { label: s, variant: "default" }
    return <Badge variant={m.variant}>{m.label}</Badge>
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={<Button onClick={() => setShowForm(!showForm)}><Plus className="h-4 w-4 mr-2" /> {t.newPrintRequest}</Button>}
      />

      {showForm && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Printer className="h-5 w-5" /> {t.newPrintRequest}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t.cardType}</label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.card_type} onChange={e => setForm(f => ({ ...f, card_type: e.target.value }))}>
                  <option value="student">{t.student}</option>
                  <option value="staff">{t.staff}</option>
                  <option value="parent">{t.parent}</option>
                  <option value="employee">{t.employee}</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t.referenceId}</label>
                <Input value={form.reference_id} onChange={e => setForm(f => ({ ...f, reference_id: e.target.value }))} placeholder={t.refPlaceholder} />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">{t.notes}</label>
                <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={t.notesPlaceholder} />
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={doSubmit} disabled={createMutation.isPending}>{createMutation.isPending ? t.submitting : t.submitRequest}</Button>
              <Button variant="outline" onClick={() => setShowForm(false)}>{t.cancel}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">{t.printRequests}</CardTitle>
            <div className="ml-auto">
              <select className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                <option value="">{t.allStatus}</option>
                <option value="pending">{t.statusPending}</option>
                <option value="approved">{t.statusApproved}</option>
                <option value="printed">{t.statusPrinted}</option>
                <option value="rejected">{t.statusRejected}</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 font-medium">{t.colCardType}</th>
                  <th className="pb-3 font-medium">{t.colReference}</th>
                  <th className="pb-3 font-medium">{t.colStatus}</th>
                  <th className="pb-3 font-medium">{t.colRequested}</th>
                  <th className="pb-3 font-medium">{t.colActions}</th>
                </tr>
              </thead>
              <tbody>
                {(requests || []).length === 0 ? (
                  <tr><td className="py-8 text-center text-muted-foreground" colSpan={5}>{t.noRequests}</td></tr>
                ) : (requests || []).map((r: any) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                    <td className="py-3 capitalize">{r.card_type}</td>
                    <td className="py-3 font-mono text-xs">{r.reference_id}</td>
                    <td className="py-3">{statusBadge(r.status)}</td>
                    <td className="py-3 text-muted-foreground text-xs">{new Date(r.created_at).toLocaleString()}</td>
                    <td className="py-3">
                      <div className="flex gap-1">
                        {r.status === "pending" && (
                          <>
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => doAction(r.id, "approve")}>{t.approve}</Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs text-destructive" onClick={() => doAction(r.id, "reject")}>{t.reject}</Button>
                          </>
                        )}
                        {r.status === "approved" && (
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => doAction(r.id, "print")}>{t.markPrinted}</Button>
                        )}
                        {r.status === "printed" && (
                          <>
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => doAction(r.id, "print")}>{t.reprint}</Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => downloadPdf(r.card_type, r.reference_id)}>
                              <Download className="h-3 w-3 mr-1" /> PDF
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
