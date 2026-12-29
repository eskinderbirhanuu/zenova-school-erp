"use client"

import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { Button } from "@/components/ui/button"
import { useInvoices } from "@/hooks/queries"
import api from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"
import { FileText, Download } from "lucide-react"
import Link from "next/link"

const COPY = {
  en: {
    title: "Invoices", description: "Manage student invoices and payments",
    student: "Student", amount: "Amount", paid: "Paid", due: "Due", status: "Status",
    export: "Export", newInvoice: "New Invoice", noInvoices: "No invoices",
    exportFailed: "Export failed",
  },
  am: {
    title: "ደረሰኝ ጥያቄዎች", description: "የተማሪ ደረሰኝ ጥያቄዎችንና ክፍያዎችን ያስተዳድሩ",
    student: "ተማሪ", amount: "መጠን", paid: "ተከፍሏል", due: "የመክፈያ ቀን", status: "ሁኔታ",
    export: "አውጣ", newInvoice: "አዲስ ደረሰኝ ጥያቄ", noInvoices: "ደረሰኝ ጥያቄዎች የለም",
    exportFailed: "አውጥቶ ማስቀመጥ አልተሳካም",
  },
  om: {
    title: "Nagaheen Gaafannoo", description: "Nagaheen gaafannoo barattootaa fi kaffaltiiwwan bulchi",
    student: "Barataa", amount: "Hanga Maallaqaa", paid: "Kaffalameera", due: "Guyyaa Kaffaltii", status: "Haala",
    export: "Baasi", newInvoice: "Nagahee Gaafannoo Haaraa", noInvoices: "Nagaheen gaafannoo hin jiru",
    exportFailed: "Baasuun hin milkoofne",
  },
  ti: {
    title: "ደረሰኝታት", description: "ናይ ተማሃሮም ደረሰኝታትን ክፍሊታትን ኣመሓድር",
    student: "ተማሃራይ", amount: "መጠን", paid: "ተኸፊሉ", due: "ዕለት ክፍሊት", status: "ኩነታት",
    export: "ኣውጽእ", newInvoice: "ሓድሽ ደረሰኝ", noInvoices: "ደረሰኝታት የለዉን",
    exportFailed: "ምውጻእ ኣይተዓወተን",
  },
}

export default function InvoicesPage() {
  const { data: invoices, isLoading } = useInvoices()
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const exportExcel = () => {
    api.get("/invoices/export-excel", { responseType: "blob" }).then((res: any) => {
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement("a"); a.href = url; a.download = "invoices.xlsx"; a.click()
      URL.revokeObjectURL(url)
    }).catch(() => toast({ title: t.exportFailed, variant: "destructive" }))
  }

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "num", header: "#", render: (inv: any) => <span className="font-mono text-xs text-muted-foreground">{inv.invoice_number}</span> },
        { key: "student", header: t.student, render: (inv: any) => <span>{inv.student_name || "\u2014"}</span> },
        { key: "amount", header: t.amount, render: (inv: any) => <span className="font-mono tabular-nums">{formatCurrency(inv.total_amount)}</span> },
        { key: "paid", header: t.paid, render: (inv: any) => <span className="font-mono tabular-nums">{formatCurrency(inv.paid_amount)}</span> },
        { key: "due", header: t.due, render: (inv: any) => <span>{inv.due_date}</span> },
        { key: "status", header: t.status, render: (inv: any) => <StatusBadge status={inv.status} /> },
      ]}
      data={invoices || []}
      keyExtractor={(inv: any) => inv.id}
      loading={isLoading}
      actions={
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportExcel}><Download className="mr-2 h-4 w-4" />{t.export}</Button>
          <Link href="/finance/invoices/new"><Button variant="outline"><FileText className="mr-2 h-4 w-4" />{t.newInvoice}</Button></Link>
        </div>
      }
      emptyTitle={t.noInvoices}
    />
  )
}
