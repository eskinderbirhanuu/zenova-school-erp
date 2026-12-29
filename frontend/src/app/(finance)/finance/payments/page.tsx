"use client"

import { useRef, useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { usePayments } from "@/hooks/queries"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/currency"
import { Download, Upload } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Payments", description: "View all payment transactions",
    reference: "Reference", payer: "Payer", amount: "Amount", method: "Method", status: "Status",
    importing: "Importing...", importBtn: "Import", exportBtn: "Export",
    empty: "No payments found", exportFailed: "Export failed",
    imported: "Payments imported", importFailed: "Import failed",
  },
  am: {
    title: "ክፍያዎች", description: "ሁሉንም የክፍያ ግብይቶች ይመልከቱ",
    reference: "ማጣቀሻ", payer: "ከፋይ", amount: "መጠን", method: "ዘዴ", status: "ሁኔታ",
    importing: "በማስገባት ላይ...", importBtn: "አስገባ", exportBtn: "ወደ ውጭ ላክ",
    empty: "ክፍያ አልተገኘም", exportFailed: "ወደ ውጭ ማላክ አልተሳካም",
    imported: "ክፍያዎች ገብተዋል", importFailed: "ማስገባት አልተሳካም",
  },
  om: {
    title: "Kaffaltiiwwan", description: "Sochii kaffaltii hunda ilaali",
    reference: "Wabii", payer: "Kaffalaa", amount: "Hamma", method: "Mala", status: "Haala",
    importing: "Galchaa jira...", importBtn: "Galchi", exportBtn: "Alatti Baasi",
    empty: "Kaffaltiin hin argamne", exportFailed: "Alatti baasuun hin milkoofne",
    imported: "Kaffaltiiwwan galaniiru", importFailed: "Galchuun hin milkoofne",
  },
  ti: {
    title: "ክፍሊታት", description: "ኩሎም ናይ ክፍሊት ግብይታት ርአ",
    reference: "መወከሲ", payer: "ከፋልይ", amount: "መጠን", method: "ዘዴ", status: "ኩነታት",
    importing: "ይኣቱ ኣሎ...", importBtn: "ኣእቱ", exportBtn: "ኣውጽእ",
    empty: "ክፍሊት ኣይተረኽበን", exportFailed: "ምውጻእ ኣይተዓወተን",
    imported: "ክፍሊታት ኣትዮም ኣለዉ", importFailed: "ምእታው ኣይተዓወተን",
  },
}

export default function PaymentsPage() {
  const { data: payments, isLoading, refetch } = usePayments({ limit: 100 } as any)
  const [importing, setImporting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const exportExcel = () => {
    api.get("/payments/export-excel", { responseType: "blob" }).then((res: any) => {
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement("a"); a.href = url; a.download = "payments.xlsx"; a.click()
      URL.revokeObjectURL(url)
    }).catch(() => toast({ title: t.exportFailed, variant: "destructive" }))
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setImporting(true)
    const formData = new FormData()
    formData.append("file", f)
    try {
      const res = await api.post("/payments/import-excel", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      toast({ title: res.data.message || t.imported })
      refetch()
    } catch (err: any) {
      toast({ title: err.response?.data?.detail || t.importFailed, variant: "destructive" })
    }
    setImporting(false)
    if (fileRef.current) fileRef.current.value = ""
  }

  return (
    <>
      <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleImport} className="hidden" />
      <GenericListPage
        title={t.title} description={t.description}
        columns={[
          { key: "ref", header: t.reference, render: (p: any) => <span className="font-mono text-xs text-muted-foreground">{p.reference || p.id?.slice(0, 8)}</span> },
          { key: "payer", header: t.payer, render: (p: any) => <span>{p.payer_name || p.student_name || "\u2014"}</span> },
          { key: "amount", header: t.amount, render: (p: any) => <span className="font-mono tabular-nums">{formatCurrency(p.amount || 0)}</span> },
          { key: "method", header: t.method, render: (p: any) => <span>{p.payment_method || "\u2014"}</span> },
          { key: "status", header: t.status, render: (p: any) => <StatusBadge status={p.status || "completed"} /> },
        ]}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" disabled={importing} onClick={() => fileRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />{importing ? t.importing : t.importBtn}
            </Button>
            <Button variant="outline" onClick={exportExcel}><Download className="mr-2 h-4 w-4" />{t.exportBtn}</Button>
          </div>
        }
        data={payments || []} keyExtractor={(p: any) => p.id}
        loading={isLoading} emptyTitle={t.empty}
      />
    </>
  )
}
